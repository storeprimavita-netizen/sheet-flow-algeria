create table public.dispatch_monitor_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  enabled boolean not null default false,
  destination text not null check(destination ~ '^[a-z][a-z0-9_-]{1,59}$'),
  escalation_destination text check(escalation_destination ~ '^[a-z][a-z0-9_-]{1,59}$'),
  stale_after_seconds integer not null default 900 check(stale_after_seconds between 1 and 604800),
  uncertain_after_seconds integer not null default 300 check(uncertain_after_seconds between 1 and 604800),
  escalate_after_seconds integer not null default 3600 check(escalate_after_seconds between 1 and 2592000),
  max_attempts integer not null default 5 check(max_attempts between 1 and 20),
  retry_base_seconds integer not null default 60 check(retry_base_seconds between 1 and 3600),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.dispatch_monitor_settings enable row level security;
revoke all on public.dispatch_monitor_settings from public,anon,authenticated;
grant select,insert,update,delete on public.dispatch_monitor_settings to authenticated,service_role;
create policy dispatch_monitor_admin on public.dispatch_monitor_settings for all to authenticated
  using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()))
  with check(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.dispatch_monitor_settings for each row execute function public.set_updated_at();
create trigger audit after insert or update or delete on public.dispatch_monitor_settings for each row execute function public.audit_row();

create table public.dispatch_alerts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  operation_id uuid not null references public.shipment_dispatch_claims(operation_id) on delete cascade,
  order_id uuid not null,
  kind text not null check(kind in ('stale','uncertain','escalation')),
  claim_state text not null check(claim_state in ('pending','uncertain')),
  destination_key text not null,
  status text not null default 'pending' check(status in ('pending','sending','delivered','failed','cancelled')),
  attempt_count integer not null default 0,
  max_attempts integer not null,
  retry_base_seconds integer not null,
  next_attempt_at timestamptz not null default now(),
  lease_token uuid, leased_until timestamptz, delivered_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(operation_id,kind), unique(id,workspace_id),
  foreign key(order_id,workspace_id) references public.orders(id,workspace_id) on delete cascade
);
create index dispatch_alerts_due_idx on public.dispatch_alerts(next_attempt_at,created_at) where status in ('pending','sending');
alter table public.dispatch_alerts enable row level security;
revoke all on public.dispatch_alerts from public,anon,authenticated;
grant select on public.dispatch_alerts to authenticated;
grant all on public.dispatch_alerts to service_role;
create policy dispatch_alerts_admin on public.dispatch_alerts for select to authenticated
  using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.dispatch_alerts for each row execute function public.set_updated_at();

create table public.dispatch_alert_attempts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  alert_id uuid not null,
  attempt_number integer not null,
  lease_token uuid not null unique,
  outcome text not null default 'started' check(outcome in ('started','delivered','failed','unknown')),
  response_status integer,
  error_code text check(error_code in ('http','transport','config','lease_expired')),
  started_at timestamptz not null default now(), finished_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(alert_id,attempt_number),
  foreign key(alert_id,workspace_id) references public.dispatch_alerts(id,workspace_id) on delete cascade
);
alter table public.dispatch_alert_attempts enable row level security;
revoke all on public.dispatch_alert_attempts from public,anon,authenticated;
grant select on public.dispatch_alert_attempts to authenticated;
grant all on public.dispatch_alert_attempts to service_role;
create policy dispatch_attempts_admin on public.dispatch_alert_attempts for select to authenticated
  using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.dispatch_alert_attempts for each row execute function public.set_updated_at();

create function public.enqueue_dispatch_alerts() returns integer
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_count integer;
begin
  -- Resolved claims or changed classifications cancel queued, unsent notices.
  update public.dispatch_alert_attempts t set outcome='unknown',error_code='lease_expired',finished_at=now()
  where t.outcome='started' and exists(select 1 from public.dispatch_alerts a
    join public.shipment_dispatch_claims c on c.operation_id=a.operation_id
    where a.id=t.alert_id and a.status='sending' and a.leased_until<=now()
      and (c.state='completed' or (a.kind='stale' and c.state<>'pending') or (a.kind='uncertain' and c.state<>'uncertain')));
  update public.dispatch_alerts a set status='cancelled',lease_token=null,leased_until=null
  where (a.status='pending' or (a.status='sending' and a.leased_until<=now())) and exists(select 1 from public.shipment_dispatch_claims c
    where c.operation_id=a.operation_id and (c.state='completed' or
      (a.kind='stale' and c.state<>'pending') or (a.kind='uncertain' and c.state<>'uncertain')));
  insert into public.dispatch_alerts(workspace_id,operation_id,order_id,kind,claim_state,destination_key,max_attempts,retry_base_seconds)
  select c.workspace_id,c.operation_id,c.order_id,k.kind,c.state,k.destination,s.max_attempts,s.retry_base_seconds
  from public.shipment_dispatch_claims c join public.dispatch_monitor_settings s on s.workspace_id=c.workspace_id and s.enabled
  cross join lateral (values
    ('stale',s.destination,c.state='pending' and c.created_at<=now()-make_interval(secs=>s.stale_after_seconds)),
    ('uncertain',s.destination,c.state='uncertain' and c.created_at<=now()-make_interval(secs=>s.uncertain_after_seconds)),
    ('escalation',coalesce(s.escalation_destination,s.destination),c.state in ('pending','uncertain') and c.created_at<=now()-make_interval(secs=>s.escalate_after_seconds))
  ) k(kind,destination,due)
  where k.due on conflict(operation_id,kind) do nothing;
  get diagnostics v_count=row_count;
  return v_count;
end; $$;
revoke all on function public.enqueue_dispatch_alerts() from public,anon,authenticated;
grant execute on function public.enqueue_dispatch_alerts() to service_role;

create function public.claim_dispatch_alerts(p_limit integer default 20,p_lease_seconds integer default 30)
returns setof public.dispatch_alerts language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_alert public.dispatch_alerts; v_token uuid;
begin
  if p_limit is null or p_lease_seconds is null or p_limit not between 1 and 100 or p_lease_seconds not between 15 and 300 then raise exception 'Invalid worker bounds'; end if;
  for v_alert in select a.* from public.dispatch_alerts a
    join public.dispatch_monitor_settings s on s.workspace_id=a.workspace_id and s.enabled
    join public.shipment_dispatch_claims c on c.operation_id=a.operation_id
    where (a.status='pending' or (a.status='sending' and a.leased_until<=now()))
      and a.next_attempt_at<=now() and c.state in ('pending','uncertain')
      and (a.kind='escalation' or (a.kind='stale' and c.state='pending') or (a.kind='uncertain' and c.state='uncertain'))
    order by a.next_attempt_at,a.created_at for update of a skip locked limit p_limit
  loop
    if v_alert.status='sending' then
      update public.dispatch_alert_attempts set outcome='unknown',error_code='lease_expired',finished_at=now()
      where lease_token=v_alert.lease_token and outcome='started';
    end if;
    if v_alert.attempt_count>=v_alert.max_attempts then
      update public.dispatch_alerts set status='failed',lease_token=null,leased_until=null where id=v_alert.id;
      continue;
    end if;
    v_token:=gen_random_uuid();
    update public.dispatch_alerts set status='sending',attempt_count=attempt_count+1,
      lease_token=v_token,leased_until=now()+make_interval(secs=>p_lease_seconds)
    where id=v_alert.id returning * into v_alert;
    insert into public.dispatch_alert_attempts(workspace_id,alert_id,attempt_number,lease_token)
    values(v_alert.workspace_id,v_alert.id,v_alert.attempt_count,v_token);
    return next v_alert;
  end loop;
end; $$;
revoke all on function public.claim_dispatch_alerts(integer,integer) from public,anon,authenticated;
grant execute on function public.claim_dispatch_alerts(integer,integer) to service_role;

create function public.finish_dispatch_alert(p_alert_id uuid,p_lease_token uuid,p_delivered boolean,
  p_response_status integer default null,p_error_code text default null)
returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_alert public.dispatch_alerts;
begin
  if p_delivered is null or (p_response_status is not null and p_response_status not between 100 and 599) then
    raise exception 'Invalid notification result';
  end if;
  select * into v_alert from public.dispatch_alerts
  where id=p_alert_id and lease_token=p_lease_token and status='sending' for update;
  if not found then return false; end if;
  update public.dispatch_alert_attempts set outcome=case when p_delivered then 'delivered' else 'failed' end,
    response_status=p_response_status,error_code=p_error_code,finished_at=now()
  where lease_token=p_lease_token and outcome='started';
  update public.dispatch_alerts set
    status=case when p_delivered then 'delivered' when attempt_count>=max_attempts then 'failed' else 'pending' end,
    delivered_at=case when p_delivered then now() else null end,lease_token=null,leased_until=null,
    next_attempt_at=now()+make_interval(secs=>least(3600,retry_base_seconds*power(2,attempt_count-1))::integer)
  where id=p_alert_id;
  return true;
end; $$;
revoke all on function public.finish_dispatch_alert(uuid,uuid,boolean,integer,text) from public,anon,authenticated;
grant execute on function public.finish_dispatch_alert(uuid,uuid,boolean,integer,text) to service_role;

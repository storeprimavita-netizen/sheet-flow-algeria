-- Durable attempt history is recorded atomically with claims and acknowledgements.
create unique index notification_delivery_scope on public.notification_deliveries(id,workspace_id);
create table public.notification_delivery_attempts (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 delivery_id uuid not null,
 attempt integer not null check(attempt between 1 and 5),
 lease uuid not null unique,
 outcome text not null default 'started' check(outcome in ('started','sent','retry','failed','cancelled','unknown')),
 error_class text check(error_class in ('config','provider','transport','lease_expired')),
 started_at timestamptz not null default statement_timestamp(),
 finished_at timestamptz,
 updated_at timestamptz not null default statement_timestamp(),
 unique(delivery_id,attempt),
 foreign key(delivery_id,workspace_id) references public.notification_deliveries(id,workspace_id) on delete cascade
);
create index notification_attempt_workspace on public.notification_delivery_attempts(workspace_id,delivery_id,attempt);
alter table public.notification_delivery_attempts enable row level security;
revoke all on public.notification_delivery_attempts from public,anon,authenticated,service_role;
grant select on public.notification_delivery_attempts to authenticated;
grant select,insert,update,delete on public.notification_delivery_attempts to service_role;
create policy notification_attempt_admin on public.notification_delivery_attempts for select to authenticated
 using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.notification_delivery_attempts
 for each row execute function public.set_updated_at();
create function private.record_notification_delivery() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result text;
begin
 if TG_OP='UPDATE' and old.status='sending' and old.lease is not null
 and (new.status<>'sending' or new.lease is distinct from old.lease) then
  result:=case when new.status='sending' then 'unknown'
   when new.status='pending' then 'retry'
   when new.status='failed' and old.lease_until<=statement_timestamp() then 'unknown'
   else new.status end;
  update public.notification_delivery_attempts set outcome=result,error_class=new.last_error,
   finished_at=statement_timestamp() where lease=old.lease and delivery_id=old.id and outcome='started';
 end if;
 if new.status='sending' and new.lease is not null then
  if TG_OP='INSERT' or old.status<>'sending' or new.lease is distinct from old.lease then
   insert into public.notification_delivery_attempts(workspace_id,delivery_id,attempt,lease)
    values(new.workspace_id,new.id,new.attempts,new.lease);
  end if;
 end if;
 return null;
end;
$$;
revoke all on function private.record_notification_delivery() from public,anon,authenticated,service_role;
create trigger record_delivery after insert or update of status,lease on public.notification_deliveries
 for each row execute function private.record_notification_delivery();
-- No synthetic history is fabricated for earlier attempts.

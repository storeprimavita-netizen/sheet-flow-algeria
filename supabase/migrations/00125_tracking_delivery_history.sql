create unique index tracking_event_history_scope on public.tracking_events(id,store_id,workspace_id);

create table public.tracking_event_deliveries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  event_id uuid not null,
  attempt integer not null check(attempt between 1 and 10),
  lease uuid not null unique,
  outcome text not null default 'started'
    check(outcome in ('started','sent','retry','failed','skipped','unknown')),
  started_at timestamptz not null default statement_timestamp(),
  finished_at timestamptz,
  updated_at timestamptz not null default statement_timestamp(),
  unique(event_id,attempt),
  foreign key(event_id,store_id,workspace_id)
    references public.tracking_events(id,store_id,workspace_id) on delete cascade
);
create index tracking_delivery_workspace_idx on public.tracking_event_deliveries(workspace_id,event_id,attempt);
alter table public.tracking_event_deliveries enable row level security;
revoke all on public.tracking_event_deliveries from public,anon,authenticated,service_role;
grant select on public.tracking_event_deliveries to authenticated;
grant select,insert,update,delete on public.tracking_event_deliveries to service_role;
create policy tracking_delivery_admin on public.tracking_event_deliveries for select to authenticated
  using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.tracking_event_deliveries
  for each row execute function public.set_updated_at();

-- Record attempts at the same transaction boundary as the durable claim and ack.
-- A reclaimed lease is unknown; a prior response cannot finalize a newer lease.
create function private.record_tracking_delivery() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result text;
begin
  if old.status='sending' and old.lease is not null
     and (new.status<>'sending' or new.lease is distinct from old.lease) then
    result := case
      when new.status='sending' then 'unknown'
      when new.status='sent' then 'sent'
      when new.status='pending' then 'retry'
      when new.status='expired' then 'unknown'
      when new.status='failed' and old.lease_until<=statement_timestamp() then 'unknown'
      else new.status end;
    update public.tracking_event_deliveries
      set outcome=result,finished_at=statement_timestamp()
      where lease=old.lease and event_id=old.id and outcome='started';
  end if;
  if new.status='sending' and new.lease is not null
     and (old.status<>'sending' or new.lease is distinct from old.lease) then
    insert into public.tracking_event_deliveries(workspace_id,store_id,event_id,attempt,lease)
      values(new.workspace_id,new.store_id,new.id,new.attempts,new.lease);
  end if;
  return null;
end;
$$;
revoke all on function private.record_tracking_delivery() from public,anon,authenticated,service_role;
create trigger record_delivery after update of status,lease on public.tracking_events
  for each row execute function private.record_tracking_delivery();

-- Existing counters remain authoritative. No synthetic history is backfilled for
-- attempts that happened before this migration.

-- CARRIER-1: additive carrier-neutral records. Keep the existing ZR tables,
-- hooks and state transitions authoritative until their adapter is verified.
create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  order_id uuid not null,
  carrier text not null check (carrier in ('zrexpress', 'dzship')),
  parcel_id text not null,
  tracking_number text,
  state text,
  state_slug text,
  occurred_at timestamptz,
  situation text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shipments_order_scope_fk foreign key (order_id, workspace_id)
    references public.orders (id, workspace_id) on delete cascade,
  constraint shipments_order_carrier_uq unique (workspace_id, order_id, carrier),
  constraint shipments_parcel_uq unique (workspace_id, carrier, parcel_id),
  constraint shipments_id_workspace_uq unique (id, workspace_id)
);
create index shipments_ws_order_idx on public.shipments (workspace_id, order_id);
create trigger set_updated_at before update on public.shipments
  for each row execute function public.set_updated_at();
create trigger audit after insert or update or delete on public.shipments
  for each row execute function public.audit_row();
alter table public.shipments enable row level security;
create policy shipments_admin on public.shipments for all to authenticated
  using (workspace_id = (select public.current_workspace_id()) and (select public.is_admin()))
  with check (workspace_id = (select public.current_workspace_id()) and (select public.is_admin()));
revoke all on public.shipments from anon;

create table public.shipment_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  shipment_id uuid not null,
  provider_event_id text,
  state text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shipment_events_scope_fk foreign key (shipment_id, workspace_id)
    references public.shipments (id, workspace_id) on delete cascade
);
create index shipment_events_timeline_idx on public.shipment_events (workspace_id, shipment_id, occurred_at desc);
create unique index shipment_events_provider_id_uq on public.shipment_events (shipment_id, provider_event_id)
  where provider_event_id is not null;
create trigger set_updated_at before update on public.shipment_events
  for each row execute function public.set_updated_at();
alter table public.shipment_events enable row level security;
create policy shipment_events_admin on public.shipment_events for all to authenticated
  using (workspace_id = (select public.current_workspace_id()) and (select public.is_admin()))
  with check (workspace_id = (select public.current_workspace_id()) and (select public.is_admin()));
revoke all on public.shipment_events from anon;

insert into public.shipments
  (workspace_id, order_id, carrier, parcel_id, tracking_number, state, state_slug,
   occurred_at, situation, created_at, updated_at)
select workspace_id, order_id, 'zrexpress', parcel_id::text, tracking_number,
       state, state_slug, occurred_at, situation, created_at, updated_at
from public.zr_shipments;

-- Mirror later ZR writes into the shared read model. ZR remains authoritative;
-- this trigger performs no external call and does not change order statuses.
create function private.mirror_zr_shipment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.shipments
    (workspace_id, order_id, carrier, parcel_id, tracking_number, state,
     state_slug, occurred_at, situation, created_at, updated_at)
  values
    (new.workspace_id, new.order_id, 'zrexpress', new.parcel_id::text,
     new.tracking_number, new.state, new.state_slug, new.occurred_at,
     new.situation, new.created_at, new.updated_at)
  on conflict on constraint shipments_order_carrier_uq do update set
    parcel_id = excluded.parcel_id,
    tracking_number = excluded.tracking_number,
    state = excluded.state,
    state_slug = excluded.state_slug,
    occurred_at = excluded.occurred_at,
    situation = excluded.situation;
  return new;
end;
$$;
revoke all on function private.mirror_zr_shipment() from public, anon, authenticated;
create trigger mirror_shared_shipment after insert or update on public.zr_shipments
  for each row execute function private.mirror_zr_shipment();

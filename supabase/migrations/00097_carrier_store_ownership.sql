-- Legacy attribution is deliberately NULL: no product/slug/store-count inference.
alter table public.orders add column store_id uuid;
alter table public.orders add constraint orders_store_scope_fk foreign key (store_id,workspace_id)
  references public.stores(id,workspace_id) on delete restrict;
create index orders_store_idx on public.orders(workspace_id,store_id);
alter table public.shipments add column store_id uuid;
alter table public.shipment_dispatch_claims add column store_id uuid;
alter table public.shipments add constraint shipments_store_scope_fk foreign key (store_id,workspace_id)
  references public.stores(id,workspace_id) on delete restrict;
alter table public.shipment_dispatch_claims add constraint claims_store_scope_fk foreign key (store_id,workspace_id)
  references public.stores(id,workspace_id) on delete restrict;

create function private.carrier_store_scope() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_store uuid;
begin
  select store_id into v_store from public.orders
  where id=new.order_id and workspace_id=new.workspace_id for update;
  if not found then raise exception 'Order not found in workspace'; end if;
  if new.store_id is not null and new.store_id is distinct from v_store then
    raise exception 'Shipment store does not match order';
  end if;
  if tg_table_name='shipment_dispatch_claims' and v_store is null then
    raise exception 'Order requires explicit store attribution';
  end if;
  new.store_id := v_store;
  return new;
end; $$;
revoke all on function private.carrier_store_scope() from public,anon,authenticated;
create trigger carrier_store_scope before insert or update on public.shipments
  for each row execute function private.carrier_store_scope();
create trigger carrier_store_scope before insert or update on public.shipment_dispatch_claims
  for each row execute function private.carrier_store_scope();

create function private.guard_order_store() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if new.store_id is distinct from old.store_id and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only admins may assign store ownership';
  end if;
  if new.store_id is distinct from old.store_id and (
    exists(select 1 from public.shipments where order_id=old.id) or
    exists(select 1 from public.shipment_dispatch_claims where order_id=old.id) or
    exists(select 1 from public.zr_shipments where order_id=old.id)) then
    raise exception 'Order store is locked after dispatch';
  end if;
  return new;
end; $$;
revoke all on function private.guard_order_store() from public,anon,authenticated;
create trigger guard_order_store before update of store_id on public.orders
  for each row execute function private.guard_order_store();

-- Ciphertext only, no plaintext or secret-bearing audit_row trigger.
create table public.store_courier_credentials (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  courier_key text not null check(courier_key ~ '^[a-z0-9_-]{2,60}$'),
  ciphertext text not null,
  key_version text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id) on delete restrict,
  unique(workspace_id,store_id,courier_key)
);
alter table public.store_courier_credentials enable row level security;
revoke all on public.store_courier_credentials from public,anon,authenticated;
grant all on public.store_courier_credentials to service_role;
create trigger set_updated_at before update on public.store_courier_credentials
  for each row execute function public.set_updated_at();

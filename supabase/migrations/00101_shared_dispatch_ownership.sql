-- One durable reservation per order across ALL adapters. No TTL or automatic
-- release: a timed-out operation may already have created an external parcel.
alter table public.shipment_dispatch_claims drop constraint shipment_dispatch_claims_carrier_check;
alter table public.shipment_dispatch_claims add constraint shipment_dispatch_claims_carrier_check
  check(carrier in ('dzship','zrexpress'));
alter table public.shipment_dispatch_claims add column operation_id uuid not null default gen_random_uuid();
alter table public.shipment_dispatch_claims add constraint dispatch_operation_unique unique(operation_id);
alter table public.shipment_dispatch_claims add column courier_key text not null default 'sandbox';
alter table public.shipment_dispatch_claims add constraint dispatch_provider_identity check(
  (carrier='zrexpress' and courier_key='zrexpress') or
  (carrier='dzship' and courier_key ~ '^[a-z0-9_-]{2,60}$')
);

create or replace function private.carrier_store_scope() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_store uuid;
begin
  select store_id into v_store from public.orders
  where id=new.order_id and workspace_id=new.workspace_id for update;
  if not found then raise exception 'Order not found in workspace'; end if;
  if new.store_id is not null and new.store_id is distinct from v_store then
    raise exception 'Shipment store does not match order';
  end if;
  -- Preserve legacy ZR orders whose historical store cannot be inferred.
  if tg_table_name='shipment_dispatch_claims' and new.carrier='dzship' and v_store is null then
    raise exception 'Order requires explicit store attribution';
  end if;
  new.store_id := v_store;
  return new;
end; $$;

create function public.acquire_shipment_dispatch(
  p_workspace_id uuid,p_order_id uuid,p_carrier text,p_courier_key text,
  p_store_id uuid default null,p_link_only boolean default false
) returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_order public.orders; v_claim public.shipment_dispatch_claims; v_id uuid;
begin
  if auth.role() is distinct from 'service_role' and not coalesce(
    public.current_workspace_id()=p_workspace_id and public.is_admin(),false) then
    raise exception 'Forbidden' using errcode='42501';
  end if;
  if p_carrier is null or p_carrier not in ('dzship','zrexpress') or p_courier_key is null
    or (p_carrier='zrexpress' and p_courier_key<>'zrexpress')
    or p_courier_key !~ '^[a-z0-9_-]{2,60}$' then raise exception 'Invalid provider'; end if;
  if p_link_only and p_carrier<>'zrexpress' then raise exception 'Unsupported link operation'; end if;
  select * into v_order from public.orders
  where id=p_order_id and workspace_id=p_workspace_id for update;
  if not found then raise exception 'Order not found in workspace'; end if;
  if v_order.store_id is distinct from p_store_id then raise exception 'Order store mismatch'; end if;
  if p_carrier='dzship' and v_order.store_id is null then raise exception 'Order requires explicit store attribution'; end if;
  if v_order.confirmation_status<>'confirmed' or v_order.swapped_to_order_id is not null
     or (v_order.delivery_status<>'wait_for_deposit' and not(p_link_only and v_order.delivery_status='bureau_deposited')) then
    return null;
  end if;
  select * into v_claim from public.shipment_dispatch_claims where order_id=p_order_id for update;
  if found then
    -- A verified external ZR lookup can adopt its existing reservation, never create again.
    if p_link_only and v_claim.carrier=p_carrier and v_claim.courier_key=p_courier_key
      and (v_claim.state in ('pending','uncertain') or v_claim.shipment_id is null) then return v_claim.operation_id; end if;
    return null;
  end if;
  if exists(select 1 from public.zr_shipments where order_id=p_order_id)
    or exists(select 1 from public.shipments where order_id=p_order_id) then return null; end if;
  insert into public.shipment_dispatch_claims(order_id,workspace_id,store_id,carrier,courier_key,reference)
  values(p_order_id,p_workspace_id,v_order.store_id,p_carrier,p_courier_key,p_order_id::text)
  returning operation_id into v_id;
  return v_id;
end; $$;
revoke all on function public.acquire_shipment_dispatch(uuid,uuid,text,text,uuid,boolean) from public,anon;
grant execute on function public.acquire_shipment_dispatch(uuid,uuid,text,text,uuid,boolean) to authenticated,service_role;

-- Compatibility entry point delegates to the same reservation, not another lock.
create or replace function public.claim_dzship_dispatch(p_workspace_id uuid,p_order_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_store uuid;
begin
  select store_id into v_store from public.orders where id=p_order_id and workspace_id=p_workspace_id;
  return public.acquire_shipment_dispatch(p_workspace_id,p_order_id,'dzship','sandbox',v_store,false) is not null;
end; $$;

create function public.mark_dispatch_uncertain(p_workspace_id uuid,p_order_id uuid,p_operation_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if auth.role() is distinct from 'service_role' and not coalesce(
    public.current_workspace_id()=p_workspace_id and public.is_admin(),false) then
    raise exception 'Forbidden' using errcode='42501';
  end if;
  -- Same order-before-claim lock order as acquisition and persistence.
  perform 1 from public.orders where id=p_order_id and workspace_id=p_workspace_id for update;
  update public.shipment_dispatch_claims set state='uncertain'
  where order_id=p_order_id and workspace_id=p_workspace_id and operation_id=p_operation_id and state='pending';
end; $$;
revoke all on function public.mark_dispatch_uncertain(uuid,uuid,uuid) from public,anon;
grant execute on function public.mark_dispatch_uncertain(uuid,uuid,uuid) to authenticated,service_role;

create or replace function public.mark_dzship_dispatch_uncertain(p_workspace_id uuid,p_order_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_operation uuid;
begin
  select operation_id into v_operation from public.shipment_dispatch_claims
  where workspace_id=p_workspace_id and order_id=p_order_id and carrier='dzship';
  if found then perform public.mark_dispatch_uncertain(p_workspace_id,p_order_id,v_operation); end if;
end; $$;

create table public.shipment_dispatch_transitions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  order_id uuid not null,
  operation_id uuid not null references public.shipment_dispatch_claims(operation_id) on delete cascade,
  carrier text not null,courier_key text not null,
  from_state text,to_state text not null,
  actor_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(order_id,workspace_id) references public.orders(id,workspace_id) on delete cascade
);
create index dispatch_transitions_scope_idx on public.shipment_dispatch_transitions(workspace_id,order_id,created_at);
alter table public.shipment_dispatch_transitions enable row level security;
revoke all on public.shipment_dispatch_transitions from public,anon,authenticated;
grant select on public.shipment_dispatch_transitions to authenticated;
grant all on public.shipment_dispatch_transitions to service_role;
create policy dispatch_transitions_admin on public.shipment_dispatch_transitions for select to authenticated
  using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.shipment_dispatch_transitions
  for each row execute function public.set_updated_at();
insert into public.shipment_dispatch_transitions(workspace_id,order_id,operation_id,carrier,courier_key,to_state)
select workspace_id,order_id,operation_id,carrier,courier_key,state from public.shipment_dispatch_claims;

create function private.audit_dispatch_transition() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if tg_op='INSERT' or old.state is distinct from new.state then
    insert into public.shipment_dispatch_transitions(workspace_id,order_id,operation_id,carrier,courier_key,from_state,to_state,actor_id)
    values(new.workspace_id,new.order_id,new.operation_id,new.carrier,new.courier_key,
      case when tg_op='INSERT' then null else old.state end,new.state,auth.uid());
  end if;
  return new;
end; $$;
revoke all on function private.audit_dispatch_transition() from public,anon,authenticated;
create trigger audit_dispatch_transition after insert or update on public.shipment_dispatch_claims
  for each row execute function private.audit_dispatch_transition();

create function private.guard_dispatch_identity() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  if new.observed_courier_key is not null and new.observed_courier_key<>new.courier_key then
    raise exception 'Observed courier does not match dispatch owner';
  end if;
  if (new.operation_id,new.order_id,new.workspace_id,new.store_id,new.carrier,new.courier_key,new.reference)
    is distinct from (old.operation_id,old.order_id,old.workspace_id,old.store_id,old.carrier,old.courier_key,old.reference) then
    raise exception 'Dispatch ownership is immutable';
  end if;
  if old.state='completed' and new.state<>'completed' or old.state='uncertain' and new.state='pending' then
    raise exception 'Dispatch cannot be automatically reopened';
  end if;
  return new;
end; $$;
create trigger guard_dispatch_identity before update on public.shipment_dispatch_claims
  for each row execute function private.guard_dispatch_identity();

create function private.complete_shared_dispatch() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_claim public.shipment_dispatch_claims;
begin
  select * into v_claim from public.shipment_dispatch_claims where order_id=new.order_id for update;
  if found then
    if v_claim.carrier<>new.carrier or v_claim.courier_key<>new.courier_key then
      raise exception 'Shipment conflicts with reserved provider';
    end if;
    update public.shipment_dispatch_claims set state='completed',shipment_id=new.id
    where order_id=new.order_id and (state in ('pending','uncertain') or shipment_id is null);
  end if;
  return new;
end; $$;
revoke all on function private.complete_shared_dispatch() from public,anon,authenticated;
create trigger complete_shared_dispatch after insert on public.shipments
  for each row execute function private.complete_shared_dispatch();

-- DZ-specific evidence/finalizers must never operate on a ZR reservation.
do $patch$
declare v_signature text; v_sql text;
begin
  foreach v_signature in array array[
    'public.record_dzship_observation(uuid,uuid,text,text,text)',
    'public.finish_dzship_dispatch(uuid,uuid,text,text,text)',
    'public.recover_dzship_dispatch(uuid,uuid)'
  ] loop
    v_sql := pg_get_functiondef(v_signature::regprocedure);
    v_sql := replace(v_sql,'if not found','if not found or v_claim.carrier <> ''dzship''');
    v_sql := replace(v_sql, E'begin\n', E'begin\n  perform 1 from public.orders where id=p_order_id and workspace_id=p_workspace_id for update;\n');
    execute v_sql;
  end loop;
end; $patch$;

do $patch$
declare v_sql text;
begin
  v_sql := pg_get_functiondef('public.request_dispatch_reconciliation(uuid,uuid,uuid,text)'::regprocedure);
  v_sql := replace(v_sql, E'begin\n', E'begin\n  perform 1 from public.orders where id=p_order_id and workspace_id=p_workspace_id for update;\n');
  execute v_sql;
end; $patch$;

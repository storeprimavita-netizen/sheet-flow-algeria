-- A durable one-order claim precedes every DZShip create. A timeout leaves the
-- claim uncertain, so no automatic retry can make a second parcel.
create table public.shipment_dispatch_claims (
  order_id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  carrier text not null check (carrier = 'dzship'),
  reference text not null,
  state text not null default 'pending' check (state in ('pending','uncertain','completed')),
  shipment_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shipment_claim_order_scope_fk foreign key (order_id, workspace_id)
    references public.orders (id, workspace_id) on delete cascade,
  constraint shipment_claim_reference_uq unique (workspace_id, carrier, reference),
  constraint shipment_claim_shipment_scope_fk foreign key (shipment_id, workspace_id)
    references public.shipments (id, workspace_id) on delete set null (shipment_id)
);
create index shipment_claims_ws_state_idx on public.shipment_dispatch_claims (workspace_id, state);
create trigger set_updated_at before update on public.shipment_dispatch_claims
  for each row execute function public.set_updated_at();
alter table public.shipment_dispatch_claims enable row level security;
create policy shipment_claims_admin_read on public.shipment_dispatch_claims
  for select to authenticated
  using (workspace_id = (select public.current_workspace_id()) and (select public.is_admin()));
revoke all on public.shipment_dispatch_claims from anon, authenticated;
grant select on public.shipment_dispatch_claims to authenticated;

create function public.claim_dzship_dispatch(p_workspace_id uuid, p_order_id uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders
  where id = p_order_id and workspace_id = p_workspace_id for update;
  if not found then raise exception 'Order not found in workspace'; end if;
  if v_order.confirmation_status <> 'confirmed'
     or v_order.delivery_status <> 'wait_for_deposit'
     or v_order.swapped_to_order_id is not null then
    return false;
  end if;
  if exists (select 1 from public.zr_shipments where order_id = p_order_id)
     or exists (select 1 from public.shipments where order_id = p_order_id) then
    return false;
  end if;
  insert into public.shipment_dispatch_claims(order_id,workspace_id,carrier,reference)
  values (p_order_id,p_workspace_id,'dzship',p_order_id::text)
  on conflict (order_id) do nothing;
  return found;
end;
$$;
revoke all on function public.claim_dzship_dispatch(uuid,uuid) from public, anon, authenticated;
grant execute on function public.claim_dzship_dispatch(uuid,uuid) to service_role;

create function public.finish_dzship_dispatch(
  p_workspace_id uuid, p_order_id uuid, p_parcel_id text, p_tracking_number text
) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_claim public.shipment_dispatch_claims; v_shipment uuid;
begin
  select * into v_claim from public.shipment_dispatch_claims
  where order_id = p_order_id and workspace_id = p_workspace_id for update;
  if not found or v_claim.state <> 'pending' then raise exception 'No pending dispatch claim'; end if;
  if nullif(btrim(p_parcel_id),'') is null then raise exception 'Parcel id required'; end if;
  if nullif(btrim(p_tracking_number),'') is null then raise exception 'Tracking number required'; end if;
  insert into public.shipments(workspace_id,order_id,carrier,parcel_id,tracking_number,state)
  values (p_workspace_id,p_order_id,'dzship',p_parcel_id,p_tracking_number,'created')
  returning id into v_shipment;
  update public.shipment_dispatch_claims set state='completed', shipment_id=v_shipment
  where order_id=p_order_id and workspace_id=p_workspace_id;
  return v_shipment;
end;
$$;
revoke all on function public.finish_dzship_dispatch(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.finish_dzship_dispatch(uuid,uuid,text,text) to service_role;

create function public.mark_dzship_dispatch_uncertain(p_workspace_id uuid, p_order_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update public.shipment_dispatch_claims set state='uncertain'
  where workspace_id=p_workspace_id and order_id=p_order_id and state='pending';
end;
$$;
revoke all on function public.mark_dzship_dispatch_uncertain(uuid,uuid) from public, anon, authenticated;
grant execute on function public.mark_dzship_dispatch_uncertain(uuid,uuid) to service_role;

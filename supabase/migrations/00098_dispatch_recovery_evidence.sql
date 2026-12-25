-- Store the observed create response before final persistence so a restart can
-- recover the SAME parcel. An unknown outcome without evidence stays blocked.
alter table public.shipment_dispatch_claims add column observed_parcel_id text;
alter table public.shipment_dispatch_claims add column observed_tracking_number text;
alter table public.shipment_dispatch_claims add column observed_courier_key text;
alter table public.shipment_dispatch_claims add column observed_at timestamptz;

create function public.record_dzship_observation(
  p_workspace_id uuid, p_order_id uuid, p_parcel_id text, p_tracking_number text, p_courier_key text
) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_claim public.shipment_dispatch_claims;
begin
  select * into v_claim from public.shipment_dispatch_claims
  where workspace_id=p_workspace_id and order_id=p_order_id for update;
  if not found or v_claim.state='completed' then raise exception 'No open dispatch claim'; end if;
  if nullif(btrim(p_parcel_id),'') is null or nullif(btrim(p_tracking_number),'') is null
     or p_courier_key is null or p_courier_key !~ '^[a-z0-9_-]{2,60}$' then
    raise exception 'Invalid dispatch evidence';
  end if;
  if v_claim.observed_parcel_id is not null and (
    v_claim.observed_parcel_id <> p_parcel_id or v_claim.observed_tracking_number <> p_tracking_number
    or v_claim.observed_courier_key <> p_courier_key) then raise exception 'Conflicting dispatch evidence'; end if;
  update public.shipment_dispatch_claims set observed_parcel_id=p_parcel_id,
    observed_tracking_number=p_tracking_number,observed_courier_key=p_courier_key,
    observed_at=coalesce(observed_at,now())
  where workspace_id=p_workspace_id and order_id=p_order_id;
end; $$;
revoke all on function public.record_dzship_observation(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.record_dzship_observation(uuid,uuid,text,text,text) to service_role;

create function public.recover_dzship_dispatch(p_workspace_id uuid,p_order_id uuid)
returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_claim public.shipment_dispatch_claims; v_id uuid;
begin
  select * into v_claim from public.shipment_dispatch_claims
  where workspace_id=p_workspace_id and order_id=p_order_id for update;
  if not found then raise exception 'Dispatch claim not found'; end if;
  if v_claim.state='completed' then return v_claim.shipment_id; end if;
  if v_claim.observed_parcel_id is null or v_claim.observed_at is null then
    raise exception 'No persisted provider response; manual reconciliation required';
  end if;
  insert into public.shipments(workspace_id,order_id,store_id,carrier,courier_key,parcel_id,tracking_number,state)
  values(p_workspace_id,p_order_id,v_claim.store_id,'dzship',v_claim.observed_courier_key,
    v_claim.observed_parcel_id,v_claim.observed_tracking_number,'created') returning id into v_id;
  insert into public.shipment_events(workspace_id,shipment_id,provider_event_id,state,occurred_at)
  values(p_workspace_id,v_id,'recovery:'||p_order_id::text,'created',v_claim.observed_at);
  update public.shipment_dispatch_claims set state='completed',shipment_id=v_id
  where workspace_id=p_workspace_id and order_id=p_order_id;
  return v_id;
end; $$;
revoke all on function public.recover_dzship_dispatch(uuid,uuid) from public,anon,authenticated;
grant execute on function public.recover_dzship_dispatch(uuid,uuid) to service_role;

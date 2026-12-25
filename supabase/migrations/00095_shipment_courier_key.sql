-- Preserve the DZShip courier identity per shipment for capabilities, credentials
-- and reconciliation. Existing ZR rows remain bound to their existing adapter.
alter table public.shipments add column courier_key text;
update public.shipments set courier_key = case carrier
  when 'zrexpress' then 'zrexpress' else 'sandbox' end;
alter table public.shipments alter column courier_key set not null;
alter table public.shipments add constraint shipments_courier_key_chk check (
  (carrier = 'zrexpress' and courier_key = 'zrexpress') or
  (carrier = 'dzship' and courier_key ~ '^[a-z0-9_-]{2,60}$')
);
alter table public.shipments alter column courier_key set default 'zrexpress';

drop function public.finish_dzship_dispatch(uuid,uuid,text,text);
create function public.finish_dzship_dispatch(
  p_workspace_id uuid, p_order_id uuid, p_parcel_id text, p_tracking_number text,
  p_courier_key text
) returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_claim public.shipment_dispatch_claims; v_shipment uuid;
begin
  select * into v_claim from public.shipment_dispatch_claims
  where order_id = p_order_id and workspace_id = p_workspace_id for update;
  if not found or v_claim.state <> 'pending' then raise exception 'No pending dispatch claim'; end if;
  if nullif(btrim(p_parcel_id),'') is null then raise exception 'Parcel id required'; end if;
  if nullif(btrim(p_tracking_number),'') is null then raise exception 'Tracking number required'; end if;
  if p_courier_key !~ '^[a-z0-9_-]{2,60}$' then raise exception 'Invalid courier key'; end if;
  insert into public.shipments(workspace_id,order_id,carrier,courier_key,parcel_id,tracking_number,state)
  values (p_workspace_id,p_order_id,'dzship',p_courier_key,p_parcel_id,p_tracking_number,'created')
  returning id into v_shipment;
  update public.shipment_dispatch_claims set state='completed', shipment_id=v_shipment
  where order_id=p_order_id and workspace_id=p_workspace_id;
  return v_shipment;
end;
$$;
revoke all on function public.finish_dzship_dispatch(uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.finish_dzship_dispatch(uuid,uuid,text,text,text) to service_role;

-- Keep the carrier-neutral mirror aligned when the existing ZR path deletes a
-- shipment. This also makes synthetic test cleanup safe.
create or replace function private.mirror_zr_shipment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.shipments
    where workspace_id = old.workspace_id and order_id = old.order_id and carrier = 'zrexpress';
    return old;
  end if;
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
drop trigger mirror_shared_shipment on public.zr_shipments;
create trigger mirror_shared_shipment after insert or update or delete on public.zr_shipments
  for each row execute function private.mirror_zr_shipment();

-- Carrier-neutral tracking history. This does not change orders or ZR's
-- existing status machinery. Service role is the only caller.
create function public.apply_shipment_tracking(
  p_workspace_id uuid,
  p_shipment_id uuid,
  p_state text,
  p_occurred_at timestamptz,
  p_situation text default null,
  p_provider_event_id text default null,
  p_live boolean default false
) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_current public.shipments;
begin
  if p_workspace_id is null or p_shipment_id is null or p_occurred_at is null
     or nullif(btrim(p_state), '') is null then
    raise exception 'Shipment tracking requires workspace, shipment, state and timestamp';
  end if;

  select * into v_current from public.shipments
  where id = p_shipment_id and workspace_id = p_workspace_id for update;
  if not found then raise exception 'Shipment not found in workspace'; end if;

  insert into public.shipment_events
    (workspace_id, shipment_id, provider_event_id, state, occurred_at)
  values (p_workspace_id, p_shipment_id, p_provider_event_id, btrim(p_state), p_occurred_at)
  on conflict (shipment_id, provider_event_id)
    where provider_event_id is not null do nothing;

  if v_current.occurred_at is null or p_occurred_at > v_current.occurred_at
     or (p_live and p_occurred_at = v_current.occurred_at
         and btrim(p_state) is distinct from v_current.state) then
    update public.shipments set
      state = btrim(p_state),
      occurred_at = p_occurred_at,
      situation = p_situation
    where id = p_shipment_id and workspace_id = p_workspace_id;
    return true;
  end if;
  return false;
end;
$$;
revoke all on function public.apply_shipment_tracking(uuid,uuid,text,timestamptz,text,text,boolean)
  from public, anon, authenticated;
grant execute on function public.apply_shipment_tracking(uuid,uuid,text,timestamptz,text,text,boolean)
  to service_role;

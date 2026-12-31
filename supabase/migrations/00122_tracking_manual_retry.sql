-- An administrator may retry the original event within its remaining delivery
-- budget. Identity, timestamp, payload and first-attempt boundary stay immutable.
create function public.retry_meta_event(p_event uuid, p_expected timestamptz)
returns boolean language plpgsql security definer
set search_path = pg_catalog, pg_temp as $$
declare
  item public.tracking_events;
  configured public.store_meta_configs;
begin
  if not public.is_admin() then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  select * into item from public.tracking_events
    where id = p_event and workspace_id = public.current_workspace_id() for update;
  if not found or p_expected is null or item.updated_at is distinct from p_expected then return false; end if;
  if item.status <> 'failed' or item.attempts >= 10
     or item.event_time <= statement_timestamp() - interval '7 days'
     or item.first_attempt_at <= statement_timestamp() - interval '47 hours' then return false; end if;
  select * into configured from public.store_meta_configs
    where store_id = item.store_id and workspace_id = item.workspace_id;
  if found and (not configured.enabled or configured.dataset_id <> item.dataset_id) then return false; end if;
  update public.tracking_events set status = 'pending', next_attempt_at = statement_timestamp(),
    lease = null, lease_until = null where id = item.id;
  insert into public.audit_log(workspace_id,actor,table_name,row_id,action,old_row,new_row)
  values(item.workspace_id,auth.uid(),'tracking_events',item.id::text,'UPDATE',
    jsonb_build_object('status',item.status,'attempts',item.attempts),
    jsonb_build_object('status','pending','attempts',item.attempts,'manual_retry',true));
  return true;
end;
$$;
revoke all on function public.retry_meta_event(uuid,timestamptz) from public, anon, service_role;
grant execute on function public.retry_meta_event(uuid,timestamptz) to authenticated;

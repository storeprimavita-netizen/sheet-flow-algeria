drop function public.claim_meta_events(integer);
create function public.claim_meta_events(p_limit integer default 10,p_workspace uuid default null)
returns setof public.tracking_events language plpgsql security invoker set search_path='' as $$
begin
  if p_limit is null or p_limit not between 1 and 20 then raise exception 'Invalid batch size'; end if;
  -- A lost acknowledgement could already be a received event. Stop attempts
  -- before the provider deduplication window ends, even after a long outage.
  update public.tracking_events set status=case when event_time<=now()-interval '7 days' then 'expired' else 'failed' end,
    lease=null,lease_until=null
  where (p_workspace is null or workspace_id=p_workspace) and (status='pending' or (status='sending' and lease_until<=now()))
    and (event_time<=now()-interval '7 days' or first_attempt_at<=now()-interval '47 hours' or attempts>=10);
  return query
  with eligible as (
    select id from public.tracking_events
    where (p_workspace is null or workspace_id=p_workspace) and ((status='pending' and next_attempt_at<=now()) or (status='sending' and lease_until<=now()))
    order by next_attempt_at,id limit p_limit for update skip locked
  )
  update public.tracking_events e set status='sending',attempts=attempts+1,first_attempt_at=coalesce(first_attempt_at,now()),
    lease=gen_random_uuid(),lease_until=now()+interval '2 minutes'
  from eligible where e.id=eligible.id returning e.*;
end; $$;
revoke all on function public.claim_meta_events(integer,uuid) from public,anon,authenticated; grant execute on function public.claim_meta_events(integer,uuid) to service_role;
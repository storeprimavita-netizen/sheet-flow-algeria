-- Pin the dataset and order ownership at capture. A configuration change cannot
-- redirect a queued purchase to a different store, workspace or dataset.
create unique index orders_tracking_owner_idx on public.orders(id,store_id,workspace_id);
create table public.tracking_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  order_id uuid,
  dataset_id text not null check (dataset_id ~ '^[0-9]{1,32}$'),
  event_id text not null check (length(event_id) between 1 and 150),
  event_name text not null check (event_name in ('Purchase','Lead','ViewContent','InitiateCheckout','AddToCart','OrderConfirmed','OrderDelivered','OrderReturned')),
  event_time timestamptz not null,
  consent boolean not null check (consent),
  payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=16384
    and (payload ->> 'event_name') is not distinct from event_name and (payload ->> 'event_id') is not distinct from event_id
    and (payload ->> 'event_time')::bigint is not distinct from floor(extract(epoch from event_time))::bigint),
  status text not null default 'pending' check(status in ('pending','sending','sent','expired','failed','skipped')),
  attempts integer not null default 0 check(attempts between 0 and 10),
  next_attempt_at timestamptz not null default now(),
  first_attempt_at timestamptz,
  lease uuid,
  lease_until timestamptz,
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id) on delete cascade,
  foreign key(order_id,store_id,workspace_id) references public.orders(id,store_id,workspace_id) on delete cascade,
  check ((order_id is null) = (event_name in ('ViewContent','AddToCart','InitiateCheckout'))),
  unique(store_id,event_id,event_name)
);
alter table public.tracking_events enable row level security;
revoke all on public.tracking_events from public,anon,authenticated;
-- Diagnostics only: matching identifiers and payloads stay on the backend.
grant select(id,workspace_id,store_id,order_id,event_id,event_name,event_time,status,attempts,next_attempt_at,updated_at,sent_at)
  on public.tracking_events to authenticated;
grant select,insert,update,delete on public.tracking_events to service_role;
create policy tracking_admin_read on public.tracking_events for select to authenticated
using (workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.tracking_events
for each row execute function public.set_updated_at();
create index tracking_pending_idx on public.tracking_events(next_attempt_at) where status='pending';
create index tracking_lease_idx on public.tracking_events(lease_until) where status='sending';
create index tracking_admin_idx on public.tracking_events(workspace_id,store_id,event_time desc);
create index tracking_order_idx on public.tracking_events(order_id) where order_id is not null;

create function public.claim_meta_events(p_limit integer default 10)
returns setof public.tracking_events language plpgsql security invoker set search_path='' as $$
begin
  if p_limit is null or p_limit not between 1 and 20 then raise exception 'Invalid batch size'; end if;
  -- A lost acknowledgement could already be a received event. Stop attempts
  -- before the provider deduplication window ends, even after a long outage.
  update public.tracking_events set status=case when event_time<=now()-interval '7 days' then 'expired' else 'failed' end,
    lease=null,lease_until=null
  where (status='pending' or (status='sending' and lease_until<=now()))
    and (event_time<=now()-interval '7 days' or first_attempt_at<=now()-interval '47 hours' or attempts>=10);
  return query
  with eligible as (
    select id from public.tracking_events
    where (status='pending' and next_attempt_at<=now()) or (status='sending' and lease_until<=now())
    order by next_attempt_at,id limit p_limit for update skip locked
  )
  update public.tracking_events e set status='sending',attempts=attempts+1,first_attempt_at=coalesce(first_attempt_at,now()),
    lease=gen_random_uuid(),lease_until=now()+interval '2 minutes'
  from eligible where e.id=eligible.id returning e.*;
end; $$;

create function public.finish_meta_event(p_id uuid,p_lease uuid,p_result text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
  if p_result is null or p_result not in ('retry','sent','failed','skipped','expired') then raise exception 'Unknown result'; end if;
  update public.tracking_events set status=case when p_result='retry' and attempts<10 then 'pending'
    when p_result='retry' then 'failed' else p_result end,
    next_attempt_at=now()+make_interval(secs=>least(3600,30*(2^attempts)::integer)),
    sent_at=case when p_result='sent' then now() end,lease=null,lease_until=null
  where id=p_id and status='sending' and lease=p_lease;
  return found;
end; $$;
revoke all on function public.claim_meta_events(integer),public.finish_meta_event(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_meta_events(integer),public.finish_meta_event(uuid,uuid,text) to service_role;

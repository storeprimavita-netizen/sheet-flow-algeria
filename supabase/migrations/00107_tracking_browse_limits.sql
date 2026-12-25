-- No raw IP, customer data or browser-selected bucket keys.
create table public.tracking_browse_limits (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  ip_bucket text not null check (ip_bucket ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz not null default now(),
  starts_at timestamptz not null,
  requests integer not null check (requests between 1 and 60),
  primary key(store_id,ip_bucket),
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id) on delete cascade
);
create index tracking_browse_expiry on public.tracking_browse_limits(starts_at);
alter table public.tracking_browse_limits enable row level security;
revoke all on public.tracking_browse_limits from public,anon,authenticated;
grant select,insert,update,delete on public.tracking_browse_limits to service_role;
create trigger tracking_browse_updated before update on public.tracking_browse_limits
  for each row execute function public.set_updated_at();

create function public.reserve_tracking_browse_slot(p_workspace uuid,p_store uuid,p_bucket text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare admitted integer;
begin
  delete from public.tracking_browse_limits where (store_id,ip_bucket) in (
    select store_id,ip_bucket from public.tracking_browse_limits
    where starts_at < now()-interval '2 hours' order by starts_at limit 32 for update skip locked
  );
  insert into public.tracking_browse_limits as b (workspace_id,store_id,ip_bucket,starts_at,requests)
    values(p_workspace,p_store,p_bucket,now(),1)
    on conflict(store_id,ip_bucket) do update set
      requests=case when b.starts_at <= now()-interval '1 hour' then 1 else b.requests+1 end,
      starts_at=case when b.starts_at <= now()-interval '1 hour' then now() else b.starts_at end
    where b.workspace_id=p_workspace and (b.requests<60 or b.starts_at<=now()-interval '1 hour')
    returning requests into admitted;
  return admitted is not null;
end $$;
revoke all on function public.reserve_tracking_browse_slot(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_tracking_browse_slot(uuid,uuid,text) to service_role;

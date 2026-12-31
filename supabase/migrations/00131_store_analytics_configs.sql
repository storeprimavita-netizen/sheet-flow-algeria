-- CLARITY-1: independent per-store public analytics configuration, with no credentials.
create table public.store_analytics_configs (
  store_id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  clarity_project_id text check(clarity_project_id ~ '^[a-z0-9]{5,32}$'),
  updated_at timestamptz not null default now(),
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id) on delete cascade
);
create index store_analytics_workspace_idx on public.store_analytics_configs(workspace_id);
alter table public.store_analytics_configs enable row level security;
revoke all on public.store_analytics_configs from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.store_analytics_configs to authenticated,service_role;
create policy analytics_admin on public.store_analytics_configs for all to authenticated
  using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()))
  with check(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.store_analytics_configs
  for each row execute function public.set_updated_at();
create trigger audit after insert or update or delete on public.store_analytics_configs
  for each row execute function public.audit_row();

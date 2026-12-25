-- The legacy integration_configs key is workspace/provider and also drives inbound webhooks.
-- One tracking destination per store preserves independent merchants within a workspace.
create table public.store_meta_configs (
  store_id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  dataset_id text not null check(dataset_id ~ '^[0-9]{1,32}$'),
  graph_version text not null check(graph_version ~ '^v[0-9]{1,3}\.[0-9]+$'),
  purchase_trigger text not null check(purchase_trigger in ('submit','confirmed')),
  enabled boolean not null default false,
  lifecycle boolean not null default true,
  secret text check (length(secret) between 1 and 16384),
  key_version text check(key_version ~ '^[A-Z0-9_]{1,30}$'),
  has_token boolean generated always as (secret is not null) stored,
  has_test_code boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check((key_version is null) = (secret is null)),
  check((not enabled and not has_test_code) or secret is not null),
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id) on delete cascade
);
create index store_meta_workspace_idx on public.store_meta_configs(workspace_id);
alter table public.store_meta_configs enable row level security;
revoke all on public.store_meta_configs from public,anon,authenticated,service_role;
grant select(store_id,workspace_id,dataset_id,graph_version,purchase_trigger,enabled,lifecycle,has_token,has_test_code,updated_at)
  on public.store_meta_configs to authenticated;
grant select,insert,update,delete on public.store_meta_configs to service_role;
create policy meta_config_read on public.store_meta_configs for select to authenticated
  using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.store_meta_configs for each row execute function public.set_updated_at();
create trigger audit after insert or update or delete on public.store_meta_configs for each row execute function public.audit_row();

-- Only indicator names are readable by authorized admins; no matching identifier or payload is granted.
alter table public.tracking_events add column match_signals text[] generated always as
  (array_remove(array[
    case when (payload->'user_data') ? 'ph' then 'phone' end,
    case when (payload->'user_data') ? 'fbp' then 'fbp' end,
    case when (payload->'user_data') ? 'fbc' then 'fbc' end,
    case when (payload->'user_data') ? 'client_ip_address' then 'ip' end,
    case when (payload->'user_data') ? 'client_user_agent' then 'ua' end,
    case when (payload->'user_data') ? 'external_id' then 'external' end
  ],null)) stored;
grant select(match_signals) on public.tracking_events to authenticated;

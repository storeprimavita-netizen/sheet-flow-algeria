-- An unverified claim never reserves a name globally. Only a verified claim owns it.
create table public.store_domains (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  hostname text not null check(length(hostname) between 4 and 253 and hostname ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$'),
  challenge uuid not null default gen_random_uuid(),
  requested_at timestamptz not null default now(),
  verified_at timestamptz,
  tls_ready_at timestamptz,
  updated_at timestamptz not null default now(),
  check(tls_ready_at is null or verified_at is not null),
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id) on delete cascade,
  unique(store_id,hostname)
);
create unique index store_domains_verified_hostname on public.store_domains(hostname) where verified_at is not null;
create index store_domains_workspace_store on public.store_domains(workspace_id,store_id);
create trigger set_updated_at before update on public.store_domains for each row execute function public.set_updated_at();
alter table public.store_domains enable row level security;
revoke all on public.store_domains from public,anon,authenticated;
grant select,delete on public.store_domains to authenticated;
grant insert(workspace_id,store_id,hostname) on public.store_domains to authenticated;
grant select,insert,update,delete on public.store_domains to service_role;
create policy sd_read on public.store_domains for select to authenticated using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create policy sd_request on public.store_domains for insert to authenticated with check(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create policy sd_remove on public.store_domains for delete to authenticated using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger audit after insert or update or delete on public.store_domains for each row execute function public.audit_row();

-- Disabling clears DNS and TLS proofs and rotates the random TXT challenge; release is immediate.
create function public.deactivate_store_domain(p_id uuid,p_store uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin only'; end if;
 update public.store_domains set verified_at=null,tls_ready_at=null,challenge=gen_random_uuid(),requested_at=statement_timestamp()
   where id=p_id and store_id=p_store and workspace_id=public.current_workspace_id();
 return found;
end $$;
revoke all on function public.deactivate_store_domain(uuid,uuid) from public,anon;
grant execute on function public.deactivate_store_domain(uuid,uuid) to authenticated;

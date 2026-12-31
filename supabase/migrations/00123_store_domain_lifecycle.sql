-- Distinguish requested routing from independently attested DNS/TLS readiness.
alter table public.store_domains
  add column active boolean not null default false,
  add column verified_expires_at timestamptz,
  add column tls_expires_at timestamptz,
  add column tls_provider text,
  add column tls_evidence text,
  add column tls_status text not null default 'pending'
    check(tls_status in ('pending','ready','revoked','failed')),
  add constraint store_domain_activation_proofs check (
    not active or (verified_at is not null and tls_ready_at is not null)
  );
create index store_domains_active_host on public.store_domains(hostname) where active;

-- DNS has already been queried by the backend. Serialize hostname claims so an
-- expired proof can be safely released before assigning a newly proven request.
create function public.record_store_domain_verification(
  p_id uuid,p_store uuid,p_workspace uuid,p_host text,p_challenge uuid
) returns boolean language plpgsql security invoker set search_path='' as $$
declare target public.store_domains;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_host,72819));
  select * into target from public.store_domains
    where id=p_id and store_id=p_store and workspace_id=p_workspace
      and hostname=p_host and challenge=p_challenge for update;
  if not found then return false; end if;
  update public.store_domains set
    active=false,verified_at=null,verified_expires_at=null,
    tls_ready_at=null,tls_expires_at=null,tls_provider=null,tls_evidence=null,
    tls_status='pending',challenge=gen_random_uuid(),requested_at=statement_timestamp()
  where hostname=p_host and id<>p_id and verified_at is not null
    and verified_expires_at<=statement_timestamp();
  update public.store_domains set
    verified_at=statement_timestamp(),
    verified_expires_at=statement_timestamp()+interval '30 days'
  where id=p_id;
  return true;
end; $$;
revoke all on function public.record_store_domain_verification(uuid,uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.record_store_domain_verification(uuid,uuid,uuid,text,uuid) to service_role;

-- Only the deployment operator can attest a certificate/provider result.
-- Browser administrators never supply these fields or call this function.
create function public.attest_store_domain_tls(
  p_id uuid,p_host text,p_challenge uuid,p_outcome text,
  p_expires_at timestamptz default null,p_provider text default null,p_evidence text default null
) returns boolean language plpgsql security invoker set search_path='' as $$
declare target public.store_domains;
begin
  if p_outcome is null or p_outcome not in ('ready','revoked','failed') then
    raise exception 'Invalid certificate outcome';
  end if;
  if p_outcome='ready' and (
    p_expires_at is null or p_expires_at<=statement_timestamp()
    or p_provider is null or p_provider !~ '^[a-z0-9_-]{1,40}$'
    or p_evidence is null or p_evidence !~ '^[A-Za-z0-9_.:-]{1,200}$'
  ) then raise exception 'A current certificate and provider evidence are required'; end if;
  select * into target from public.store_domains
    where id=p_id and hostname=p_host and challenge=p_challenge for update;
  if not found then return false; end if;
  if p_outcome='ready' and (
    target.verified_at is null or target.verified_expires_at is null
    or target.verified_expires_at<=statement_timestamp()
  ) then raise exception 'Current domain ownership proof required'; end if;
  update public.store_domains set
    tls_status=p_outcome,
    tls_ready_at=case when p_outcome='ready' then statement_timestamp() end,
    tls_expires_at=case when p_outcome='ready' then p_expires_at end,
    tls_provider=case when p_outcome='ready' then p_provider end,
    tls_evidence=case when p_outcome='ready' then p_evidence end,
    active=case when p_outcome='ready' then active else false end
  where id=p_id;
  return true;
end; $$;
revoke all on function public.attest_store_domain_tls(uuid,text,uuid,text,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.attest_store_domain_tls(uuid,text,uuid,text,timestamptz,text,text) to service_role;

create function public.activate_store_domain(p_id uuid,p_store uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  update public.store_domains set active=true
    where id=p_id and store_id=p_store and workspace_id=public.current_workspace_id()
      and verified_at is not null and verified_expires_at>statement_timestamp()
      and tls_status='ready' and tls_ready_at is not null and tls_expires_at>statement_timestamp();
  return found;
end; $$;
revoke all on function public.activate_store_domain(uuid,uuid) from public,anon;
grant execute on function public.activate_store_domain(uuid,uuid) to authenticated;

-- Disabling stops routing immediately while allowing reactivation with current proofs.
create or replace function public.deactivate_store_domain(p_id uuid,p_store uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  update public.store_domains set active=false
    where id=p_id and store_id=p_store and workspace_id=public.current_workspace_id();
  return found;
end; $$;

-- Releasing ownership is explicit and invalidates any in-flight DNS/TLS checks.
create function public.reset_store_domain(p_id uuid,p_store uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  update public.store_domains set
    active=false,verified_at=null,verified_expires_at=null,
    tls_ready_at=null,tls_expires_at=null,tls_provider=null,tls_evidence=null,
    tls_status='pending',challenge=gen_random_uuid(),requested_at=statement_timestamp()
  where id=p_id and store_id=p_store and workspace_id=public.current_workspace_id();
  return found;
end; $$;
revoke all on function public.reset_store_domain(uuid,uuid) from public,anon;
grant execute on function public.reset_store_domain(uuid,uuid) to authenticated;

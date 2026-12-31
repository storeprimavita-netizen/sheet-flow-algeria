-- Legacy 00118 proofs did not have an expiry column. Derive their bound from
-- the recorded verification time using the existing thirty-day policy. This
-- never establishes a fresh proof, TLS readiness or automatic activation.
update public.store_domains
  set verified_expires_at=verified_at+interval '30 days',active=false
  where verified_at is not null and verified_expires_at is null;

create or replace function public.record_store_domain_verification(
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
    and coalesce(verified_expires_at,verified_at+interval '30 days')<=statement_timestamp();
  update public.store_domains set
    verified_at=statement_timestamp(),
    verified_expires_at=statement_timestamp()+interval '30 days'
  where id=p_id;
  return true;
end; $$;
revoke all on function public.record_store_domain_verification(uuid,uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.record_store_domain_verification(uuid,uuid,uuid,text,uuid) to service_role;

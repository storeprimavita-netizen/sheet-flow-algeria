-- An operator can escalate an unknown outcome, never release its reservation.
create table public.shipment_reconciliation_reviews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  order_id uuid not null,
  requested_by uuid not null references auth.users(id),
  reason text not null check(reason in ('missing_response','provider_unavailable','operator_review')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(order_id,workspace_id) references public.orders(id,workspace_id) on delete cascade
);
create index reconciliation_reviews_order_idx on public.shipment_reconciliation_reviews(workspace_id,order_id);
alter table public.shipment_reconciliation_reviews enable row level security;
revoke all on public.shipment_reconciliation_reviews from public,anon,authenticated;
grant select on public.shipment_reconciliation_reviews to authenticated;
grant all on public.shipment_reconciliation_reviews to service_role;
create policy reconciliation_admin_read on public.shipment_reconciliation_reviews for select to authenticated
  using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.shipment_reconciliation_reviews
  for each row execute function public.set_updated_at();

create function public.request_dispatch_reconciliation(
  p_workspace_id uuid,p_order_id uuid,p_actor uuid,p_reason text
) returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare v_id uuid;
begin
  if not exists(select 1 from public.profiles where user_id=p_actor and workspace_id=p_workspace_id
    and role='admin' and is_active) then raise exception 'Forbidden'; end if;
  perform 1 from public.shipment_dispatch_claims
  where workspace_id=p_workspace_id and order_id=p_order_id and state in ('pending','uncertain') for update;
  if not found then raise exception 'No unresolved claim in workspace'; end if;
  insert into public.shipment_reconciliation_reviews(workspace_id,order_id,requested_by,reason)
  values(p_workspace_id,p_order_id,p_actor,p_reason) returning id into v_id;
  update public.shipment_dispatch_claims set state='uncertain'
  where workspace_id=p_workspace_id and order_id=p_order_id;
  return v_id;
end; $$;
revoke all on function public.request_dispatch_reconciliation(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.request_dispatch_reconciliation(uuid,uuid,uuid,text) to service_role;

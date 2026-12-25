-- STORE-4 private checkout persistence. All identifiers used as rate or replay keys are
-- keyed server-side digests. Receipts carry selection and amounts only, never buyer details.
create table public.store_checkout_receipts (
  order_id uuid primary key references public.orders(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  request_id uuid not null,
  request_digest text not null check (request_digest ~ '^[a-f0-9]{64}$'),
  receipt_id uuid not null unique default gen_random_uuid(),
  selection jsonb not null check (jsonb_typeof(selection)='array'),
  merchandise numeric(12,2) not null check (merchandise > 0),
  delivery_fee numeric(12,2) not null check (delivery_fee > 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  updated_at timestamptz not null default now(),
  unique(store_id,request_id),
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id)
);
alter table public.store_checkout_receipts add constraint receipt_parent_scope
  foreign key(order_id,store_id,workspace_id) references public.orders(id,store_id,workspace_id) on delete cascade;
create index store_receipts_expiry on public.store_checkout_receipts(expires_at);
alter table public.store_checkout_receipts enable row level security;
revoke all on public.store_checkout_receipts from public,anon,authenticated,service_role;
grant select,insert,delete on public.store_checkout_receipts to service_role;

create table public.store_checkout_limits (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  identity_digest text not null check (identity_digest ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  attempts integer not null check (attempts > 0),
  updated_at timestamptz not null default now(),
  primary key(store_id,identity_digest),
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id) on delete cascade
);
create index store_checkout_limits_expiry on public.store_checkout_limits(expires_at);
alter table public.store_checkout_limits enable row level security;
revoke all on public.store_checkout_limits from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.store_checkout_limits to service_role;
create trigger set_updated_at before update on public.store_checkout_limits for each row execute function public.set_updated_at();

-- Charge both windows in a single database statement, with consistent digest lock order.
-- The caller must commit this attempt even when limited (no new order written).
create function public.consume_checkout_attempt(p_store uuid,p_ip_digest text,p_phone_digest text)
returns boolean language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare ws uuid; admitted boolean;
begin
  select workspace_id into strict ws from public.stores where id=p_store and status='live';
  if p_ip_digest = p_phone_digest then raise exception 'Limiter keys must be domain separated'; end if;
  with counters as (
    insert into public.store_checkout_limits as l(workspace_id,store_id,identity_digest,expires_at,attempts)
    select ws,p_store,key,statement_timestamp()+interval '10 minutes',1
      from unnest(array[p_ip_digest,p_phone_digest]) key order by key
    on conflict(store_id,identity_digest) do update set
      expires_at=case when l.expires_at<=statement_timestamp() then excluded.expires_at else l.expires_at end,
      attempts=case when l.expires_at<=statement_timestamp() then 1 else least(l.attempts,10)+1 end
    returning identity_digest,attempts
  )
  select bool_and(attempts <= case when identity_digest=p_ip_digest then 10 else 3 end) into admitted from counters;
  return admitted;
end $$;
revoke all on function public.consume_checkout_attempt(uuid,text,text) from public,anon,authenticated;
grant execute on function public.consume_checkout_attempt(uuid,text,text) to service_role;

-- Only the trusted checkout transaction may insert the consent snapshot. Its
-- public UUID is suitable for pixel deduplication and cannot retrieve a receipt.
create table public.order_tracking (
  order_id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  public_event_key uuid not null default gen_random_uuid() unique,
  dataset_id text not null check(dataset_id ~ '^[0-9]{1,32}$'),
  purchase_trigger text not null check(purchase_trigger in ('submit','confirmed')),
  lifecycle boolean not null default true,
  consent boolean not null check(consent),
  source_url text not null check(source_url ~ '^https://[^/?#@]+/[^?#]*$' and length(source_url)<=2048),
  phone_digest text not null check(phone_digest ~ '^[0-9a-f]{64}$'),
  country_digest text not null check(country_digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(order_id,store_id,workspace_id) references public.orders(id,store_id,workspace_id) on delete cascade
);
alter table public.order_tracking enable row level security;
revoke all on public.order_tracking from public,anon,authenticated;
grant select,insert,delete on public.order_tracking to service_role;
grant select(workspace_id,store_id,order_id,public_event_key,purchase_trigger,lifecycle,consent,created_at)
  on public.order_tracking to authenticated;
create policy order_tracking_admin_read on public.order_tracking for select to authenticated
using (workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create index order_tracking_store_idx on public.order_tracking(workspace_id,store_id);
create trigger set_updated_at before update on public.order_tracking for each row execute function public.set_updated_at();
create unique index tracking_order_event_once on public.tracking_events(order_id,event_name) where order_id is not null;

create function private.enqueue_order_conversion(o public.orders,t public.order_tracking,n text,at_time timestamptz)
returns void language plpgsql security invoker set search_path='' as $$
declare
  eid text := t.public_event_key::text || ':' || n;
  body jsonb;
begin
  if o.source <> 'store' or o.exact_merchandise is null or o.delivery_fee is null then
    raise exception 'Attribution requires a priced store checkout';
  end if;
  body := jsonb_build_object('event_name',n,'event_id',eid,'event_time',floor(extract(epoch from at_time))::bigint,
    'action_source',case when n='OrderConfirmed' or (n='Purchase' and t.purchase_trigger='confirmed') then 'phone_call'
      when n in ('OrderDelivered','OrderReturned') then 'system_generated' else 'website' end,
    'event_source_url',t.source_url,'user_data',jsonb_build_object('ph',jsonb_build_array(t.phone_digest),'country',jsonb_build_array(t.country_digest)));
  if n='Purchase' then
    body := body || jsonb_build_object('custom_data',jsonb_build_object('currency','DZD','value',o.exact_merchandise+o.delivery_fee));
  end if;
  insert into public.tracking_events(workspace_id,store_id,order_id,dataset_id,event_id,event_name,event_time,consent,payload)
  values(o.workspace_id,o.store_id,o.id,t.dataset_id,eid,n,at_time,true,body) on conflict do nothing;
end; $$;
revoke all on function private.enqueue_order_conversion(public.orders,public.order_tracking,text,timestamptz) from public,anon,authenticated;

create function private.on_tracking_consent() returns trigger language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
  select * into strict o from public.orders where id=new.order_id and store_id=new.store_id and workspace_id=new.workspace_id;
  perform private.enqueue_order_conversion(o,new,case when new.purchase_trigger='submit' then 'Purchase' else 'Lead' end,new.created_at);
  return null;
end; $$;
revoke all on function private.on_tracking_consent() from public,anon,authenticated;
create trigger capture_submitted_conversion after insert on public.order_tracking for each row execute function private.on_tracking_consent();

create function private.on_order_conversion_transition() returns trigger language plpgsql security definer set search_path='' as $$
declare t public.order_tracking; ts timestamptz := statement_timestamp();
begin
  select * into t from public.order_tracking where order_id=new.id;
  if not found then return null; end if;
  if new.confirmation_status='confirmed' and old.confirmation_status is distinct from new.confirmation_status then
    if t.purchase_trigger='confirmed' then perform private.enqueue_order_conversion(new,t,'Purchase',ts); end if;
    if t.lifecycle then perform private.enqueue_order_conversion(new,t,'OrderConfirmed',ts); end if;
  end if;
  if t.lifecycle and old.delivery_status is distinct from new.delivery_status then
    if new.delivery_status='delivered' then perform private.enqueue_order_conversion(new,t,'OrderDelivered',ts);
    elsif new.delivery_status='returned' then perform private.enqueue_order_conversion(new,t,'OrderReturned',ts);
    end if;
  end if;
  return null;
end; $$;
revoke all on function private.on_order_conversion_transition() from public,anon,authenticated;
create trigger capture_order_conversion after update of confirmation_status,delivery_status on public.orders
for each row when (new.source='store' and (old.confirmation_status is distinct from new.confirmation_status
  or old.delivery_status is distinct from new.delivery_status)) execute function private.on_order_conversion_transition();

create function private.attach_meta_checkout(p_order uuid,p_context jsonb) returns void
language sql security invoker set search_path='' as $$
  insert into public.order_tracking(order_id,workspace_id,store_id,dataset_id,purchase_trigger,lifecycle,consent,
    source_url,phone_digest,country_digest)
  select o.id,o.workspace_id,o.store_id,p_context->>'datasetId',p_context->>'purchaseTrigger',(p_context->>'lifecycle')::boolean,true,
    p_context->>'sourceUrl',p_context->>'phoneDigest',p_context->>'countryDigest'
  from public.orders o where o.id=p_order and o.workspace_id=(p_context->>'workspaceId')::uuid
    and o.store_id=(p_context->>'storeId')::uuid and p_context->'consent'='true'::jsonb
  on conflict(order_id) do nothing;
$$;
revoke all on function private.attach_meta_checkout(uuid,jsonb) from public,anon,authenticated;
grant execute on function private.attach_meta_checkout(uuid,jsonb) to service_role;

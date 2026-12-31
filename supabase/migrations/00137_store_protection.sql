-- D80 submitted-attempt protection. Disabled until a merchant administrator enables it.
-- No pre-submit capture, automatic deletion, coupon math or new role is introduced.
create table public.store_protection_settings (
  store_id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  enabled boolean not null default false,
  distinct_phone_limit integer not null default 3 check(distinct_phone_limit between 1 and 1000),
  window_minutes integer not null default 10 check(window_minutes between 1 and 10080),
  block_seconds integer default 3600 check(block_seconds is null or block_seconds>=60),
  updated_at timestamptz not null default now(),
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id) on delete cascade
);
create table public.store_ip_blocks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  ip inet not null check(masklen(ip)=case family(ip) when 4 then 32 else 128 end),
  blocked_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz,
  released_at timestamptz,
  reset_at timestamptz,
  reason text not null check(length(btrim(reason)) between 1 and 300),
  source text not null check(source in ('manual','automatic')),
  blocked_by uuid references auth.users(id) on delete set null,
  stopped_attempts integer not null default 0 check(stopped_attempts>=0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(store_id,ip), unique(id,store_id,workspace_id),
  check(expires_at is null or isfinite(expires_at)),
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id) on delete cascade
);
create index store_ip_blocks_workspace on public.store_ip_blocks(workspace_id,store_id,blocked_at desc);

-- Security IPs are independent of optional marketing consent/dataset snapshots.
-- Only enabled-policy accepted requests create this row. Legacy orders are not backfilled.
create table public.order_security_context (
  order_id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  request_id uuid not null,
  ip inet not null check(masklen(ip)=case family(ip) when 4 then 32 else 128 end),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default now(),
  unique(store_id,request_id),
  foreign key(order_id,store_id,workspace_id) references public.orders(id,store_id,workspace_id) on delete cascade
);
create index order_security_ip_window on public.order_security_context(store_id,ip,created_at,order_id);

-- Shared STORE-5 foundation: this slice captures validated blocked submissions only.
create table public.checkout_sessions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  request_id uuid not null,
  request_digest text not null check(request_digest ~ '^[a-f0-9]{64}(\.[a-f0-9]{64})?$'),
  page_slug text not null check(length(page_slug) between 1 and 120),
  product_id uuid,
  buyer jsonb not null check(jsonb_typeof(buyer)='object' and octet_length(buyer::text)<=16384),
  quote jsonb not null check(jsonb_typeof(quote)='object' and octet_length(quote::text)<=65536),
  ip inet not null check(masklen(ip)=case family(ip) when 4 then 32 else 128 end),
  block_id uuid not null,
  reason text not null default 'blocked_ip' check(reason='blocked_ip'),
  status text not null default 'open' check(status in ('open','converted','contacted')),
  converted_order_id uuid,
  converted_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default now(),
  unique(store_id,request_id),
  check(converted_order_id is null or (status='converted' and converted_at is not null)),
  foreign key(store_id,workspace_id) references public.stores(id,workspace_id) on delete cascade,
  foreign key(product_id,workspace_id) references public.products(id,workspace_id) on delete set null(product_id),
  foreign key(block_id,store_id,workspace_id) references public.store_ip_blocks(id,store_id,workspace_id),
  foreign key(converted_order_id,store_id,workspace_id) references public.orders(id,store_id,workspace_id) on delete set null(converted_order_id)
);
create index checkout_sessions_admin on public.checkout_sessions(workspace_id,store_id,created_at desc,id);

alter table public.store_protection_settings enable row level security;
alter table public.store_ip_blocks enable row level security;
alter table public.order_security_context enable row level security;
alter table public.checkout_sessions enable row level security;
revoke all on public.store_protection_settings,public.store_ip_blocks,public.order_security_context,public.checkout_sessions from public,anon,authenticated,service_role;
grant select on public.store_protection_settings,public.store_ip_blocks,public.order_security_context to authenticated;
grant select(id,workspace_id,store_id,request_id,page_slug,product_id,buyer,quote,ip,block_id,reason,status,converted_order_id,converted_at,created_at,updated_at)
  on public.checkout_sessions to authenticated;
grant select,insert,update,delete on public.store_protection_settings,public.store_ip_blocks,public.order_security_context,public.checkout_sessions to service_role;
create policy protection_admin_read on public.store_protection_settings for select to authenticated using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create policy ip_blocks_admin_read on public.store_ip_blocks for select to authenticated using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create policy security_context_admin_read on public.order_security_context for select to authenticated using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create policy checkout_sessions_admin_read on public.checkout_sessions for select to authenticated using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));
create trigger set_updated_at before update on public.store_protection_settings for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.store_ip_blocks for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.order_security_context for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.checkout_sessions for each row execute function public.set_updated_at();
create trigger audit after insert or update or delete on public.store_protection_settings for each row execute function public.audit_row();
create trigger audit after insert or update or delete on public.store_ip_blocks for each row execute function public.audit_row();

create function private.store_security_ip(p_value text) returns inet
language plpgsql immutable set search_path=pg_catalog,pg_temp as $$
declare parsed inet;
begin
  if p_value is null or length(p_value) not between 2 and 45 then raise exception 'Invalid IP address' using errcode='22023'; end if;
  begin parsed:=p_value::inet; exception when invalid_text_representation then raise exception 'Invalid IP address' using errcode='22023'; end;
  if masklen(parsed)<>(case family(parsed) when 4 then 32 else 128 end) then raise exception 'A full IP address is required' using errcode='22023'; end if;
  return parsed;
end $$;
create function private.lock_store_security_ip(p_store uuid,p_ip inet) returns void
language sql set search_path=pg_catalog,pg_temp as $$
  select pg_advisory_xact_lock(hashtextextended(p_store::text||':shield:'||host(p_ip),137));
$$;
revoke all on function private.store_security_ip(text),private.lock_store_security_ip(uuid,inet) from public,anon,authenticated;
grant execute on function private.store_security_ip(text),private.lock_store_security_ip(uuid,inet) to service_role;

create function public.save_store_protection(p_store uuid,p_enabled boolean,p_distinct_phone_limit integer,p_window_minutes integer,p_block_seconds integer,p_expected timestamptz)
returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ws uuid:=public.current_workspace_id(); settings_row public.store_protection_settings;
begin
  if not public.is_admin() or auth.uid() is null then raise exception 'Forbidden' using errcode='42501'; end if;
  perform 1 from public.stores where id=p_store and workspace_id=ws for share;
  if not found then raise exception 'Forbidden' using errcode='42501'; end if;
  if p_enabled is null or p_distinct_phone_limit is null or p_distinct_phone_limit not between 1 and 1000
    or p_window_minutes is null or p_window_minutes not between 1 and 10080
    or (p_block_seconds is not null and p_block_seconds<60) then raise exception 'Invalid protection settings' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_store::text||':shield-config',137));
  select * into settings_row from public.store_protection_settings where store_id=p_store and workspace_id=ws for update;
  if found then
    if p_expected is null or p_expected is distinct from settings_row.updated_at then return false; end if;
    update public.store_protection_settings set enabled=p_enabled,distinct_phone_limit=p_distinct_phone_limit,window_minutes=p_window_minutes,block_seconds=p_block_seconds where store_id=p_store;
  else
    if p_expected is not null then return false; end if;
    insert into public.store_protection_settings(store_id,workspace_id,enabled,distinct_phone_limit,window_minutes,block_seconds)
      values(p_store,ws,p_enabled,p_distinct_phone_limit,p_window_minutes,p_block_seconds);
  end if;
  return true;
end $$;
revoke all on function public.save_store_protection(uuid,boolean,integer,integer,integer,timestamptz) from public,anon,service_role;
grant execute on function public.save_store_protection(uuid,boolean,integer,integer,integer,timestamptz) to authenticated;

create function public.block_store_ip(p_store uuid,p_ip text,p_expires_at timestamptz,p_reason text)
returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ws uuid:=public.current_workspace_id(); address inet; result_id uuid; action_at timestamptz;
begin
  if not public.is_admin() or auth.uid() is null then raise exception 'Forbidden' using errcode='42501'; end if;
  perform 1 from public.stores where id=p_store and workspace_id=ws for share;
  if not found then raise exception 'Forbidden' using errcode='42501'; end if;
  if p_reason is null or length(btrim(p_reason)) not between 1 and 300 or
    (p_expires_at is not null and (not isfinite(p_expires_at) or p_expires_at<=statement_timestamp()))
    then raise exception 'A reason and future expiry or explicit indefinite block are required' using errcode='22023'; end if;
  address:=private.store_security_ip(p_ip);
  perform private.lock_store_security_ip(p_store,address);
  action_at:=clock_timestamp();
  if p_expires_at is not null and p_expires_at<=action_at then raise exception 'Expiry has elapsed' using errcode='22023'; end if;
  insert into public.store_ip_blocks(workspace_id,store_id,ip,blocked_at,expires_at,reason,source,blocked_by)
    values(ws,p_store,address,action_at,p_expires_at,btrim(p_reason),'manual',auth.uid())
    on conflict(store_id,ip) do update set blocked_at=action_at,expires_at=excluded.expires_at,
      released_at=null,reason=excluded.reason,source='manual',blocked_by=auth.uid(),stopped_attempts=0
    returning id into result_id;
  return result_id;
end $$;
revoke all on function public.block_store_ip(uuid,text,timestamptz,text) from public,anon,service_role;
grant execute on function public.block_store_ip(uuid,text,timestamptz,text) to authenticated;

create function public.unblock_store_ip(p_store uuid,p_block uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ws uuid:=public.current_workspace_id(); address inet; action_at timestamptz;
begin
  if not public.is_admin() or auth.uid() is null then raise exception 'Forbidden' using errcode='42501'; end if;
  perform 1 from public.stores where id=p_store and workspace_id=ws for share;
  if not found then raise exception 'Forbidden' using errcode='42501'; end if;
  -- Read immutable identity first; acquire the shared IP lock before the state row.
  select ip into address from public.store_ip_blocks where id=p_block and store_id=p_store and workspace_id=ws;
  if not found then return false; end if;
  perform private.lock_store_security_ip(p_store,address);
  action_at:=clock_timestamp();
  update public.store_ip_blocks set released_at=action_at,reset_at=action_at
    where id=p_block and store_id=p_store and workspace_id=ws;
  return found;
end $$;
revoke all on function public.unblock_store_ip(uuid,uuid) from public,anon,service_role;
grant execute on function public.unblock_store_ip(uuid,uuid) to authenticated;

-- Both new lifecycle kinds use existing lower-case display keys. Preserve00134's exact domain-key rule.
alter table public.status_label_overrides drop constraint status_label_overrides_kind_check;
alter table public.status_label_overrides add constraint status_label_overrides_kind_check
  check(kind in ('confirmation','delivery','product','task','stock','store','review','tracking','domain','checkout','protection'));

-- Replace the sole RPC signature; the new optional context preserves nine-argument callers.
-- No CASCADE: unexpected database dependencies must stop deployment for review.
drop function public.submit_store_checkout(text,text,uuid,text,text,text,jsonb,jsonb,jsonb);
-- Internal write boundary. Invoked only after backend verification of the signed quote, normalized
-- form and current form configuration. Repeat business-critical checks under parent locks.
create function public.submit_store_checkout(
  p_store text,p_page text,p_request uuid,p_digest text,p_ip_digest text,p_phone_digest text,
  p_buyer jsonb,p_quote jsonb,p_attribution jsonb default null,p_context jsonb default null
) returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare
  st public.stores; pg public.store_pages; prod public.products; off public.product_offers;
  fee public.wilaya_fees; rc public.store_checkout_receipts; vf public.product_variants;
  form public.product_forms;
  ws uuid; buyer_id uuid; oid uuid; line jsonb; unit numeric; subtotal numeric:=0; charge numeric;
  qty int; count_pieces int:=0; deficit int:=0; assigned int; pos int:=0; line_id uuid;
  method public.delivery_type; delivery numeric; v_phone text; buyer_name text; commune text; wil smallint;
  lines jsonb:=p_quote->'lines'; snapshot jsonb:=null; receipt_lines jsonb:='[]'; label text;
  protection public.store_protection_settings; blocked public.store_ip_blocks; captured public.checkout_sessions;
  request_ip inet; active_block boolean:=false; hard_admitted boolean; distinct_phones integer; same_phone boolean;
  window_start timestamptz; newly_captured uuid; decision_at timestamptz;
begin
  select * into st from public.stores where slug=p_store for share;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  ws:=st.workspace_id;
  perform pg_advisory_xact_lock(hashtextextended(st.id::text||p_request::text,0));
  select * into rc from public.store_checkout_receipts where store_id=st.id and request_id=p_request;
  if found then
    if rc.request_digest is distinct from p_digest then return jsonb_build_object('status','conflict'); end if;
    if rc.expires_at<=statement_timestamp() then return jsonb_build_object('status','expired'); end if;
    return jsonb_build_object('status','accepted','receipt',rc.receipt_id);
  end if;
  if st.status<>'live' then return jsonb_build_object('status','unavailable'); end if;
  -- Accepted replay above always wins, including after a merchant imposes a new block.
  select * into captured from public.checkout_sessions where store_id=st.id and request_id=p_request for update;
  if found then
    if captured.request_digest is distinct from p_digest then return jsonb_build_object('status','conflict'); end if;
    if captured.status='converted' then return jsonb_build_object('status','expired'); end if;
  end if;
  select * into protection from public.store_protection_settings where store_id=st.id and workspace_id=ws for share;
  if coalesce(protection.enabled,false) then
    if p_context is null or jsonb_typeof(p_context)<>'object' or (p_context-'ip')<>'{}'::jsonb
      or jsonb_typeof(p_context->'ip') is distinct from 'string' then return jsonb_build_object('status','unavailable'); end if;
    begin request_ip:=private.store_security_ip(p_context->>'ip');
      exception when invalid_parameter_value then return jsonb_build_object('status','unavailable'); end;
    -- Uniform order: request -> captured session -> IP -> catalog/stock.
    perform private.lock_store_security_ip(st.id,request_ip);
    decision_at:=clock_timestamp();
    select * into blocked from public.store_ip_blocks where store_id=st.id and ip=request_ip for update;
    if found and blocked.released_at is null and blocked.expires_at<=decision_at then
      update public.store_ip_blocks set released_at=blocked.expires_at,
        reset_at=greatest(coalesce(reset_at,blocked.expires_at),blocked.expires_at)
        where id=blocked.id returning * into blocked;
    end if;
    active_block:=blocked.id is not null and blocked.released_at is null
      and (blocked.expires_at is null or blocked.expires_at>decision_at);
    -- A definite blocked replay is read-only. Expiry, unblock or a new network re-evaluates it.
    if captured.id is not null and active_block then return jsonb_build_object('status','blocked'); end if;
  end if;
  hard_admitted:=public.consume_checkout_attempt(st.id,p_ip_digest,p_phone_digest);
  -- Active merchant blocks still capture valid submitted attempts, never orders.
  if not hard_admitted and not active_block then return jsonb_build_object('status','limited'); end if;
  select * into pg from public.store_pages where store_id=st.id and slug=p_page and kind='product' and status='published' for share;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  select * into prod from public.products where id=pg.product_id and workspace_id=ws and is_active for update;
  if not found or prod.sale_price is null then return jsonb_build_object('status','unavailable'); end if;
  v_phone:=public.normalize_dz_phone(p_buyer->>'phone'); buyer_name:=btrim(p_buyer->>'name');
  commune:=btrim(p_buyer->>'commune'); wil:=(p_buyer->>'wilaya')::smallint; method:=(p_buyer->>'delivery')::public.delivery_type;
  if v_phone is null or v_phone !~ '^0[567][0-9]{8}$' or coalesce(length(buyer_name),0) not between 1 and 120
     or coalesce(length(commune),0) not between 1 and 100 or wil is null or wil not between 1 and 58
     or method is null or length(p_buyer->>'address')>300 then return jsonb_build_object('status','invalid'); end if;
  select * into form from public.product_forms where product_id=prod.id for share;
  if coalesce(form.fields,'[]'::jsonb) is distinct from p_quote->'fields'
     or not(method::text=any(coalesce(form.delivery_methods,array['home','stopdesk']))) then
     return jsonb_build_object('status','requote'); end if;
  select * into fee from public.wilaya_fees where workspace_id=ws and wilaya_code=wil for share;
  delivery:=case when method='home' then fee.home_fee when fee.stopdesk_available then fee.stopdesk_fee end;
  if fee.stop_shipping or not fee.priced or delivery is null or delivery<=0 or delivery is distinct from (p_quote->>'deliveryFee')::numeric
     then return jsonb_build_object('status','requote'); end if;
  if exists(select from public.wilaya_communes where workspace_id=ws and wilaya_code=wil)
     and not exists(select from public.wilaya_communes where workspace_id=ws and wilaya_code=wil and name=commune)
     then return jsonb_build_object('status','invalid'); end if;
  if jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 50 then return jsonb_build_object('status','invalid'); end if;
  if exists(select from jsonb_array_elements(lines) v group by v->>'variantId' having count(*)>1)
     then return jsonb_build_object('status','invalid'); end if;
  perform 1 from public.product_variants where product_id=prod.id order by id for update;
  select coalesce(sum(stock),0) into assigned from public.product_variants where product_id=prod.id;
  for line in select value from jsonb_array_elements(lines) loop
    line_id:=(line->>'variantId')::uuid; qty:=(line->>'quantity')::integer;
    if qty is null or qty not between 1 and 50 then return jsonb_build_object('status','invalid'); end if;
    count_pieces:=count_pieces+qty;
    if line_id is null then
      if exists(select from public.product_variants where product_id=prod.id) or qty>prod.stock then return jsonb_build_object('status','requote'); end if;
      unit:=round(prod.sale_price); label:=prod.name;
    else
      select * into vf from public.product_variants where id=line_id and product_id=prod.id and is_active;
      if not found then return jsonb_build_object('status','requote'); end if;
      select string_agg(v.label,' / ' order by o.position),
        case when prod.pricing_mode='per_value' then round(prod.sale_price)+sum(v.price_delta)
             when prod.pricing_mode='per_variant' then coalesce(vf.price_override,round(prod.sale_price))
             else round(prod.sale_price) end
        into label,unit from public.product_variant_values j join public.product_option_values v on v.id=j.value_id
        join public.product_options o on o.id=v.option_id where j.variant_id=line_id;
      deficit:=deficit+greatest(0,qty-vf.stock);
    end if;
    if label is null or label is distinct from line->>'label' or unit is null or unit<=0 or unit is distinct from (line->>'unitPrice')::numeric
      then return jsonb_build_object('status','requote'); end if;
    subtotal:=subtotal+qty*unit;
    receipt_lines:=receipt_lines||jsonb_build_array(jsonb_build_object('label',label,'quantity',qty,'unitPrice',unit));
  end loop;
  if deficit>greatest(0,prod.stock-assigned) then return jsonb_build_object('status','requote'); end if;
  charge:=subtotal;
  if p_quote->'offer'->>'id' is not null then
    select * into off from public.product_offers where id=(p_quote->'offer'->>'id')::uuid and product_id=prod.id and is_active
      and kind='quantity' and product_offers.qty=count_pieces and (active_from is null or active_from<=statement_timestamp())
      and (active_to is null or active_to>statement_timestamp()) for share;
    if not found then return jsonb_build_object('status','requote'); end if;
    charge:=least(subtotal,off.total_price);
    snapshot:=jsonb_build_object('id',off.id,'label',off.label,'qty',off.qty,'total',off.total_price);
    if snapshot is distinct from p_quote->'offer' then return jsonb_build_object('status','requote'); end if;
  elsif count_pieces<>1 then return jsonb_build_object('status','invalid'); end if;
  if charge is distinct from (p_quote->>'merchandise')::numeric then return jsonb_build_object('status','requote'); end if;
  if coalesce(protection.enabled,false) then
    if not active_block then
      window_start:=greatest(decision_at-make_interval(mins=>protection.window_minutes),coalesce(blocked.reset_at,'-infinity'::timestamptz));
      select count(distinct o.customer_phone)::integer,coalesce(bool_or(o.customer_phone=v_phone),false)
        into distinct_phones,same_phone
        from public.order_security_context c join public.orders o
          on o.id=c.order_id and o.store_id=c.store_id and o.workspace_id=c.workspace_id
        where c.workspace_id=ws and c.store_id=st.id and c.ip=request_ip and c.created_at>window_start;
      if distinct_phones+(case when same_phone then 0 else 1 end)>protection.distinct_phone_limit then
        insert into public.store_ip_blocks(workspace_id,store_id,ip,blocked_at,expires_at,reason,source)
          values(ws,st.id,request_ip,decision_at,case when protection.block_seconds is not null then decision_at+make_interval(secs=>protection.block_seconds) end,'distinct_phone_threshold','automatic')
          on conflict(store_id,ip) do update set blocked_at=decision_at,expires_at=excluded.expires_at,
            released_at=null,reason=excluded.reason,source='automatic',blocked_by=null,stopped_attempts=0
          returning * into blocked;
        active_block:=true;
      end if;
    end if;
    if active_block then
      insert into public.checkout_sessions(workspace_id,store_id,request_id,request_digest,page_slug,product_id,buyer,quote,ip,block_id,created_at)
        values(ws,st.id,p_request,p_digest,p_page,prod.id,
          jsonb_build_object('name',buyer_name,'phone',v_phone,'wilaya',wil,'commune',commune,'delivery',method,
            'address',coalesce(p_buyer->>'address',''),'fields',coalesce(p_buyer->'fields','{}'::jsonb)),
          jsonb_build_object('merchandise',charge,'deliveryFee',delivery,'total',charge+delivery,'lines',lines,'offer',snapshot),request_ip,blocked.id,decision_at)
        on conflict(store_id,request_id) do nothing returning id into newly_captured;
      if newly_captured is not null then
        update public.store_ip_blocks set stopped_attempts=least(stopped_attempts,2147483646)+1 where id=blocked.id;
      end if;
      return jsonb_build_object('status','blocked');
    end if;
  end if;
  if not hard_admitted then return jsonb_build_object('status','limited'); end if;
  insert into public.customers(workspace_id,name,phone,wilaya_code,commune,address)
    values(ws,buyer_name,v_phone,wil,commune,p_buyer->>'address')
    on conflict(workspace_id,phone) do update set phone=excluded.phone returning id into buyer_id;
  insert into public.orders(workspace_id,store_id,source,product_id,quantity,exact_merchandise,offer_snapshot,
    customer_id,customer_name,customer_phone,wilaya_code,commune,address,delivery_type,delivery_fee,delivery_fee_source,placed_at)
    values(ws,st.id,'store',prod.id,count_pieces,charge,snapshot,buyer_id,buyer_name,v_phone,wil,commune,p_buyer->>'address',
      method,delivery,'wilaya_table',statement_timestamp()) returning id into oid;
  for line in select value from jsonb_array_elements(lines) loop
    insert into public.order_lines(workspace_id,order_id,product_id,position,variant_id,selection_label,quantity,unit_price)
    values(ws,oid,prod.id,pos,(line->>'variantId')::uuid,line->>'label',(line->>'quantity')::int,(line->>'unitPrice')::numeric);
    pos:=pos+1;
  end loop;
  insert into public.store_checkout_receipts(order_id,workspace_id,store_id,request_id,request_digest,selection,merchandise,delivery_fee)
    values(oid,ws,st.id,p_request,p_digest,receipt_lines,charge,delivery) returning * into rc;
  if coalesce(p_buyer->'fields','{}'::jsonb) <> '{}'::jsonb then
    insert into private.store_checkout_answers(order_id,workspace_id,store_id,answers) values(oid,ws,st.id,p_buyer->'fields');
  end if;
  if p_attribution is not null then perform private.attach_meta_checkout(oid,p_attribution); end if;
  if coalesce(protection.enabled,false) then
    insert into public.order_security_context(order_id,workspace_id,store_id,request_id,ip,created_at)
      values(oid,ws,st.id,p_request,request_ip,decision_at);
  end if;
  if captured.id is not null then
    update public.checkout_sessions set status='converted',converted_order_id=oid,converted_at=statement_timestamp() where id=captured.id;
  end if;
  return jsonb_build_object('status','accepted','receipt',rc.receipt_id);
end $$;
revoke all on function public.submit_store_checkout(text,text,uuid,text,text,text,jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.submit_store_checkout(text,text,uuid,text,text,text,jsonb,jsonb,jsonb,jsonb) to service_role;

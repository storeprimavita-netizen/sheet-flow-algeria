-- Internal write boundary. Invoked only after backend verification of the signed quote, normalized
-- form and current form configuration. Repeat business-critical checks under parent locks.
create function public.submit_store_checkout(
  p_store text,p_page text,p_request uuid,p_digest text,p_ip_digest text,p_phone_digest text,
  p_buyer jsonb,p_quote jsonb,p_attribution jsonb default null
) returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare
  st public.stores; pg public.store_pages; prod public.products; off public.product_offers;
  fee public.wilaya_fees; rc public.store_checkout_receipts; vf public.product_variants;
  form public.product_forms;
  ws uuid; buyer_id uuid; oid uuid; line jsonb; unit numeric; subtotal numeric:=0; charge numeric;
  qty int; count_pieces int:=0; deficit int:=0; assigned int; pos int:=0; line_id uuid;
  method public.delivery_type; delivery numeric; v_phone text; buyer_name text; commune text; wil smallint;
  lines jsonb:=p_quote->'lines'; snapshot jsonb:=null; receipt_lines jsonb:='[]'; label text;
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
  if not public.consume_checkout_attempt(st.id,p_ip_digest,p_phone_digest) then return jsonb_build_object('status','limited'); end if;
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
  return jsonb_build_object('status','accepted','receipt',rc.receipt_id);
end $$;
revoke all on function public.submit_store_checkout(text,text,uuid,text,text,text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.submit_store_checkout(text,text,uuid,text,text,text,jsonb,jsonb,jsonb) to service_role;

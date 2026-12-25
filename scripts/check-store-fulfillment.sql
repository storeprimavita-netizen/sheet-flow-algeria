\set ON_ERROR_STOP on
begin;
do $$
declare ws uuid; st uuid; prod uuid; opt uuid; v uuid; var_a uuid; var_b uuid; offer uuid; admin_id uuid:=gen_random_uuid();
req uuid:=gen_random_uuid(); slug text:='qa-'||substr(req::text,1,8);
buyer jsonb:='{"name":"Synthetic","phone":"0551234567","wilaya":16,"commune":"Centre","delivery":"home","fields":{"note":"Test note"}}';
quote jsonb; result jsonb; oid uuid; replacement uuid;
begin
insert into public.workspaces(name) values('STORE-4 stock test') returning id into ws;
insert into auth.users(id,email) values(admin_id,admin_id::text||'@example.invalid');
insert into public.profiles(user_id,workspace_id,role,is_active) values(admin_id,ws,'admin',true)
 on conflict(user_id) do update set workspace_id=excluded.workspace_id,role='admin',is_active=true;
perform set_config('request.jwt.claim.sub',admin_id::text,true);
insert into public.stores(workspace_id,slug,name,status) values(ws,slug,'Test','live') returning id into st;
insert into public.products(workspace_id,name,sale_price,stock) values(ws,'Test item',4000,3) returning id into prod;
insert into public.store_pages(workspace_id,store_id,kind,product_id,slug,title,status)
values(ws,st,'product',prod,'item','Test item','published');
insert into public.wilaya_fees(workspace_id,wilaya_code,home_fee,stopdesk_fee,priced)
values(ws,16,500,300,true) on conflict(workspace_id,wilaya_code) do update set home_fee=500,priced=true,stop_shipping=false;
insert into public.product_options(workspace_id,product_id,name) values(ws,prod,'Size') returning id into opt;
insert into public.product_option_values(workspace_id,product_id,option_id,label) values(ws,prod,opt,'M') returning id into v;
insert into public.product_variants(workspace_id,product_id) values(ws,prod) returning id into var_a;
insert into public.product_variant_values values(var_a,opt,v,prod,ws);
insert into public.product_option_values(workspace_id,product_id,option_id,label) values(ws,prod,opt,'L') returning id into v;
insert into public.product_variants(workspace_id,product_id) values(ws,prod) returning id into var_b;
insert into public.product_variant_values values(var_b,opt,v,prod,ws);
insert into public.product_offers(workspace_id,product_id,kind,label,qty,total_price)
  values(ws,prod,'quantity','Three',3,10000) returning id into offer;
quote:=jsonb_build_object('fields','[]'::jsonb,'deliveryFee',500,'merchandise',10000,'offer',jsonb_build_object('id',offer,'label','Three','qty',3,'total',10000),
 'lines',jsonb_build_array(jsonb_build_object('variantId',var_a,'quantity',2,'unitPrice',4000,'label','M'),jsonb_build_object('variantId',var_b,'quantity',1,'unitPrice',4000,'label','L')));
result:=public.submit_store_checkout(slug,'item',req,repeat('a',64),repeat('b',64),repeat('c',64),buyer,quote);
if result->>'status' is distinct from 'accepted' then raise exception 'expected accepted: %',result; end if;
select order_id into strict oid from public.store_checkout_receipts where receipt_id=(result->>'receipt')::uuid;
if not exists(select from private.store_checkout_answers where order_id=oid and answers->>'note'='Test note') then raise exception 'lost configured answer'; end if;
if (select stock from public.products where id=prod)<>3 then raise exception 'checkout moved stock'; end if;
-- One assigned M + three pooled pieces cannot supply five M, even with alternate UUID spellings.
insert into public.stock_movements(workspace_id,product_id,variant_id,delta,reason) values(ws,prod,var_a,1,'purchase');
begin
  perform public.requote_store_basket(oid,jsonb_build_array(var_a::text,var_a::text,var_a::text,upper(var_a::text),upper(var_a::text)));
  raise exception 'alternate UUID forms consumed the assigned stock twice';
exception when others then
  if sqlerrm <> 'Selected stock unavailable' then raise; end if;
end;
insert into public.stock_movements(workspace_id,product_id,variant_id,delta,reason) values(ws,prod,var_a,-1,'correction');
perform public.transition_order_status(oid,'confirmed',null);
perform public.transition_order_status(oid,null,'bureau_deposited');
if (select stock from public.product_variants where id=var_a)<>-2 or (select stock from public.product_variants where id=var_b)<>-1 then raise exception 'variant stock not allocated'; end if;
perform public.transition_order_status(oid,null,'returned');
if (select stock from public.product_variants where id=var_a)<>0 or (select stock from public.products where id=prod)<>3 then raise exception 'return failed to release'; end if;
update public.product_variants set is_active=false where id=var_a;
replacement:=public.swap_order(oid,null,'Synthetic replacement','0551234578',16::smallint,'Centre','Test');
if (select count(*) from public.order_lines where order_id=replacement)<>2 or not exists(select from public.orders where id=replacement and exact_merchandise=10000 and store_id=st) then raise exception 'swap lost basket'; end if;
if (select stock from public.product_variants where id=var_a)<>-2 or (select stock from public.product_variants where id=var_b)<>-1 then raise exception 'replacement stock mismatch'; end if;
set constraints all immediate;
end $$;
rollback;

\set ON_ERROR_STOP on
begin;
do $$
declare ws uuid; st uuid; prod uuid; req uuid:=gen_random_uuid(); slug text:='qa-'||substr(req::text,1,8);
buyer jsonb:='{"name":"Synthetic","phone":"0551234567","wilaya":16,"commune":"Centre","delivery":"home"}';
quote jsonb:='{"deliveryFee":500,"merchandise":3500,"fields":[],"lines":[{"variantId":null,"quantity":1,"label":"Test item","unitPrice":3500}]}';
result jsonb; replay jsonb; oid uuid;
begin
insert into public.workspaces(name) values('STORE-4 transaction test') returning id into ws;
insert into public.stores(workspace_id,slug,name,status) values(ws,slug,'Test','live') returning id into st;
insert into public.products(workspace_id,name,sale_price,stock) values(ws,'Test item',3500,1) returning id into prod;
insert into public.store_pages(workspace_id,store_id,kind,product_id,slug,title,status)
values(ws,st,'product',prod,'item','Test item','published');
insert into public.wilaya_fees(workspace_id,wilaya_code,home_fee,stopdesk_fee,priced)
values(ws,16,500,300,true) on conflict(workspace_id,wilaya_code) do update set home_fee=500,priced=true,stop_shipping=false;
result:=public.submit_store_checkout(slug,'item',req,repeat('a',64),repeat('b',64),repeat('c',64),buyer,quote);
if result->>'status' is distinct from 'accepted' then raise exception 'expected accepted: %',result; end if;
set constraints all immediate;
select order_id into strict oid from public.store_checkout_receipts where receipt_id=(result->>'receipt')::uuid;
if not exists(select from public.orders where id=oid and exact_merchandise=3500 and delivery_fee=500 and confirmation_status='wait_for_confirmation') then raise exception 'bad parent'; end if;
if not exists(select from public.order_lines where order_id=oid and unit_price=3500 and quantity=1) then raise exception 'bad lines'; end if;
if (select stock from public.products where id=prod)<>1 then raise exception 'placement moved stock'; end if;
update public.products set sale_price=4000 where id=prod;
replay:=public.submit_store_checkout(slug,'item',req,repeat('a',64),repeat('b',64),repeat('c',64),buyer,quote);
if replay is distinct from result then raise exception 'replay changed receipt'; end if;
if public.submit_store_checkout(slug,'item',req,repeat('d',64),repeat('b',64),repeat('c',64),buyer,quote)->>'status'<>'conflict' then raise exception 'changed request accepted'; end if;
if public.submit_store_checkout(slug,'item',gen_random_uuid(),repeat('d',64),repeat('b',64),repeat('c',64),buyer,quote)->>'status'<>'requote' then raise exception 'stale price accepted'; end if;
if (select count(*) from public.orders where workspace_id=ws)<>1 then raise exception 'extra order'; end if;
if to_regprocedure('public.submit_store_checkout(text,text,uuid,text,text,text,jsonb,jsonb,jsonb)') is not null
or has_function_privilege('anon','public.submit_store_checkout(text,text,uuid,text,text,text,jsonb,jsonb,jsonb,jsonb)','execute')
or has_function_privilege('authenticated','public.submit_store_checkout(text,text,uuid,text,text,text,jsonb,jsonb,jsonb,jsonb)','execute')
or has_table_privilege('authenticated','public.store_checkout_receipts','select') then raise exception 'unsafe checkout grants'; end if;
end $$;
rollback;

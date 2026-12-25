import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";

const local = /^http:\/\/(127\.0\.0\.1|localhost):/.test(process.env.LOCAL_SUPABASE_URL ?? "");
test.skipIf(!local)("actual store checkout snapshots consent, emits one purchase and attributes lifecycle transitions", () => {
  const sql = `
    begin;
    do $fixture$
    declare
      ws uuid; st uuid; pid uuid; oid uuid; req uuid := gen_random_uuid(); tag text := substr(req::text,1,8);
      slug text := 'meta-' || tag; ctx jsonb; buyer jsonb; quote jsonb; result jsonb; events text[];
    begin
      insert into public.workspaces(name) values ('Meta transaction fixture') returning id into ws;
      insert into public.stores(workspace_id,name,slug,status) values(ws,'Synthetic',slug,'live') returning id into st;
      insert into public.products(workspace_id,name,stock,sale_price) values(ws,'Fixture',10,2500) returning id into pid;
      insert into public.store_pages(workspace_id,store_id,slug,title,status,product_id) values(ws,st,'product','Fixture','published',pid);
      insert into public.wilaya_fees(workspace_id,wilaya_code,home_fee,stopdesk_fee,priced) values(ws,16,400,250,true)
        on conflict(workspace_id,wilaya_code) do update set priced=true,home_fee=400;
      buyer := '{"name":"Synthetic fixture","phone":"0551234567","commune":"Alger","wilaya":16,"delivery":"home"}';
      quote := '{"fields":[],"lines":[{"quantity":1,"unitPrice":2500,"label":"Fixture","variantId":null}],"deliveryFee":400,"merchandise":2500}';
      ctx := jsonb_build_object('workspaceId',ws,'storeId',st,'consent',true,'datasetId','123','sourceUrl','https://example.invalid/s/demo/item',
        'phoneDigest',repeat('a',64),'countryDigest',repeat('b',64),'purchaseTrigger','confirmed','lifecycle',true);
      result := public.submit_store_checkout(slug,'product',req,repeat('a',64),repeat('b',64),repeat('c',64),buyer,quote,ctx);
      if result->>'status' is distinct from 'accepted' then raise exception 'checkout result %',result->>'status'; end if;
      if public.submit_store_checkout(slug,'product',req,repeat('a',64),repeat('b',64),repeat('c',64),buyer,quote,ctx)
        is distinct from result then raise exception 'Receipt replay changed'; end if;
      select order_id into strict oid from public.store_checkout_receipts where store_id=st and request_id=req;
      if (select count(*) from public.tracking_events where order_id=oid and event_name='Lead')<>1 then raise exception 'Submit dedupe'; end if;
      update public.orders set confirmation_status='confirmed' where id=oid;
      update public.orders set confirmation_status='confirmed' where id=oid;
      update public.orders set delivery_status='delivered' where id=oid;
      update public.orders set delivery_status='returned' where id=oid;
      select array_agg(event_name order by event_name) into events from public.tracking_events where order_id=oid;
      if events is distinct from array['Lead','OrderConfirmed','OrderDelivered','OrderReturned','Purchase'] then raise exception 'Events %',events; end if;
      if not exists(select from public.tracking_events e join public.order_tracking t using(order_id)
        where e.order_id=oid and e.event_name='Purchase' and (e.payload#>>'{custom_data,value}')::numeric=2900
        and e.event_id=t.public_event_key::text||':Purchase' and t.public_event_key::text<>result->>'receipt')
        then raise exception 'Purchase does not match authoritative total and public event identity'; end if;
      if exists(select from public.tracking_events where order_id=oid and (payload::text like '%0551234567%' or
        (event_name='OrderReturned' and payload ? 'custom_data'))) then raise exception 'Unsafe event data'; end if;
      set constraints all immediate;
    end $fixture$;
    rollback;
  `;
  const output = execFileSync("docker",["exec","-i","supabase_db_mnw-erp","psql","-X","-U","postgres","-v","ON_ERROR_STOP=1"],{input:sql,encoding:"utf8"});
  expect(output).toContain("ROLLBACK");
});

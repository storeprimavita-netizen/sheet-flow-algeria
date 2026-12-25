import {createClient,type SupabaseClient} from "@supabase/supabase-js";
import {beforeAll,afterAll,describe,it,expect} from "vitest";
import type {Database} from "@/lib/supabase/database.types";
import {otherWorkspaceAdmin} from "@/lib/integrations/carrier-test-fixtures";

const url=process.env.LOCAL_SUPABASE_URL, key=process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY, anon=process.env.LOCAL_SUPABASE_ANON_KEY;
describe.skipIf(!url||!key||!anon||!/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("Store basket authorization and concurrent edits",()=>{
 let admin:Awaited<ReturnType<typeof otherWorkspaceAdmin>>, other:typeof admin;
 let db:SupabaseClient<Database>, orderId="", ws="", product="", store="";
 const slug="basket-"+crypto.randomUUID().slice(0,8);
 beforeAll(async()=>{
  db=createClient<Database>(url!,key!,{auth:{persistSession:false}});
  admin=await otherWorkspaceAdmin(db,url!,anon!);
  other=await otherWorkspaceAdmin(db,url!,anon!);
  ws=admin.workspaceId;
  store=(await db.from("stores").insert({workspace_id:ws,name:"Test",slug,status:"live"}).select("id").single().throwOnError()).data!.id;
  product=(await db.from("products").insert({workspace_id:ws,name:"Item",stock:8,sale_price:4000}).select("id").single().throwOnError()).data!.id;
  await db.from("store_pages").insert({workspace_id:ws,store_id:store,product_id:product,slug:"item",title:"Item",status:"published"}).throwOnError();
  await db.from("wilaya_fees").upsert({workspace_id:ws,wilaya_code:16,priced:true,home_fee:500,stopdesk_fee:300}).throwOnError();
  await db.from("product_offers").insert({workspace_id:ws,product_id:product,kind:"quantity",label:"Pair",qty:2,total_price:7000}).throwOnError();
  const r=await db.rpc("submit_store_checkout",{p_store:slug,p_page:"item",p_request:crypto.randomUUID(),p_digest:"a".repeat(64),p_ip_digest:"b".repeat(64),p_phone_digest:"c".repeat(64),
   p_buyer:{name:"Synthetic",phone:"0551234567",wilaya:16,commune:"Centre",delivery:"home"},
   p_quote:{fields:[],merchandise:4000,deliveryFee:500,lines:[{label:"Item",variantId:null,unitPrice:4000,quantity:1}]},
   p_attribution:{workspaceId:ws,storeId:store,datasetId:"123",consent:true,purchaseTrigger:"submit",lifecycle:true,sourceUrl:"https://example.invalid/s/test/item",phoneDigest:"a".repeat(64),countryDigest:"b".repeat(64)}});
  expect(r.data).toMatchObject({status:"accepted"});
  orderId=(await db.from("orders").select("id").eq("workspace_id",ws).eq("store_id",store).eq("product_id",product).single().throwOnError()).data!.id;
 });
 afterAll(async()=>{
  if(orderId) await db.from("orders").delete().eq("id",orderId).eq("workspace_id",ws).eq("product_id",product).throwOnError();
  if(admin) await admin.dispose(); if(other) await other.dispose();
 });
 it("denies a foreign workspace admin and an anonymous caller",async()=>{
  const args={p_order:orderId,p_pieces:[null,null]};
  expect((await other.client.rpc("requote_store_basket",args)).error).toBeTruthy();
  expect((await createClient(url!,anon!).rpc("requote_store_basket",args)).error).toBeTruthy();
 });
 it("commits one concurrent change, audits it, and preserves receipt and Purchase",async()=>{
  const args={p_order:orderId,p_pieces:[null,null]};
  const preview=(await admin.client.rpc("requote_store_basket",args).throwOnError()).data;
  expect(preview).toMatchObject({oldTotal:4000,newTotal:7000});
  const results=await Promise.all([admin.client.rpc("requote_store_basket",{...args,p_expected:preview}),admin.client.rpc("requote_store_basket",{...args,p_expected:preview})]);
  expect(results.filter(x=>!x.error)).toHaveLength(1);
  expect(results.filter(x=>x.error?.message.includes("quote changed"))).toHaveLength(1);
  expect((await db.from("orders").select("quantity,exact_merchandise,delivery_fee").eq("id",orderId).single()).data).toEqual({quantity:2,exact_merchandise:7000,delivery_fee:500});
  expect((await db.from("store_checkout_receipts").select("selection,merchandise").eq("order_id",orderId).single()).data).toMatchObject({merchandise:4000,selection:[{quantity:1,unitPrice:4000}]});
  expect((await db.from("tracking_events").select("payload").eq("order_id",orderId).eq("event_name","Purchase")).data).toEqual([{payload:expect.objectContaining({custom_data:{value:4500,currency:"DZD"}})}]);
  const history=await db.from("audit_log").select("actor,new_row").eq("workspace_id",ws).eq("row_id",orderId);
  expect(history.data?.filter(e=>e.actor&&e.new_row&&typeof e.new_row==="object"&&"lines" in e.new_row)).toHaveLength(1);
  const single={p_order:orderId,p_pieces:[null]};
  const old=(await admin.client.rpc("requote_store_basket",single).throwOnError()).data;
  await db.from("products").update({sale_price:4250}).eq("workspace_id",ws).eq("id",product).throwOnError();
  expect((await admin.client.rpc("requote_store_basket",{...single,p_expected:old})).error?.message).toContain("quote changed");
  const fresh=(await admin.client.rpc("requote_store_basket",single).throwOnError()).data;
  expect(fresh).toMatchObject({oldTotal:7000,newTotal:4250});
  await admin.client.rpc("requote_store_basket",{...single,p_expected:fresh}).throwOnError();
  expect((await db.from("order_lines").select("quantity,unit_price").eq("order_id",orderId)).data).toEqual([{quantity:1,unit_price:4250}]);
  expect((await admin.client.rpc("requote_store_basket",{p_order:orderId,p_pieces:Array(9).fill(null)})).error?.message).toContain("stock unavailable");
 });
});

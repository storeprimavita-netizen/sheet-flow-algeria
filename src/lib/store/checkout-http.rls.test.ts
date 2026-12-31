import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import {NextRequest} from "next/server";
import {proxy} from "@/proxy";
import type { Database } from "@/lib/supabase/database.types";
import { deleteWorkspaces } from "@/lib/test-cleanup";
import { handleCheckout, readCheckoutReceipt, recoverCheckout } from "./checkout-http";

const url=process.env.LOCAL_SUPABASE_URL;
const service=process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
describe.skipIf(!url||!service||!/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("checkout route with local Postgres",()=>{
  const slug="checkout-"+crypto.randomUUID().slice(0,8);
  let workspace="",product="",storeId="";
  const db=()=>createClient<Database>(url!,service!,{auth:{persistSession:false}});
  beforeEach(async()=>{
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL",url!);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY",service!);
    vi.stubEnv("STORE_CHECKOUT_SIGNING_KEY",crypto.randomUUID());
    workspace=(await db().from("workspaces").insert({name:"Synthetic checkout"}).select("id").single().throwOnError()).data!.id;
    const st=(await db().from("stores").insert({slug,name:"Synthetic",status:"live",workspace_id:workspace}).select("id").single().throwOnError()).data!;
    storeId=st.id;
    product=(await db().from("products").insert({name:"Item",workspace_id:workspace,sale_price:3500,stock:3}).select("id").single().throwOnError()).data!.id;
    await db().from("store_pages").insert({workspace_id:workspace,store_id:st.id,kind:"product",slug:"item",title:"Item",status:"published",product_id:product}).throwOnError();
    await db().from("wilaya_fees").upsert({workspace_id:workspace,wilaya_code:16,priced:true,stop_shipping:false,home_fee:500,stopdesk_fee:300}).throwOnError();
  });
  afterEach(async()=>{
    try { if(workspace) { await db().from("orders").delete().eq("workspace_id",workspace).throwOnError(); expect((await deleteWorkspaces(db(),[workspace])).error).toBeNull(); } }
    finally { vi.unstubAllEnvs(); }
  });
  const selection=()=>({store:slug,page:"item",pieces:[null],offerId:null,requestId:crypto.randomUUID(),wilaya:16,delivery:"home"});
  const post=(mode:"quote"|"submit",body:unknown,cookie="")=>handleCheckout(new Request("http://localhost/api/store/order",{
    method:"POST",headers:{"content-type":"application/json",cookie},body:JSON.stringify(body),
  }),mode);
  test("blocked HTTP outcomes recover privately and retry the same request after unblock without duplicate orders",async()=>{
    await db().from("stores").update({settings:{whatsapp:"213550000000"}}).eq("id",storeId).throwOnError();
    await db().from("store_protection_settings").insert({workspace_id:workspace,store_id:storeId,enabled:true,distinct_phone_limit:1}).throwOnError();
    const first=selection(), q=await post("quote",first), session=q.headers.get("set-cookie")!.split(";")[0];
    const now=Date.now(), clock=vi.spyOn(Date,"now").mockReturnValue(now+3000);
    try {
      const buyer={name:"Synthetic",phone:"0551000001",commune:"Centre",trap:"",fields:{}};
      expect((await post("submit",{...first,...buyer,token:(await q.json()).token},session)).status).toBe(200);
      const second=selection(), signed=await (await post("quote",second,session)).json();
      clock.mockReturnValue(now+6000);
      const payload={...second,...buyer,phone:"0551000002",token:signed.token};
      const result=await post("submit",payload,session);
      expect(result.status).toBe(200);
      expect(result.headers.get("set-cookie")).toBeNull();
      const expected={status:"blocked",whatsappUrl:"https://wa.me/213550000000"};
      expect(await result.json()).toEqual(expected);
      const recover=(cookie:string,page="item")=>recoverCheckout(new Request("http://localhost/api/store/order/recover",{method:"POST",headers:{"content-type":"application/json",cookie},body:JSON.stringify({store:slug,page,requestId:second.requestId})}));
      expect(await (await recover(session)).json()).toEqual(expected);
      expect((await recover("store-checkout-session="+crypto.randomUUID())).status).toBe(404);
      expect((await recover(session,"foreign-page")).status).toBe(404);
      expect(await (await post("submit",payload,session)).json()).toEqual(expected);
      expect((await db().from("checkout_sessions").select("id").eq("workspace_id",workspace).throwOnError()).data).toHaveLength(1);
      expect((await db().from("orders").select("id").eq("workspace_id",workspace).throwOnError()).data).toHaveLength(1);
      await db().from("store_ip_blocks").update({released_at:new Date().toISOString(),reset_at:new Date().toISOString()}).eq("store_id",storeId).throwOnError();
      const saved=await (await post("submit",payload,session)).json();
      expect(saved).toMatchObject({status:"accepted",receipt:expect.any(String)});
      expect(await (await post("submit",payload,session)).json()).toEqual(saved);
      expect((await db().from("orders").select("id").eq("workspace_id",workspace).throwOnError()).data).toHaveLength(2);
    } finally {clock.mockRestore();}
  });
  test("a TLS-attested custom domain authorizes its own quote, submit and private receipt only",async()=>{
    const host=slug+".fixture.net";
    vi.stubEnv("APP_URL","https://app.fixture.net");
    await db().from("store_domains").insert({store_id:storeId,workspace_id:workspace,hostname:host,
      verified_at:new Date().toISOString(),verified_expires_at:new Date(Date.now()+86400000).toISOString(),tls_ready_at:new Date().toISOString(),tls_expires_at:new Date(Date.now()+86400000).toISOString(),tls_status:"ready",active:true}).throwOnError();
    const input=selection();
    const postCustom=async(mode:"quote"|"submit",body:unknown,cookie="")=>{
      const target="https://"+host+"/api/store/order"+(mode==="quote"?"/quote":"");
      const headers=new Headers({host,origin:"https://"+host,"content-type":"application/json",cookie});
      const routed=await proxy(new NextRequest(target,{headers}));
      expect(routed.status).toBe(200);
      for(const name of ["x-mnw-domain-host","x-mnw-domain-store"])headers.set(name,routed.headers.get("x-middleware-request-"+name)!);
      return handleCheckout(new Request(target,{method:"POST",headers,body:JSON.stringify(body)}),mode);
    };
    expect((await postCustom("quote",{...input,store:"foreign"})).status).toBe(403);
    const quote=await postCustom("quote",input);
    expect(quote.status).toBe(200);
    const session=quote.headers.get("set-cookie")!.split(";")[0];
    const signed=await quote.json();
    const now=Date.now();const clock=vi.spyOn(Date,"now").mockReturnValue(now+3000);
    try {
      const result=await postCustom("submit",{...input,name:"Synthetic",phone:"0551234567",commune:"Centre",address:"Fixture",token:signed.token,trap:"",fields:{}},session);
      expect(result.status).toBe(200);
      const {receipt}=await result.json();
      const path="/s/"+slug+"/thanks/"+receipt;
      const receiptRoute=await proxy(new NextRequest("https://"+host+path,{headers:{host}}));
      expect(receiptRoute.status).toBe(200);
      expect(receiptRoute.headers.get("location")).toBeNull();
      expect((await readCheckoutReceipt(slug,receipt,result.headers.get("set-cookie")!.split(";")[0].split("=")[1]))?.total).toBe(4000);
    } finally {clock.mockRestore();}
  });
  test("a late attribution constraint failure rolls back the customer, basket, receipt and event",async()=>{
    const values={
      p_store:slug,p_page:"item",p_request:crypto.randomUUID(),p_digest:"a".repeat(64),
      p_ip_digest:"b".repeat(64),p_phone_digest:"c".repeat(64),
      p_buyer:{name:"Synthetic",phone:"0551234567",wilaya:16,commune:"Centre",delivery:"home"},
      p_quote:{fields:[],merchandise:3500,deliveryFee:500,lines:[{label:"Item",variantId:null,unitPrice:3500,quantity:1}]},
      p_attribution:{workspaceId:workspace,storeId,datasetId:"123",consent:true,purchaseTrigger:"submit",lifecycle:true,
        sourceUrl:"https://example.invalid/s/test/item",phoneDigest:"invalid-digest",countryDigest:"b".repeat(64)},
    };
    const failed=await db().rpc("submit_store_checkout",values);
    expect(failed.error?.code).toBe("23514");
    expect(failed.error?.message).toContain("order_tracking");
    const tables=["customers","orders","order_lines","store_checkout_receipts","order_tracking","tracking_events"] as const;
    for(const table of tables){
      const r=await db().from(table).select("workspace_id",{count:"exact",head:true}).eq("workspace_id",workspace).throwOnError();
      expect(r.count,table).toBe(0);
    }
    values.p_attribution.phoneDigest="d".repeat(64);
    expect((await db().rpc("submit_store_checkout",values).throwOnError()).data).toMatchObject({status:"accepted"});
    for(const table of tables){
      const r=await db().from(table).select("workspace_id",{count:"exact",head:true}).eq("workspace_id",workspace).throwOnError();
      expect(r.count,table).toBe(1);
    }
  });
  test("a replaced signing key rejects recovery, private receipt and replay without creating another order",async()=>{
    const input=selection();
    const q=await post("quote",input);
    const cookie=q.headers.get("Set-Cookie")!.split(";")[0];
    const payload={...input,token:(await q.json()).token,name:"Synthetic",phone:"0551234567",commune:"Centre",trap:"",fields:{}};
    const now=Date.now();
    const clock=vi.spyOn(Date,"now").mockReturnValue(now+3000);
    try {
      const saved=await post("submit",payload,cookie);
      expect(saved.status).toBe(200);
      const id=(await saved.json()).receipt;
      const proof=saved.headers.get("Set-Cookie")!.split(";")[0].split("=")[1];
      vi.stubEnv("STORE_CHECKOUT_SIGNING_KEY",crypto.randomUUID());
      expect(await readCheckoutReceipt(slug,id,proof)).toBeNull();
      const recovered=await recoverCheckout(new Request("http://localhost/api/store/order/recover",{method:"POST",
        headers:{"content-type":"application/json",cookie},body:JSON.stringify({store:slug,page:input.page,requestId:input.requestId})}));
      expect(recovered.status).toBe(404);
      expect(recovered.headers.get("Set-Cookie")).toBeNull();
      expect((await post("submit",payload,cookie)).status).toBe(409);
      expect((await db().from("orders").select("id").eq("workspace_id",workspace)).data).toHaveLength(1);
    } finally {clock.mockRestore();}
  });
  test("a foreign browser origin cannot enter the quote path",async()=>{
    const req=new Request("https://shop.invalid/api/store/order/quote",{method:"POST",headers:{"content-type":"application/json",origin:"https://foreign.invalid"},body:JSON.stringify(selection())});
    expect((await handleCheckout(req,"quote")).status).toBe(403);
  });
  test("malformed, oversized, unavailable product and client price overrides are refused",async()=>{
    expect((await post("quote",{...selection(),total:1})).status).toBe(400);
    expect((await post("quote",{...selection(),page:"missing-page"})).status).toBe(409);
    expect((await post("quote",{...selection(),pieces:Array(20000).fill(null)})).status).toBe(400);
  });
  test("session-bound quote, concurrent submits, private receipt, and replay after price change",async()=>{
    const input=selection();
    const q=await post("quote",input);
    expect(q.status).toBe(200);
    const session=q.headers.get("set-cookie")!.split(";")[0];
    const quoted=await q.json();
    const recover=(cookie:string,page=input.page)=>recoverCheckout(new Request("http://localhost/api/store/order/recover",{
      method:"POST",headers:{"content-type":"application/json",cookie},
      body:JSON.stringify({store:slug,page,requestId:input.requestId}),
    }));
    expect((await recover(session)).status).toBe(404);
    expect(quoted).toMatchObject({status:"quoted",total:4000,deliveryFee:500,merchandise:3500});
    const payload={...input,token:quoted.token,name:"Synthetic Test",phone:"0551234567",commune:"Centre",trap:"",fields:{}};
    expect((await post("submit",payload)).status).toBe(409);
    expect((await post("submit",{...payload,trap:"bot"},session)).status).toBe(400);
    const date=vi.spyOn(Date,"now");
    const current=Date.now();
    try {
      date.mockReturnValue(current+3000);
      const results=await Promise.all([post("submit",payload,session),post("submit",payload,session)]);
      expect(results.map(r=>r.status)).toEqual([200,200]);
      const [first,second]=await Promise.all(results.map(r=>r.json()));
      expect(first).toEqual(second);
      const receipt=first.receipt;
      expect((await recover("")).status).toBe(401);
      expect((await recover("store-checkout-session="+crypto.randomUUID())).status).toBe(404);
      expect((await recover(session,"other-page")).status).toBe(404);
      const proof=results[0].headers.get("set-cookie")!.split(";")[0].split("=")[1];
      expect(await readCheckoutReceipt(slug,receipt)).toBeNull();
      expect(await readCheckoutReceipt("other-store",receipt,proof)).toBeNull();
      const dto=await readCheckoutReceipt(slug,receipt,proof);
      expect(dto).toMatchObject({selection:[{label:"Item",quantity:1,unitPrice:3500}],total:4000});
      expect(JSON.stringify(dto)).not.toMatch(/0551234567|Synthetic Test|Centre/);
      await db().from("products").update({sale_price:4000}).eq("id",product).throwOnError();
      expect(await (await post("submit",payload,session)).json()).toEqual(first);
      expect((await post("submit",{...payload,name:"Changed"},session)).status).toBe(409);
      expect((await db().from("orders").select("id").eq("workspace_id",workspace)).data).toHaveLength(1);
      await db().from("store_pages").update({status:"draft"}).eq("product_id",product).throwOnError();
      const recovered=await Promise.all([recover(session),recover(session)]);
      for(const response of recovered) {
        expect(await response.json()).toEqual({status:"accepted",receipt});
        expect(response.headers.get("Set-Cookie")).toContain(proof);
      }
      date.mockReturnValue(current+31*86400_000);
      expect((await recover(session)).status).toBe(410);
      expect((await db().from("orders").select("id").eq("workspace_id",workspace)).data).toHaveLength(1);
    } finally { date.mockRestore(); }
  });
});

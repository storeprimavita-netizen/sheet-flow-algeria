import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import { otherWorkspaceAdmin } from "@/lib/integrations/carrier-test-fixtures";

const url=process.env.LOCAL_SUPABASE_URL, key=process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY, anon=process.env.LOCAL_SUPABASE_ANON_KEY;
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
describe.skipIf(!url||!key||!anon||!/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("submitted checkout protection on actual Postgres",()=>{
  const svc=()=>createClient<Database>(url!,key!,{auth:{persistSession:false}});
  let owner:Awaited<ReturnType<typeof otherWorkspaceAdmin>>, store:string, slug:string, product:string;
  const quote=()=>({fields:[],merchandise:3500,deliveryFee:500,total:4000,lines:[{label:"Item",variantId:null,unitPrice:3500,quantity:1}]});
  const args=(phone:string,request=crypto.randomUUID(),context:Json={ip:"203.0.113.7"})=>({p_store:slug,p_page:"item",p_request:request,
    p_digest:hash(request)+"."+hash("proof:"+request),p_ip_digest:hash(store+":ip"),p_phone_digest:hash(store+":phone:"+phone),
    p_buyer:{name:"Synthetic",phone,wilaya:16,commune:"Centre",delivery:"home"},p_quote:quote(),p_context:context});
  const submit=async(phone:string,request?:string,context?:Json)=>(await svc().rpc("submit_store_checkout",args(phone,request,context)).throwOnError()).data;
  const configure=async(limit=2,enabled=true)=>{
    const prior=await svc().from("store_protection_settings").select("updated_at").eq("store_id",store).maybeSingle().throwOnError();
    expect((await owner.client.rpc("save_store_protection",{p_store:store,p_enabled:enabled,p_distinct_phone_limit:limit,p_window_minutes:10,
      p_block_seconds:3600,p_expected:prior.data?.updated_at??null}).throwOnError()).data).toBe(true);
  };
  const count=async(table:"orders"|"order_lines"|"store_checkout_receipts"|"tracking_events"|"checkout_sessions"|"order_security_context"|"customers")=>
    (await svc().from(table).select("workspace_id",{head:true,count:"exact"}).eq("workspace_id",owner.workspaceId).throwOnError()).count;
  beforeEach(async()=>{
    owner=await otherWorkspaceAdmin(svc(),url!,anon!);
    slug="shield-"+crypto.randomUUID().slice(0,8);
    store=(await svc().from("stores").insert({workspace_id:owner.workspaceId,slug,name:"Synthetic",status:"live"}).select("id").single().throwOnError()).data!.id;
    product=(await svc().from("products").insert({workspace_id:owner.workspaceId,name:"Item",sale_price:3500,stock:20}).select("id").single().throwOnError()).data!.id;
    await svc().from("store_pages").insert({workspace_id:owner.workspaceId,store_id:store,slug:"item",kind:"product",product_id:product,title:"Item",status:"published"}).throwOnError();
    await svc().from("wilaya_fees").upsert({workspace_id:owner.workspaceId,wilaya_code:16,priced:true,stop_shipping:false,home_fee:500,stopdesk_fee:300}).throwOnError();
  });
  afterEach(async()=>{if(owner) {
    await svc().from("orders").delete().eq("workspace_id",owner.workspaceId).throwOnError();
    await owner.dispose();
  }});
  test("default-off preserves checkout without trusted context and stores no security IP",async()=>{
    const input=args("0551000001");
    delete (input as {p_context?:Json}).p_context;
    expect((await svc().rpc("submit_store_checkout",input).throwOnError()).data).toMatchObject({status:"accepted"});
    expect(await count("order_security_context")).toBe(0);
    expect(await count("checkout_sessions")).toBe(0);
  });
  test("default-off preserves currently active dated quantity offers",async()=>{
    const offer=(await svc().from("product_offers").insert({workspace_id:owner.workspaceId,product_id:product,kind:"quantity",label:"Two",qty:2,total_price:6000,
      active_from:new Date(Date.now()-60000).toISOString(),active_to:new Date(Date.now()+60000).toISOString(),is_active:true}).select("id").single().throwOnError()).data!;
    const input=args("0551000001");
    const snapshot={id:offer.id,label:"Two",qty:2,total:6000};
    input.p_quote={...quote(),merchandise:6000,total:6500,lines:[{label:"Item",variantId:null,unitPrice:3500,quantity:2}],offer:snapshot} as typeof input.p_quote;
    expect((await svc().rpc("submit_store_checkout",input).throwOnError()).data).toMatchObject({status:"accepted"});
  });
  test("N+1 is atomic across concurrent distinct identities with no blocked order side effects",async()=>{
    await configure(2);
    const results=await Promise.all(Array.from({length:8},(_,i)=>submit("055100000"+(i+1))));
    expect(results.filter(row=>(row as {status:string}).status==="accepted")).toHaveLength(2);
    expect(results.filter(row=>(row as {status:string}).status==="blocked")).toHaveLength(6);
    for(const table of ["orders","order_lines","store_checkout_receipts","order_security_context","customers"] as const) expect(await count(table),table).toBe(2);
    expect(await count("checkout_sessions")).toBe(6);
    expect(await count("tracking_events")).toBe(0);
    expect((await svc().from("products").select("stock").eq("id",product).single().throwOnError()).data!.stock).toBe(20);
  });
  test("same phone is not a new identity and accepted replay wins after a new block",async()=>{
    await configure(1);
    const request=crypto.randomUUID();
    const accepted=await submit("0551000001",request);
    expect(accepted).toMatchObject({status:"accepted"});
    expect(await submit("0551000001")).toMatchObject({status:"accepted"});
    expect(await submit("0551000002")).toMatchObject({status:"blocked"});
    expect(await submit("0551000001",request,{})).toEqual(accepted);
    expect(await count("orders")).toBe(2);
  });
  test("blocked replay is durable, proof-bound and does not extend expiry or counts",async()=>{
    await configure(1);
    await submit("0551000001");
    const request=crypto.randomUUID();
    expect(await submit("0551000002",request)).toMatchObject({status:"blocked"});
    const before=(await svc().from("store_ip_blocks").select("expires_at,stopped_attempts").eq("store_id",store).single().throwOnError()).data!;
    expect(await submit("0551000002",request)).toMatchObject({status:"blocked"});
    const changed=args("0551000002",request); changed.p_digest=hash("different");
    expect((await svc().rpc("submit_store_checkout",changed).throwOnError()).data).toMatchObject({status:"conflict"});
    expect((await svc().from("store_ip_blocks").select("expires_at,stopped_attempts").eq("store_id",store).single().throwOnError()).data).toEqual(before);
    expect(await count("checkout_sessions")).toBe(1);
  });
  test("unblock watermark permits the same blocked identity once and preserves receipt replay",async()=>{
    await configure(1); await submit("0551000001");
    const request=crypto.randomUUID(); await submit("0551000002",request);
    const block=(await svc().from("store_ip_blocks").select("id").eq("store_id",store).single().throwOnError()).data!;
    expect((await owner.client.rpc("unblock_store_ip",{p_store:store,p_block:block.id}).throwOnError()).data).toBe(true);
    const accepted=await submit("0551000002",request);
    expect(accepted).toMatchObject({status:"accepted"});
    expect(await submit("0551000002",request)).toEqual(accepted);
    expect(await count("orders")).toBe(2);
    expect((await svc().from("checkout_sessions").select("status,converted_order_id").eq("store_id",store).single().throwOnError()).data).toMatchObject({status:"converted",converted_order_id:expect.any(String)});
  });
  test("enabled policy fails closed on missing, network-range or public-bypass context",async()=>{
    await configure();
    for(const context of [{},{ip:"203.0.113.0/24"},{ip:"invalid"},{ip:"203.0.113.7",bypass:true}]) expect(await submit("0551000001",undefined,context)).toMatchObject({status:"unavailable"});
    expect(await count("orders")).toBe(0);
    expect(await count("checkout_sessions")).toBe(0);
  });
  test("canonical IPv6 block identity and expiry permit the same captured request after release",async()=>{
    await configure();
    await owner.client.rpc("block_store_ip",{p_store:store,p_ip:"2001:db8:0:0:0:0:0:7",p_expires_at:null,p_reason:"Synthetic IPv6"}).throwOnError();
    const request=crypto.randomUUID();
    expect(await submit("0551000001",request,{ip:"2001:db8::7"})).toMatchObject({status:"blocked"});
    await svc().from("store_ip_blocks").update({expires_at:new Date(Date.now()-1000).toISOString()}).eq("store_id",store).throwOnError();
    expect(await submit("0551000001",request,{ip:"2001:db8::7"})).toMatchObject({status:"accepted"});
    expect(await count("orders")).toBe(1);
    expect((await svc().from("store_ip_blocks").select("reset_at,released_at").eq("store_id",store).single().throwOnError()).data).toMatchObject({reset_at:expect.any(String),released_at:expect.any(String)});
  });
  test("capturing already blocked attempts never bypasses the original hard phone admission limit",async()=>{
    await configure();
    const block=(await owner.client.rpc("block_store_ip",{p_store:store,p_ip:"203.0.113.7",p_expires_at:null,p_reason:"Synthetic hard limit"}).throwOnError()).data;
    for(let i=0;i<4;i++) {
      const input={...args("0551000001"),p_attribution:{workspaceId:owner.workspaceId,storeId:store,datasetId:"123",consent:true,purchaseTrigger:"submit",lifecycle:true,
        sourceUrl:"https://example.invalid/s/"+slug+"/item",phoneDigest:"d".repeat(64),countryDigest:"b".repeat(64)}};
      expect((await svc().rpc("submit_store_checkout",input).throwOnError()).data).toMatchObject({status:"blocked"});
    }
    expect(await count("checkout_sessions")).toBe(4);
    await owner.client.rpc("unblock_store_ip",{p_store:store,p_block:block}).throwOnError();
    expect(await submit("0551000001")).toMatchObject({status:"limited"});
    expect(await count("orders")).toBe(0);
    expect(await count("customers")).toBe(0);
    expect(await count("tracking_events")).toBe(0);
  });
  test("both agent roles and inactive admins cannot read private data or invoke configuration RPCs",async()=>{
    await configure();
    const user=(await owner.client.auth.getUser()).data.user!;
    for(const role of ["confirmation_agent","delivery_agent"] as const) {
      await svc().from("profiles").update({role}).eq("user_id",user.id).throwOnError();
      for(const table of ["store_protection_settings","store_ip_blocks","order_security_context","checkout_sessions"]) {
        expect((await owner.client.from(table).select(table==="checkout_sessions"?"id,buyer,ip":"*").throwOnError()).data).toEqual([]);
      }
      expect((await owner.client.rpc("block_store_ip",{p_store:store,p_ip:"203.0.113.7",p_expires_at:null,p_reason:"Forbidden"})).error?.code).toBe("42501");
    }
    await svc().from("profiles").update({role:"admin",is_active:false}).eq("user_id",user.id).throwOnError();
    expect((await owner.client.from("checkout_sessions").select("id,buyer,ip").throwOnError()).data).toEqual([]);
    expect((await owner.client.rpc("unblock_store_ip",{p_store:store,p_block:crypto.randomUUID()})).error?.code).toBe("42501");
  });
  test("admin isolation and denied direct mutations also protect captured buyer/IP data",async()=>{
    await configure();
    await owner.client.rpc("block_store_ip",{p_store:store,p_ip:"203.0.113.7",p_expires_at:null,p_reason:"Synthetic"}).throwOnError();
    await submit("0551000001");
    const foreign=await otherWorkspaceAdmin(svc(),url!,anon!);
    try {
      for(const table of ["store_protection_settings","store_ip_blocks","checkout_sessions","order_security_context"]) {
        expect((await foreign.client.from(table).select(table==="checkout_sessions"?"id,buyer,ip":"*").eq("workspace_id",owner.workspaceId).throwOnError()).data).toEqual([]);
        expect((await foreign.client.from(table).delete().eq("workspace_id",owner.workspaceId)).error).not.toBeNull();
      }
      expect((await foreign.client.rpc("block_store_ip",{p_store:store,p_ip:"203.0.113.8",p_expires_at:null,p_reason:"Forbidden"})).error?.code).toBe("42501");
      const anonymous=createClient(url!,anon!,{auth:{persistSession:false}});
      expect((await anonymous.from("checkout_sessions").select("buyer,ip")).error).not.toBeNull();
      expect((await owner.client.from("checkout_sessions").select("request_digest")).error).not.toBeNull();
    } finally {await foreign.dispose();}
  });
});

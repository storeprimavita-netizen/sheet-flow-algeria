import { createClient } from "@supabase/supabase-js";
import { beforeAll, afterAll, describe, expect, test } from "vitest";
import { request } from "node:http";
import type { Database } from "@/lib/supabase/database.types";
import { deleteWorkspaces } from "@/lib/test-cleanup";

const base = process.env.DOMAIN_E2E_URL;
const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
describe.skipIf(!base || !url || !service || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("custom domain actual HTTP boundary", () => {
  const slug = "domain-http-" + crypto.randomUUID().slice(0, 8);
  const host = slug + ".fixture.net";
  const db = createClient<Database>(url!, service!, { auth: { persistSession: false } });
  let workspace = "", domain = "";
  const send = (path: string, hostname = host, body?: unknown, extra: Record<string,string> = {}) => new Promise<{status:number;body:string;headers:import("node:http").IncomingHttpHeaders}>((resolve,reject) => {
    const target = new URL(path,base!);
    // A built local server can model the approved hosting TLS terminator. This
    // does not provision a certificate or establish external TLS verification.
    const req = request(target, {method: body === undefined ? "GET" : "POST", headers:{host:hostname,...(process.env.DOMAIN_E2E_TLS_PROXY === "1" ? {"x-forwarded-proto":"https"} : {}),...(body === undefined ? {} : {"content-type":"application/json",origin:"https://"+hostname}),...extra}}, res => {
      const parts: Buffer[] = [];
      res.on("data", chunk => parts.push(Buffer.from(chunk)));
      res.on("end",()=>resolve({status:res.statusCode!,body:Buffer.concat(parts).toString(),headers:res.headers}));
    });
    req.on("error",reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
  beforeAll(async () => {
    workspace = (await db.from("workspaces").insert({name:"Synthetic host HTTP"}).select("id").single().throwOnError()).data!.id;
    const store = (await db.from("stores").insert({workspace_id:workspace,slug,name:"Synthetic mapped storefront",status:"live"}).select("id").single().throwOnError()).data!;
    const product=(await db.from("products").insert({workspace_id:workspace,name:"Synthetic checkout item",sale_price:3500,stock:3}).select("id").single().throwOnError()).data!;
    await db.from("store_pages").insert({workspace_id:workspace,store_id:store.id,product_id:product.id,slug:"item",title:"Synthetic item",kind:"product",status:"published"}).throwOnError();
    await db.from("wilaya_fees").upsert({workspace_id:workspace,wilaya_code:16,priced:true,stop_shipping:false,home_fee:500,stopdesk_fee:300}).throwOnError();
    domain = (await db.from("store_domains").insert({workspace_id:workspace,store_id:store.id,hostname:host,verified_at:new Date().toISOString(),verified_expires_at:new Date(Date.now()+86400000).toISOString(),tls_ready_at:new Date().toISOString(),tls_expires_at:new Date(Date.now()+86400000).toISOString(),tls_status:"ready",active:true}).select("id").single().throwOnError()).data!.id;
  });
  afterAll(async () => { if(workspace) { await db.from("orders").delete().eq("workspace_id",workspace).throwOnError(); expect((await deleteWorkspaces(db,[workspace])).error).toBeNull(); } });
  test("maps active host and rejects private, other-store and unverified paths at the actual proxy", async () => {
    if (process.env.DOMAIN_E2E_TLS_PROXY === "1") {
      const redirect = await send("/", host, undefined, {"x-forwarded-proto":"http"});
      expect(redirect.status).toBe(308);
      expect(redirect.headers.location).toBe("https://" + host + "/");
    }
    const home = await send("/");
    expect(home.status).toBe(200);
    expect(home.body).toContain("Synthetic mapped storefront");
    for(const path of ["/app/dashboard","/login","/api/cron/meta-tracking","/api/webhooks/shopify","/s/foreign/item"]) expect((await send(path)).status,path).toBe(404);
    expect((await send("/","unverified.fixture.net")).status).toBe(404);
  });
  test("scopes checkout APIs and strips spoofed metadata from canonical requests", async () => {
    const foreign={store:"foreign",page:"item",requestId:crypto.randomUUID(),pieces:[null],offerId:null,wilaya:16,delivery:"home"};
    expect((await send("/api/store/order/quote",host,foreign)).status).toBe(403);
    // Invalid bodies reach validation only when the exact custom origin is accepted.
    expect((await send("/api/store/order/quote",host,{})).status).toBe(400);
    expect((await send("/api/store/order/quote",host,{}, {origin:"https://app.fixture.net"})).status).toBe(403);
    const canonical = new URL(base!);
    expect((await send("/api/store/order/quote",canonical.host,{}, {origin:canonical.origin,"x-mnw-domain-host":"evil.invalid","x-mnw-domain-store":"foreign"})).status).toBe(400);
  });
  test("checks out once on the mapped host and retains private receipt access there", async () => {
    const input={store:slug,page:"item",requestId:crypto.randomUUID(),pieces:[null],offerId:null,wilaya:16,delivery:"home"};
    const quote=await send("/api/store/order/quote",host,input);
    expect(quote.status).toBe(200);
    const signed=JSON.parse(quote.body);
    expect(signed.total).toBe(4000);
    const session=quote.headers["set-cookie"]![0].split(";")[0];
    // The existing checkout anti-bot rule requires a real two-second review interval.
    await new Promise(resolve=>setTimeout(resolve,2100));
    const buyer={...input,name:"Synthetic",phone:"0551234567",commune:"Centre",token:signed.token,trap:"",fields:{},consent:false};
    const accepted=await send("/api/store/order",host,buyer,{cookie:session});
    expect(accepted.status).toBe(200);
    const result=JSON.parse(accepted.body);
    expect(result.status).toBe("accepted");
    const repeated=await send("/api/store/order",host,buyer,{cookie:session});
    expect(JSON.parse(repeated.body).receipt).toBe(result.receipt);
    expect((await db.from("orders").select("id",{count:"exact",head:true}).eq("workspace_id",workspace).throwOnError()).count).toBe(1);
    const receipt="/s/"+slug+"/thanks/"+result.receipt;
    const denied=await send(receipt);
    expect(denied.status).toBe(404);
    expect(denied.body).not.toContain("Synthetic checkout item");
    const privateReceipt=await send(receipt,host,undefined,{cookie:accepted.headers["set-cookie"]![0].split(";")[0]});
    expect(privateReceipt.status).toBe(200);
    expect(privateReceipt.body).not.toContain("NEXT_HTTP_ERROR_FALLBACK;404");
    expect(privateReceipt.body).toContain("Synthetic checkout item");
  });
  test("deactivation stops the actual host route", async () => {
    await db.from("store_domains").update({active:false}).eq("id",domain).throwOnError();
    expect((await send("/")).status).toBe(404);
  });
});

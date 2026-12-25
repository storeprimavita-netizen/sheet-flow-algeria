import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { deleteWorkspaces } from "@/lib/test-cleanup";
import { handleCheckout } from "./checkout-http";
vi.mock("server-only",()=>({}));
const url=process.env.LOCAL_SUPABASE_URL, key=process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
describe.skipIf(!url || !key || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("purchase matches a committed HTTP checkout",()=>{
  const slug="purchase-"+crypto.randomUUID().slice(0,8);
  let ws="",store="";
  const db=()=>createClient<Database>(url!,key!,{auth:{persistSession:false}});
  beforeAll(async()=>{
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL",url!);vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY",key!);
    vi.stubEnv("STORE_CHECKOUT_SIGNING_KEY",crypto.randomUUID());
    vi.stubEnv("VERCEL","1");vi.stubEnv("VERCEL_ENV","production");vi.stubEnv("APP_URL","https://shop.example");
    ws=(await db().from("workspaces").insert({name:"Synthetic purchase fixture"}).select("id").single().throwOnError()).data!.id;
    store=(await db().from("stores").insert({workspace_id:ws,slug,name:"Synthetic",status:"live"}).select("id").single().throwOnError()).data!.id;
    const product=(await db().from("products").insert({workspace_id:ws,name:"Item",sale_price:3500,stock:5}).select("id").single().throwOnError()).data!.id;
    await db().from("store_pages").insert({workspace_id:ws,store_id:store,slug:"item",title:"Item",product_id:product,status:"published"}).throwOnError();
    await db().from("wilaya_fees").upsert({workspace_id:ws,wilaya_code:16,home_fee:500,stopdesk_fee:300,priced:true}).throwOnError();
    vi.stubEnv("META_TRACKING_DESTINATIONS",JSON.stringify({[store]:{workspaceId:ws,storeId:store,datasetId:"123",graphVersion:"v25.0",accessToken:"synthetic-no-transmission",enabled:true,purchaseTrigger:"submit"}}));
  });
  afterAll(async()=>{
    try {if(ws){await db().from("orders").delete().eq("workspace_id",ws).throwOnError();expect((await deleteWorkspaces(db(),[ws])).error).toBeNull();}}
    finally{vi.unstubAllEnvs();vi.restoreAllMocks();}
  });
  const post=(mode:"quote"|"submit",body:unknown,cookie="",gpc=false)=>handleCheckout(new Request("https://shop.example/api/store/order",{
    method:"POST",headers:{"content-type":"application/json",origin:"https://shop.example","x-vercel-forwarded-for":"127.0.0.1",cookie,...(gpc?{"sec-gpc":"1"}:{})},body:JSON.stringify(body),
  }),mode);
  test("replayed purchase has one immutable ID and exact value; GPC suppresses new attribution",async()=>{
    const order=async(gpc:boolean,phone:string)=>{
      const input={store:slug,page:"item",requestId:crypto.randomUUID(),pieces:[null],offerId:null,wilaya:16,delivery:"home"};
      const q=await post("quote",input);expect(q.status).toBe(200);
      const quote=await q.json(),cookie=q.headers.get("set-cookie")!.split(";")[0];
      const payload={...input,token:quote.token,name:"Fixture",phone,commune:"Centre",fields:{},trap:"",consent:true};
      const now=Date.now();const time=vi.spyOn(Date,"now").mockReturnValue(now+3000);
      try{
        const first=await post("submit",payload,cookie,gpc);expect(first.status).toBe(200);
        const saved=await first.json();
        const replay=await post("submit",payload,cookie,gpc);expect(await replay.json()).toEqual(saved);
        return saved;
      }finally{time.mockRestore();}
    };
    const accepted=await order(false,"0551234567");
    expect(accepted.tracking).toMatchObject({datasetId:"123",eventName:"Purchase",valueDzd:4000,consent:true});
    const events=await db().from("tracking_events").select("event_id,payload").eq("workspace_id",ws).eq("event_name","Purchase").throwOnError();
    expect(events.data).toHaveLength(1);
    expect(events.data![0].event_id).toBe(accepted.tracking.eventId);
    expect(events.data![0].payload).toMatchObject({custom_data:{value:4000,currency:"DZD"}});
    expect(JSON.stringify(events.data)).not.toContain("0551234567");
    expect((await order(true,"0661234567")).tracking).toBeUndefined();
    expect((await db().from("tracking_events").select("id").eq("workspace_id",ws).throwOnError()).data).toHaveLength(1);
  });
});

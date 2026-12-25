import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { deleteWorkspaces } from "@/lib/test-cleanup";
vi.mock("server-only",()=>({}));
import { loadStoreDirectory, loadStorePolicy } from "./directory";
const url=process.env.LOCAL_SUPABASE_URL,key=process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
describe.skipIf(!url||!key||!/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("published store directory isolation",()=>{
  const slug="directory-"+crypto.randomUUID().slice(0,8);
  const db=()=>createClient<Database>(url!,key!,{auth:{persistSession:false}});
  let ws="",store="";
  beforeAll(async()=>{
    ws=(await db().from("workspaces").insert({name:"Synthetic directory"}).select("id").single().throwOnError()).data!.id;
    store=(await db().from("stores").insert({workspace_id:ws,slug,name:"Directory fixture",status:"live"}).select("id").single().throwOnError()).data!.id;
    for(const [name,status,active] of [["Visible","published",true],["Hidden","draft",true],["Retired","published",false]] as const){
      const product=(await db().from("products").insert({workspace_id:ws,name,sale_price:2500,stock:1,is_active:active,notes:"PRIVATE INTERNAL"}).select("id").single().throwOnError()).data!.id;
      await db().from("store_pages").insert({workspace_id:ws,store_id:store,slug:name.toLowerCase(),title:name,product_id:product,status}).throwOnError();
    }
    await db().from("store_pages").insert({workspace_id:ws,store_id:store,slug:"policy",title:"Approved fixture policy",kind:"content",status:"published",blocks:[{type:"text",text:"Synthetic policy only"}]}).throwOnError();
  });
  afterAll(async()=>{if(ws)expect((await deleteWorkspaces(db(),[ws])).error).toBeNull();});
  test("lists published active products and exposes no internal fields",async()=>{
    const result=await loadStoreDirectory(db(),slug,1);
    expect(result?.cards.map(card=>card.slug)).toEqual(["visible"]);
    expect(JSON.stringify(result)).not.toContain("PRIVATE INTERNAL");
    expect(result?.policies).toEqual([{slug:"policy",title:"Approved fixture policy"}]);
    expect((await loadStoreDirectory(db(),slug,1,"Visible"))?.cards).toHaveLength(1);
    expect((await loadStoreDirectory(db(),slug,1,"missing"))?.cards).toEqual([]);
    expect(await loadStoreDirectory(db(),slug,2)).toBeNull();
  });
  test("policy and store visibility cannot be bypassed by a guessed slug",async()=>{
    expect(await loadStorePolicy(db(),slug,"missing")).toBeNull();
    expect((await loadStorePolicy(db(),slug,"policy"))?.title).toBe("Approved fixture policy");
    await db().from("stores").update({status:"draft"}).eq("id",store).throwOnError();
    expect(await loadStoreDirectory(db(),slug,1)).toBeNull();
    expect(await loadStorePolicy(db(),slug,"policy")).toBeNull();
  });
});

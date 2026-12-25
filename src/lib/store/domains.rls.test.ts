import {createClient,type SupabaseClient} from "@supabase/supabase-js";
import {afterAll,beforeAll,describe,expect,it} from "vitest";
import type {Database} from "@/lib/supabase/database.types";
import {otherWorkspaceAdmin} from "@/lib/integrations/carrier-test-fixtures";
import {domainHostname,proveDomain,resolveDomain,txtValue} from "./domains";
import {loadStoreDirectory,loadStorePolicy} from "./directory";

const url=process.env.LOCAL_SUPABASE_URL,service=process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY,anon=process.env.LOCAL_SUPABASE_ANON_KEY;
describe.skipIf(!url||!service||!anon||!/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("store directory and custom domains",()=>{
 let db:SupabaseClient<Database>,owner:Awaited<ReturnType<typeof otherWorkspaceAdmin>>,other:typeof owner;
 let store="",foreign="",product="";
 const slug="directory-"+crypto.randomUUID().slice(0,8);
 const hostname=slug+".mnw-fixture.net";
 beforeAll(async()=>{
  db=createClient<Database>(url!,service!,{auth:{persistSession:false}});
  owner=await otherWorkspaceAdmin(db,url!,anon!);other=await otherWorkspaceAdmin(db,url!,anon!);
  store=(await db.from("stores").insert({workspace_id:owner.workspaceId,slug,name:"Fixture A",status:"live"}).select("id").single().throwOnError()).data!.id;
  foreign=(await db.from("stores").insert({workspace_id:other.workspaceId,slug:slug+"-draft",name:"Fixture B",status:"draft"}).select("id").single().throwOnError()).data!.id;
  product=(await db.from("products").insert({workspace_id:owner.workspaceId,name:"Linen",stock:3,sale_price:2400}).select("id").single().throwOnError()).data!.id;
  await db.from("store_pages").insert({workspace_id:owner.workspaceId,store_id:store,product_id:product,slug:"dress",title:"Linen dress",status:"published"}).throwOnError();
  await db.from("store_pages").insert([
   {workspace_id:owner.workspaceId,store_id:store,kind:"content",slug:"returns",title:"Returns",status:"published",blocks:[{type:"text",text:"Synthetic published text"}]},
   {workspace_id:owner.workspaceId,store_id:store,kind:"content",slug:"privacy",title:"Privacy",status:"draft",blocks:[{type:"text",text:"Synthetic draft text"}]},
   {workspace_id:other.workspaceId,store_id:foreign,kind:"content",slug:"foreign",title:"Foreign",status:"published",blocks:[{type:"text",text:"Foreign content"}]},
  ]).throwOnError();
 });
 afterAll(async()=>{if(other)await other.dispose();if(owner)await owner.dispose();});
 it("shows only published store content, supports search, hides draft and foreign policy bodies",async()=>{
  const directory=await loadStoreDirectory(db,slug,1,"Linen");
  expect(directory?.cards).toEqual([{slug:"dress",title:"Linen",image:null,price:2400}]);
  expect(directory?.policies).toEqual([{slug:"returns",title:"Returns"}]);
  expect((await loadStoreDirectory(db,slug,1,"none"))?.cards).toEqual([]);
  expect(await loadStoreDirectory(db,slug,2)).toBeNull();
  expect(await loadStoreDirectory(db,slug+"-draft",1)).toBeNull();
  expect((await loadStorePolicy(db,slug,"returns"))?.blocks).toEqual([{type:"text",text:"Synthetic published text"}]);
  expect(await loadStorePolicy(db,slug,"privacy")).toBeNull();
  expect(await loadStorePolicy(db,slug,"foreign")).toBeNull();
  expect(await loadStorePolicy(db,slug+"-draft","foreign")).toBeNull();
  expect(JSON.stringify(directory)).not.toMatch(/workspace_id|product_id|stock|cost/);
 });
 it("allows scoped requests but denies client verification, activation and cross-workspace mutation",async()=>{
  const base={workspace_id:owner.workspaceId,store_id:store,hostname};
  expect((await other.client.from("store_domains").insert(base)).error).toBeTruthy();
  expect((await owner.client.from("store_domains").insert({...base,verified_at:new Date().toISOString()})).error).toBeTruthy();
  const r=(await owner.client.from("store_domains").insert(base).select("id,challenge").single().throwOnError()).data!;
  const ctx={...r,storeId:store,workspaceId:owner.workspaceId,hostname};
  expect((await other.client.from("store_domains").select("id").eq("id",r.id)).data).toEqual([]);
  expect((await owner.client.from("store_domains").update({tls_ready_at:new Date().toISOString()}).eq("id",r.id)).error).toBeTruthy();
  expect(await proveDomain(db,ctx,async()=>[["wrong"]])).toBe("noProof");
  expect(await proveDomain(db,ctx,async()=>{throw Error("DNS unavailable");})).toBe("noProof");
  expect(await resolveDomain(db,hostname)).toBeNull();
  expect(await proveDomain(db,ctx,async(name)=>{expect(name).toBe("_mnw-store."+hostname);return [["mnw-store-verification=",r.challenge]];})).toBe("verified");
  expect(await resolveDomain(db,hostname)).toBeNull();
  const second=(await other.client.from("store_domains").insert({workspace_id:other.workspaceId,store_id:foreign,hostname}).select("id,challenge").single().throwOnError()).data!;
  expect(await proveDomain(db,{...second,storeId:foreign,workspaceId:other.workspaceId,hostname},async()=>[[txtValue(second.challenge)]])).toBe("conflict");
  await db.from("store_domains").update({tls_ready_at:new Date().toISOString()}).eq("id",r.id).eq("store_id",store).throwOnError();
  expect(await resolveDomain(db,hostname)).toBe(slug);
  expect((await other.client.rpc("deactivate_store_domain",{p_id:r.id,p_store:store})).data).toBe(false);
  expect((await owner.client.rpc("deactivate_store_domain",{p_id:r.id,p_store:store})).data).toBe(true);
  expect(await resolveDomain(db,hostname)).toBeNull();
  expect(await proveDomain(db,ctx,async()=>[[txtValue(r.challenge)]])).toBe("changed");
  await owner.client.from("store_domains").delete().eq("id",r.id).eq("store_id",store).throwOnError();
  expect((await db.from("store_domains").select("id").eq("id",r.id)).data).toEqual([]);
 });
});
it("rejects IPs, schemes, wildcards, private destinations and shared deployment hosts",()=>{
 for(const input of ["127.0.0.1","https://shop.test","*.example.org","foo.local","shop.vercel.app"])expect(domainHostname(input)).toBeNull();
 expect(domainHostname(" Shop.Example.NET. ")).toBe("shop.example.net");
});

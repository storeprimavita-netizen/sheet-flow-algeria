import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { afterAll,beforeAll,describe,expect,it } from "vitest";
import { deleteWorkspaces } from "@/lib/test-cleanup";
import { DB_CONTAINER } from "@/lib/test-db";
const URL = process.env.LOCAL_SUPABASE_URL;
const ANON_KEY =
  process.env.LOCAL_SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE_KEY =
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const client=(key:string)=>createClient(URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});
describe.skipIf(!URL)("notification tenant, recipient and lease boundaries (live DB)",()=>{
 let svc:ReturnType<typeof client>,agent:ReturnType<typeof client>,admin:ReturnType<typeof client>,ws="",other="",uid="",aid="";
 const users:string[]=[];
 beforeAll(async()=>{
  svc=client(SERVICE_KEY);
  ws=(await svc.from("workspaces").insert({name:"notif-"+crypto.randomUUID()}).select("id").single()).data!.id;
  other=(await svc.from("workspaces").insert({name:"notif-"+crypto.randomUUID()}).select("id").single()).data!.id;
  for(const role of ["admin","confirmation_agent"]){
   const email="notif-"+crypto.randomUUID()+"@test.mnw",password="SeedDev!2026";
   const created=await svc.auth.admin.createUser({email,password,email_confirm:true});if(created.error)throw created.error;
   const id=created.data.user.id;users.push(id);
   expect((await svc.from("profiles").update({workspace_id:ws,role,is_active:true}).eq("user_id",id)).error).toBeNull();
   const c=client(ANON_KEY);expect((await c.auth.signInWithPassword({email,password})).error).toBeNull();
   if(role==="admin"){admin=c;aid=id;}else{agent=c;uid=id;}
  }
 },60000);
 afterAll(async()=>{if(ws)await deleteWorkspaces(svc,[ws,other]);for(const id of users)await svc.auth.admin.deleteUser(id);});
 it("isolates recipient reads and mark-read identifiers",async()=>{
  const inserted=await svc.from("notifications").insert([{workspace_id:ws,user_id:uid,event_key:"own",admin_only:false,in_app:true,locale:"en",data:{kind:"taskDue",taskId:crypto.randomUUID()}},{workspace_id:ws,user_id:aid,event_key:"admin",in_app:true,locale:"en",data:{kind:"lowBalance",count:1},admin_only:true}]).select("id,user_id");expect(inserted.error).toBeNull();
  const foreign=inserted.data!.find(row=>row.user_id===aid)!.id;
  expect((await agent.from("notifications").select("id")).data).toHaveLength(1);
  expect((await agent.rpc("read_notifications",{p_id:foreign})).error).toBeNull();
  expect((await svc.from("notifications").select("read_at").eq("id",foreign).single()).data!.read_at).toBeNull();
  expect((await agent.from("notifications").insert({workspace_id:ws,user_id:uid,event_key:"forged",data:{}})).error).not.toBeNull();
 });
 it("cannot read or modify another recipient preferences or workspace config",async()=>{
  expect((await agent.from("notification_prefs").insert({workspace_id:ws,user_id:aid,kind:"taskDue"})).error).not.toBeNull();
  expect((await agent.from("integration_configs").insert({workspace_id:ws,provider:"ntfy",config:{}})).error).not.toBeNull();
  expect((await admin.from("integration_configs").insert({workspace_id:ws,provider:"ntfy",config:{}})).error).not.toBeNull();
 });
 it("keeps history admin-only and records one winner with fenced acknowledgements",async()=>{
  const saved=await svc.from("notification_deliveries").insert({workspace_id:ws,event_key:"lease",channel:"ntfy",locale:"en",data:{kind:"test"}}).select("id").single();expect(saved.error).toBeNull();
  const claims=await Promise.all([1,2].map(()=>svc.rpc("claim_notification_deliveries",{p_workspace:ws,p_limit:12})));
  claims.forEach(x=>expect(x.error).toBeNull());
  const rows=claims.flatMap(x=>x.data??[]).filter(x=>x.id===saved.data!.id);expect(rows).toHaveLength(1);
  const row=rows[0];expect((await svc.rpc("finish_notification_delivery",{p_id:row.id,p_lease:crypto.randomUUID(),p_outcome:"sent"})).data).toBe(false);
  expect((await svc.rpc("finish_notification_delivery",{p_id:row.id,p_lease:row.lease,p_outcome:"retry",p_error:"transport"})).data).toBe(true);
  const history=await admin.from("notification_delivery_attempts").select("outcome,error_class").eq("delivery_id",row.id);expect(history.error).toBeNull();expect(history.data).toEqual([{outcome:"retry",error_class:"transport"}]);
  expect((await agent.from("notification_delivery_attempts").select("id")).data).toEqual([]);
 });
 it("consumes linking codes once, scopes them to workspace, and unlinks safely",async()=>{
  const digest="a".repeat(64);
  expect((await agent.rpc("issue_telegram_link",{p_digest:digest})).error).toBeNull();
  expect((await svc.rpc("consume_telegram_link",{p_workspace:other,p_digest:digest,p_chat:"10001"})).data).toBe(false);
  expect((await agent.rpc("consume_telegram_link",{p_workspace:ws,p_digest:digest,p_chat:"10001"})).error).not.toBeNull();
  const outcomes=await Promise.all([1,2].map(()=>svc.rpc("consume_telegram_link",{p_workspace:ws,p_digest:digest,p_chat:"10001"})));
  expect(outcomes.map(x=>x.data).filter(Boolean)).toHaveLength(1);
  expect((await agent.from("notification_channels").select("chat_id")).error).not.toBeNull();
  expect((await agent.rpc("unlink_telegram")).error).toBeNull();
  expect((await svc.from("notification_channels").select("user_id").eq("workspace_id",ws).eq("user_id",uid)).data).toEqual([]);
 });
 it("retains unknown history on restart and rejects the old lease",async()=>{
  const saved=await svc.from("notification_deliveries").insert({workspace_id:ws,event_key:"restart",channel:"ntfy",locale:"en",data:{kind:"test"}}).select("id").single();expect(saved.error).toBeNull();
  const first=(await svc.rpc("claim_notification_deliveries",{p_workspace:ws,p_limit:12})).data!.find((r:{id:string})=>r.id===saved.data!.id)!;
  expect((await svc.from("notification_deliveries").update({lease_until:"2000-01-01T00:00:00Z"}).eq("id",first.id)).error).toBeNull();
  const next=(await svc.rpc("claim_notification_deliveries",{p_workspace:ws,p_limit:12})).data!.find((r:{id:string})=>r.id===first.id)!;
  expect(next.lease).not.toBe(first.lease);
  expect((await svc.rpc("finish_notification_delivery",{p_id:first.id,p_lease:first.lease,p_outcome:"sent"})).data).toBe(false);
  expect((await svc.rpc("finish_notification_delivery",{p_id:next.id,p_lease:next.lease,p_outcome:"sent"})).data).toBe(true);
  const history=await admin.from("notification_delivery_attempts").select("attempt,outcome").eq("delivery_id",first.id).order("attempt");
  expect(history.data).toEqual([{attempt:1,outcome:"unknown"},{attempt:2,outcome:"sent"}]);
 });

 it("allows only one concurrent help response for an active linked chat and scopes the cooldown",async()=>{
  expect((await svc.from("notification_channels").insert({workspace_id:ws,user_id:uid,chat_id:"10002"})).error).toBeNull();
  const attempts=await Promise.all([1,2].map(()=>svc.rpc("claim_telegram_help",{p_workspace:ws,p_chat:"10002"})));
  expect(attempts.map(result=>result.error)).toEqual([null,null]);
  expect(attempts.map(result=>result.data).sort()).toEqual([false,true]);
  expect((await svc.rpc("claim_telegram_help",{p_workspace:other,p_chat:"10002"})).data).toBe(false);
  expect((await svc.rpc("claim_telegram_help",{p_workspace:ws,p_chat:"99999"})).data).toBe(false);
  expect((await agent.rpc("claim_telegram_help",{p_workspace:ws,p_chat:"10002"})).error).not.toBeNull();
  expect((await svc.from("notification_channels").update({last_help_at:new Date(Date.now()-61000).toISOString()}).eq("workspace_id",ws).eq("user_id",uid)).error).toBeNull();
  expect((await svc.rpc("claim_telegram_help",{p_workspace:ws,p_chat:"10002"})).data).toBe(true);
  expect((await svc.from("notification_channels").update({last_help_at:null}).eq("workspace_id",ws).eq("user_id",uid)).error).toBeNull();
  expect((await svc.from("profiles").update({is_active:false}).eq("user_id",uid)).error).toBeNull();
  try {expect((await svc.rpc("claim_telegram_help",{p_workspace:ws,p_chat:"10002"})).data).toBe(false);}
  finally {expect((await svc.from("profiles").update({is_active:true}).eq("user_id",uid)).error).toBeNull();}
 });
 it("rejects expired link codes and cannot consume a disabled member code after reactivation",async()=>{
  const expired="b".repeat(64);
  expect((await agent.rpc("issue_telegram_link",{p_digest:expired})).error).toBeNull();
  // Only this synthetic workspace/code is aged; production and other fixtures are untouched.
  expect(ws).toMatch(/^[a-f0-9-]{36}$/);
  execFileSync("docker",["exec",DB_CONTAINER,"psql","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-c",
   `update private.telegram_link_codes set expires_at=now()-interval '1 second' where workspace_id='${ws}'::uuid and digest='${expired}'`],{stdio:"pipe"});
  expect((await svc.rpc("consume_telegram_link",{p_workspace:ws,p_digest:expired,p_chat:"10003"})).data).toBe(false);
  const inactive="c".repeat(64);
  expect((await agent.rpc("issue_telegram_link",{p_digest:inactive})).error).toBeNull();
  expect((await svc.from("profiles").update({is_active:false}).eq("user_id",uid)).error).toBeNull();
  try {expect((await svc.rpc("consume_telegram_link",{p_workspace:ws,p_digest:inactive,p_chat:"10003"})).data).toBe(false);}
  finally {expect((await svc.from("profiles").update({is_active:true}).eq("user_id",uid)).error).toBeNull();}
  expect((await svc.rpc("consume_telegram_link",{p_workspace:ws,p_digest:inactive,p_chat:"10003"})).data).toBe(false);
  expect((await svc.from("notification_channels").select("chat_id").eq("workspace_id",ws).eq("user_id",uid)).data).toEqual([{chat_id:"10002"}]);
 });

});

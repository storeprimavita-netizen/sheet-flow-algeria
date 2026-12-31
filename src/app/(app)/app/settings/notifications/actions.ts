"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveChannelConfig, telegramConfig, ntfyConfig } from "@/lib/integrations/team-notifications";
import { deliverNotification, newNtfyTopic } from "@/lib/integrations/notification-delivery";

const provider=z.enum(["telegram","ntfy"]);
const stamp=z.string().datetime({offset:true}).nullable();

export async function notificationChannelSettings() {
  const who=await requireAdminProfile(),db=await createAdminClient();
  const metadata=await db.from("integration_configs").select("provider,is_active,updated_at")
    .eq("workspace_id",who.workspaceId).in("provider",["telegram","ntfy"]).throwOnError();
  let username="",server="https://ntfy.sh";
  try {username=(await telegramConfig(db,who.workspaceId,true))?.username??"";} catch { /* Existing unavailable key remains visible as configured. */ }
  try {server=(await ntfyConfig(db,who.workspaceId,true))?.server??server;} catch {}
  return {rows:metadata.data,username,server,workspaceId:who.workspaceId};
}

export async function saveNotificationChannel(input:unknown) {
  const value=z.object({
    provider,enabled:z.boolean(),expected:stamp,username:z.string().trim().max(40).default(""),
    botToken:z.string().trim().max(300).default(""),webhookSecret:z.string().trim().max(150).default(""),
    server:z.string().trim().max(2048).default("https://ntfy.sh"),token:z.string().trim().max(4096).default(""),
  }).strict().parse(input);
  const who=await requireAdminProfile(),db=await createAdminClient();
  try {
    if(!value.enabled) {
      if(!value.expected) return {ok:true as const,updatedAt:null};
      const saved=await db.from("integration_configs").update({is_active:false}).eq("workspace_id",who.workspaceId)
        .eq("provider",value.provider).eq("updated_at",value.expected).select("updated_at").single().throwOnError();
      return {ok:true as const,updatedAt:saved.data!.updated_at};
    }
    let config:unknown;
    if(value.provider==="telegram") {
      const previous=await telegramConfig(db,who.workspaceId,true);
      config={username:value.username||previous?.username,botToken:value.botToken||previous?.botToken,webhookSecret:value.webhookSecret||previous?.webhookSecret};
    } else {
      const previous=await ntfyConfig(db,who.workspaceId,true);
      config={server:value.server,topic:previous?.topic??newNtfyTopic(),...(value.token?{token:value.token}:previous?.token?{token:previous.token}:{})};
    }
    const result=await saveChannelConfig(db,who.workspaceId,value.provider,config,value.expected);
    return {ok:true as const,updatedAt:result.updated_at};
  } catch {return {ok:false as const};}
}

export async function rotateNotificationTopic(input:unknown) {
  const expected=z.string().datetime({offset:true}).parse(input);
  const who=await requireAdminProfile(),db=await createAdminClient();
  try {
    const existing=await ntfyConfig(db,who.workspaceId,true);
    if(!existing) return {ok:false as const};
    const result=await saveChannelConfig(db,who.workspaceId,"ntfy",{...existing,topic:newNtfyTopic()},expected);
    return {ok:true as const,updatedAt:result.updated_at};
  } catch {return {ok:false as const};}
}

export async function notificationSubscription() {
  const who=await requireAdminProfile(),db=await createAdminClient();
  try {
    const existing=await ntfyConfig(db,who.workspaceId);
    return existing?{ok:true as const,url:new URL("/"+existing.topic,existing.server).href}:{ok:false as const};
  } catch {return {ok:false as const};}
}

export async function sendNotificationTest() {
  const who=await requireAdminProfile();
  if(process.env.NODE_ENV!=="production"||process.env.VERCEL_ENV!=="production") return {ok:false as const,disabled:true};
  const db=await createAdminClient();
  try {
    const config=await ntfyConfig(db,who.workspaceId);
    if(!config) return {ok:false as const};
    const lease=randomUUID(),event={kind:"test" as const};
    const saved=await db.from("notification_deliveries").insert({
      workspace_id:who.workspaceId,event_key:"test:"+randomUUID(),channel:"ntfy",data:event,locale:"ar",
      status:"sending",attempts:1,lease,lease_until:new Date(Date.now()+45000).toISOString(),
    }).select("id").single().throwOnError();
    const result=await deliverNotification({channel:"ntfy",...config},event,"ar");
    const outcome=result.status==="sent"?"sent":result.status==="retry"?"retry":"failed";
    const ack=await db.rpc("finish_notification_delivery",{p_id:saved.data!.id,p_lease:lease,p_outcome:outcome,
      ...(outcome!=="sent"?{p_error:result.httpStatus?"provider":"transport"}:{}),p_delay:result.retryAfter??0});
    return {ok:outcome==="sent"&&!ack.error&&!!ack.data};
  } catch {return {ok:false as const};}
}


export async function notificationDeliveryHistory(){
 const who=await requireAdminProfile(),db=await createAdminClient();
 return (await db.from("notification_delivery_attempts").select("id,attempt,outcome,error_class,started_at,finished_at")
  .eq("workspace_id",who.workspaceId).order("started_at",{ascending:false}).limit(50).throwOnError()).data;
}

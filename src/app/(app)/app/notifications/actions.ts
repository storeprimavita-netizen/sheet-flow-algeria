"use server";

import { z } from "zod";
import { getProfile, getUser } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminEvent, personalEvent, notificationMessage, notificationTypes } from "@/lib/notification-message";
import { linkCodeDigest, newTelegramLinkCode } from "@/lib/integrations/notification-delivery";
import { telegramConfig } from "@/lib/integrations/team-notifications";

async function identity() {
  const [profile,user] = await Promise.all([getProfile(),getUser()]);
  if (!profile || !user) throw new Error("Forbidden");
  return {...profile,userId:user.id};
}

export async function getNotificationInbox(pageInput:unknown = 1) {
  const page=z.number().int().min(1).max(1000).parse(pageInput);
  const who=await identity(),db=await createClient();
  const [rows,count]=await Promise.all([
    db.from("notifications").select("id,data,locale,read_at,created_at")
      .eq("workspace_id",who.workspaceId).eq("user_id",who.userId).eq("in_app",true)
      .order("read_at",{ascending:true,nullsFirst:true}).order("created_at",{ascending:false}).order("id")
      .range((page-1)*50,page*50),
    db.from("notifications").select("id",{head:true,count:"exact"})
      .eq("workspace_id",who.workspaceId).eq("user_id",who.userId).eq("in_app",true).is("read_at",null),
  ]);
  if(rows.error || count.error) throw new Error("Notifications unavailable");
  const items=rows.data.slice(0,50).flatMap(row=>{
    const event=(who.role==="admin"?z.union([personalEvent,adminEvent]):personalEvent).safeParse(row.data);
    if(!event.success) return [];
    return [{id:row.id,readAt:row.read_at,createdAt:row.created_at,
      ...notificationMessage(event.data,row.locale==="en"?"en":"ar",who.role)}];
  });
  return {items,unread:count.count??0,hasMore:rows.data.length>50};
}

export async function refreshNotificationCount() {
  const who=await identity(),db=await createClient();
  const refreshed=await db.rpc("refresh_my_notifications");
  if(refreshed.error) throw new Error("Notifications unavailable");
  const count=await db.from("notifications").select("id",{head:true,count:"exact"})
    .eq("workspace_id",who.workspaceId).eq("user_id",who.userId).eq("in_app",true).is("read_at",null);
  if(count.error) throw new Error("Notifications unavailable");
  return count.count??0;
}

export async function markNotificationRead(input:unknown) {
  const id=z.uuid().nullable().parse(input);
  await identity();
  const db=await createClient();
  const result=await db.rpc("read_notifications",{...(id?{p_id:id}:{})});
  return {ok:!result.error};
}

export async function saveNotificationPreference(input:unknown) {
  const value=z.object({kind:z.string().min(1).max(40),inApp:z.boolean(),telegram:z.boolean(),locale:z.enum(["en","ar"])}).strict().parse(input);
  const who=await identity(),db=await createClient();
  const known=new Set<string>(notificationTypes);
  if(!known.has(value.kind)) return {ok:false};
  const result=await db.from("notification_prefs").upsert({
    workspace_id:who.workspaceId,user_id:who.userId,kind:value.kind,in_app:value.inApp,telegram:value.telegram,locale:value.locale,
  });
  return {ok:!result.error};
}

export async function connectTelegram() {
  const who=await identity();
  try {
    const config=await telegramConfig(await createAdminClient(),who.workspaceId);
    if(!config) return {ok:false as const};
    const code=newTelegramLinkCode();
    const db=await createClient();
    const issued=await db.rpc("issue_telegram_link",{p_digest:linkCodeDigest(code)});
    if(issued.error) return {ok:false as const};
    return {ok:true as const,url:"https://t.me/"+config.username+"?start="+code};
  } catch { return {ok:false as const}; }
}

export async function disconnectTelegram() {
  await identity();
  const db=await createClient();
  const result=await db.rpc("unlink_telegram");
  return {ok:!result.error};
}

export async function getNotificationPreferences() {
  const who=await identity(),db=await createClient();
  const rows=await db.from("notification_prefs").select("kind,in_app,telegram,locale")
    .eq("workspace_id",who.workspaceId).eq("user_id",who.userId);
  if(rows.error) throw new Error("Preferences unavailable");
  const backend=await createAdminClient();
  const linked=await backend.from("notification_channels").select("user_id").eq("workspace_id",who.workspaceId).eq("user_id",who.userId).maybeSingle();
  if(linked.error) throw new Error("Preferences unavailable");
  return {rows:rows.data,linked:!!linked.data,isAdmin:who.role==="admin"};
}

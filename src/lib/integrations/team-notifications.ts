import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminEvent, personalEvent } from "@/lib/notification-message";
import { openCourierCredentials, sealCourierCredentials } from "./courier-credentials";
import { approvedNtfyServer, deliverNotification, newNtfyTopic, type NotificationDestination } from "./notification-delivery";

type Db=Awaited<ReturnType<typeof createAdminClient>>;
type Provider="telegram"|"ntfy";
const version=z.string().regex(/^[A-Z0-9_]{1,30}$/);
const telegram=z.object({botToken:z.string().regex(/^\d{5,16}:[\w-]{20,200}$/),webhookSecret:z.string().regex(/^[\w-]{24,128}$/),username:z.string().regex(/^[A-Za-z][A-Za-z0-9_]{3,30}bot$/i)});
const ntfy=z.object({server:z.string().refine(approvedNtfyServer),topic:z.string().regex(/^[\w-]{32,128}$/),token:z.string().max(4096).regex(/^[^\r\n]+$/).optional()});
export async function saveChannelConfig(db:Db,workspace:string,provider:Provider,input:unknown) {
  const values=provider==="telegram"?telegram.parse(input):ntfy.parse(input);
  const keyVersion=version.parse(process.env.COURIER_ENCRYPTION_ACTIVE_VERSION);
  const secret=sealCourierCredentials(values,`team-notification:${workspace}:${provider}`,keyVersion);
  await db.from("integration_configs").upsert({workspace_id:workspace,provider,is_active:true,config:{keyVersion},secret}).throwOnError();
}
async function channelSecret(db:Db,workspace:string,provider:Provider) {
  const {data}=await db.from("integration_configs").select("config,secret").eq("workspace_id",workspace)
    .eq("provider",provider).eq("is_active",true).maybeSingle().throwOnError();
  if(!data?.secret) return null;
  const cfg=z.object({keyVersion:version}).parse(data.config);
  return openCourierCredentials(data.secret,`team-notification:${workspace}:${provider}`,cfg.keyVersion);
}
export async function telegramConfig(db:Db,workspace:string) {
  const cfg=await channelSecret(db,workspace,"telegram");
  return cfg ? telegram.parse(cfg):null;
}
export async function ntfyConfig(db:Db,workspace:string) {
  const cfg=await channelSecret(db,workspace,"ntfy");
  return cfg ? ntfy.parse(cfg):null;
}
export async function rotateNtfy(db:Db,workspace:string) {
  const saved=await ntfyConfig(db,workspace);
  if(!saved) throw new Error("Channel unavailable");
  await saveChannelConfig(db,workspace,"ntfy",{...saved,topic:newNtfyTopic()});
}
export async function drainTeamNotifications(db:Db,workspace?:string) {
  const result={leased:0,sent:0,retry:0,failed:0,cancelled:0,unrecorded:0};
  if(process.env.NODE_ENV!=="production"||process.env.VERCEL_ENV!=="production") return result;
  const {data:rows}=await db.rpc("claim_notification_deliveries",{p_limit:12,...(workspace?{p_workspace:workspace}:{})}).throwOnError();
  await Promise.all((rows??[]).map(async row=>{
    result.leased++;
    let outcome:"sent"|"retry"|"failed"|"cancelled"="failed";
    let error:"config"|"transport"|"provider"|undefined="config", delay=0;
    try {
      let target:NotificationDestination|undefined;
      if(row.channel==="ntfy") {
        const cfg=await ntfyConfig(db,row.workspace_id);
        if(cfg) target={channel:"ntfy",...cfg};
      } else if(row.notification_id) {
        const {data:n}=await db.from("notifications").select("user_id,admin_only").eq("id",row.notification_id).eq("workspace_id",row.workspace_id).maybeSingle().throwOnError();
        if(n) {
          const {data:member}=await db.from("profiles").select("role").eq("workspace_id",row.workspace_id).eq("user_id",n.user_id).eq("is_active",true).maybeSingle().throwOnError();
          const {data:link}=await db.from("notification_channels").select("chat_id").eq("workspace_id",row.workspace_id).eq("user_id",n.user_id).maybeSingle().throwOnError();
          const cfg=await telegramConfig(db,row.workspace_id);
          if(member && (!n.admin_only||member.role==="admin") && link && cfg) target={channel:"telegram",botToken:cfg.botToken,chatId:link.chat_id};
        }
      }
      if(!target) {outcome="cancelled";error=undefined;}
      else {
        const event=z.union([personalEvent,adminEvent]).parse(row.data);
        const ack=await deliverNotification(target,event,row.locale==="en"?"en":"ar");
        if(ack.status==="sent") {outcome="sent";error=undefined;}
        else if(ack.status==="retry"){outcome=row.attempts>=5?"failed":"retry";error=ack.httpStatus?"provider":"transport";delay=ack.retryAfter??0;}
        else {outcome="failed";error="config";}
      }
    } catch {outcome=row.attempts>=5?"failed":"retry";error="config";}
    const {data, error:recordError}=await db.rpc("finish_notification_delivery",{p_id:row.id,p_lease:row.lease!,p_outcome:outcome,p_delay:Math.min(delay,2147483647),...(error?{p_error:error}:{})});
    if(recordError||!data) result.unrecorded++;
    else result[outcome]++;
  }));
  return result;
}

import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Role } from "@/lib/roles";
import { adminEvent, notificationMessage, personalEvent, type NotificationEvent } from "@/lib/notification-message";

export const newNtfyTopic=()=>randomBytes(32).toString("base64url");
export const newTelegramLinkCode=()=>randomBytes(32).toString("base64url");
export const linkCodeDigest=(code:string)=>createHash("sha256").update(code).digest("hex");
export function telegramHeaderMatches(header:string|null,secret:string) {
  return Boolean(header && secret && timingSafeEqual(
    createHash("sha256").update(header).digest(),createHash("sha256").update(secret).digest()));
}
const telegram=z.object({channel:z.literal("telegram"),botToken:z.string().regex(/^\d{5,16}:[\w-]{20,200}$/),chatId:z.string().regex(/^-?\d{1,16}$/)}).strict();
const ntfy=z.object({channel:z.literal("ntfy"),server:z.string().url(),topic:z.string().regex(/^[\w-]{32,128}$/),token:z.string().min(1).max(4096).regex(/^[^\r\n]+$/).optional()}).strict();
export type NotificationDestination=z.infer<typeof telegram>|z.infer<typeof ntfy>;
type DeliveryResult={status:"sent"|"disabled"|"invalid"|"retry"|"rejected";httpStatus?:number;retryAfter?:number};

export function approvedNtfyServer(value:string) {
  try {
    const url=new URL(value);
    const allowed=new Set(["https://ntfy.sh",...(process.env.NTFY_ALLOWED_ORIGINS??"").split(",").map(s=>s.trim()).filter(Boolean)]);
    return url.protocol==="https:" && !url.username && !url.password && !url.search && !url.hash && url.pathname==="/" && allowed.has(url.origin);
  } catch {return false;}
}

/** Called once per leased delivery. The worker owns backoff and durable attempt accounting. */
export async function deliverNotification(destination:NotificationDestination, event:NotificationEvent, locale:"ar"|"en", fetcher:typeof fetch=fetch,role:Role="admin"):Promise<DeliveryResult> {
  if(process.env.NODE_ENV!=="production" || process.env.VERCEL_ENV!=="production") return {status:"disabled"};
  const parsed=z.union([telegram,ntfy]).safeParse(destination);
  const item=(destination.channel==="ntfy"?adminEvent:z.union([personalEvent,adminEvent])).safeParse(event);
  if(!parsed.success||!item.success) return {status:"invalid"};
  if(role!=="admin"&&!personalEvent.safeParse(event).success) return {status:"invalid"};
  const target=parsed.data;
  if(target.channel==="ntfy" && !approvedNtfyServer(target.server)) return {status:"invalid"};
  let app:URL;
  try {app=new URL(process.env.APP_URL??"");} catch {return {status:"invalid"};}
  if(app.protocol!=="https:" || app.username || app.password) return {status:"invalid"};
  const {title,body,link}=notificationMessage(item.data,locale,role);
  const click=new URL(link,app.origin).href;
  const headers:Record<string,string>={"Content-Type":"application/json"};
  if(target.channel==="ntfy" && target.token) headers.Authorization="Bearer "+target.token;
  const url=target.channel==="ntfy"?new URL("/",target.server):new URL("https://api.telegram.org/bot"+target.botToken+"/sendMessage");
  const payload=target.channel==="ntfy"?{topic:target.topic,title,message:body||title,click}:
    {chat_id:target.chatId,text:[title,body,click].filter(Boolean).join("\n"),link_preview_options:{is_disabled:true}};
  try {
    const response=await fetcher(url,{method:"POST",headers,body:JSON.stringify(payload),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
    const result:unknown=await response.json().catch(()=>null);
    if(response.status===429) {
      const hint=z.object({parameters:z.object({retry_after:z.number().int().positive()})}).safeParse(result);
      const retry=hint.success?hint.data.parameters.retry_after:Number(response.headers.get("retry-after"));
      return {status:"retry",httpStatus:429,retryAfter:Number.isSafeInteger(retry)&&retry>0?retry:undefined};
    }
    if(!response.ok) return {status:response.status>=500||response.status===408?"retry":"rejected",httpStatus:response.status};
    const ack=target.channel==="telegram"?z.object({ok:z.literal(true),result:z.object({message_id:z.number().int()})}).safeParse(result):
      z.object({id:z.string().min(1),event:z.literal("message"),topic:z.literal(target.topic)}).safeParse(result);
    return {status:ack.success?"sent":"retry",httpStatus:response.status};
  } catch {return {status:"retry"};}
}

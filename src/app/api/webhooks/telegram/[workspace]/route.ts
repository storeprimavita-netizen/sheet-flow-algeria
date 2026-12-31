import { z } from "zod";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { createAdminClient } from "@/lib/supabase/admin";
import { telegramConfig } from "@/lib/integrations/team-notifications";
import { linkCodeDigest, telegramHeaderMatches } from "@/lib/integrations/notification-delivery";
import { jsonResponse } from "@/lib/utils";
export const runtime="nodejs";
const update=z.object({message:z.object({chat:z.object({type:z.literal("private"),id:z.number().int().positive().safe()}),text:z.string().max(256),from:z.object({language_code:z.string().max(20).optional()}).optional()})});
export async function POST(req:Request,{params}:{params:Promise<{workspace:string}>}) {
  const {workspace}=await params;
  const header=req.headers.get("x-telegram-bot-api-secret-token");
  if(!z.uuid().safeParse(workspace).success || !header || header.length>128) return jsonResponse({ok:false},401);
  try {
    const db=await createAdminClient();
    const config=await telegramConfig(db,workspace);
    if(!config || !telegramHeaderMatches(header,config.webhookSecret)) return jsonResponse({ok:false},401);
    if(req.headers.get("content-type")?.split(";")[0]!=="application/json" || !req.body) return jsonResponse({ok:false},400);
    const reader=req.body.getReader(),parts:Uint8Array[]=[];let size=0;
    try {for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();return jsonResponse({ok:false},413);}parts.push(value);}} finally {reader.releaseLock();}
    let body:unknown;
    try {body=JSON.parse(Buffer.concat(parts).toString("utf8"));}catch{return jsonResponse({ok:false},400);}
    const parsed=update.safeParse(body);
    if(!parsed.success) return jsonResponse({ok:true},200);
    const {chat,text}=parsed.data.message;
    if(text==="/stop") {
      await db.rpc("stop_telegram_chat",{p_workspace:workspace,p_chat:String(chat.id)}).throwOnError();
    } else {
      const start=/^\/start ([A-Za-z0-9_-]{43})$/.exec(text);
      if(start) await db.rpc("consume_telegram_link",{p_workspace:workspace,p_digest:linkCodeDigest(start[1]),p_chat:String(chat.id)}).throwOnError();
      else if(process.env.NODE_ENV==="production"&&process.env.VERCEL_ENV==="production") {
        const claimed=await db.rpc("claim_telegram_help",{p_workspace:workspace,p_chat:String(chat.id)}).throwOnError();
        if(claimed.data) return jsonResponse({method:"sendMessage",chat_id:chat.id,
          text:(parsed.data.message.from?.language_code?.startsWith("ar")?ar:en).notificationUi.telegramHelp},200);
      }
    }
    return jsonResponse({ok:true},200);
  } catch {return jsonResponse({ok:false},503);}
}

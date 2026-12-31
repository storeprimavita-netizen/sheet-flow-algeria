"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SecretField } from "@/components/fields/secret-field";
import { SettingSwitch } from "@/components/fields/setting-switch";
import { notificationChannelSettings,notificationSubscription,rotateNotificationTopic,saveNotificationChannel,sendNotificationTest } from "./actions";
type Initial=Awaited<ReturnType<typeof notificationChannelSettings>>;
export function NotificationChannels({initial}:{initial:Initial}) {
 const t=useTranslations("notificationUi");
 return <div className="space-y-6"><p className="text-sm text-muted-foreground">{t("limits")}</p>{(["telegram","ntfy"] as const).map(provider=><Channel key={provider} provider={provider} initial={initial}/>)}</div>;
}
function Channel({provider,initial}:{provider:"telegram"|"ntfy";initial:Initial}){
 const t=useTranslations("notificationUi"),row=initial.rows?.find(item=>item.provider===provider);
 const [enabled,setEnabled]=useState(row?.is_active??false),[stamp,setStamp]=useState(row?.updated_at??null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[url,setUrl]=useState("");
 async function submit(form:FormData){setBusy(true);setMessage("");try{
  const result=await saveNotificationChannel({provider,enabled,expected:stamp,username:String(form.get("username")??""),botToken:String(form.get("botToken")??""),webhookSecret:String(form.get("webhookSecret")??""),server:String(form.get("server")??"https://ntfy.sh"),token:String(form.get("token")??"")});
  if(result.ok){setStamp(result.updatedAt);setMessage(t("channelSaved"));}else setMessage(t("unavailable"));
 }catch{setMessage(t("unavailable"));}finally{setBusy(false);}}
 async function extra(kind:"rotate"|"subscription"|"test"){setBusy(true);setMessage("");try{
  if(kind==="rotate"&&stamp){const result=await rotateNotificationTopic(stamp);if(result.ok){setStamp(result.updatedAt);setUrl("");setMessage(t("channelSaved"));}else setMessage(t("unavailable"));}
  if(kind==="subscription"){const result=await notificationSubscription();if(result.ok)setUrl(result.url);else setMessage(t("unavailable"));}
  if(kind==="test"){const result=await sendNotificationTest();setMessage(result.ok?t("testSent"):"disabled" in result?t("disabled"):t("unavailable"));}
 }catch{setMessage(t("unavailable"));}finally{setBusy(false);}}
 return <section className="rounded-xl border border-border bg-card p-5 space-y-4"><h2 className="text-lg font-semibold">{provider==="telegram"?t("telegram"):"ntfy"}</h2><form action={submit} className="space-y-4"><SettingSwitch label={t("enabled")} checked={enabled} onCheckedChange={setEnabled} disabled={busy}/>
 {provider==="telegram"?<><label className="block text-sm space-y-1">{t("username")}<Input name="username" defaultValue={initial.username} autoComplete="off" maxLength={40}/></label><label className="block text-sm space-y-1">{t("botToken")}<SecretField name="botToken" placeholder={t("keepSecret")} showLabel={t("showSecret")} hideLabel={t("hideSecret")}/></label><label className="block text-sm space-y-1">{t("webhookSecret")}<SecretField name="webhookSecret" placeholder={t("keepSecret")} showLabel={t("showSecret")} hideLabel={t("hideSecret")}/></label><p className="text-xs text-muted-foreground break-all">{t("webhook")}: /api/webhooks/telegram/{initial.workspaceId}</p></>:<><label className="block text-sm space-y-1">{t("server")}<Input name="server" type="url" defaultValue={initial.server} required maxLength={2048}/></label><label className="block text-sm space-y-1">{t("token")}<SecretField name="token" placeholder={t("keepSecret")} showLabel={t("showSecret")} hideLabel={t("hideSecret")}/></label></>}
 <Button type="submit" disabled={busy}>{t("save")}</Button></form>
 {provider==="ntfy"&&stamp&&<div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>void extra("rotate")}>{t("rotate")}</Button><Button variant="outline" disabled={busy||!enabled} onClick={()=>void extra("subscription")}>{t("subscription")}</Button><Button variant="outline" disabled={busy||!enabled} onClick={()=>void extra("test")}>{t("test")}</Button></div>}
 {url&&<a href={url} className="text-sm underline break-all" target="_blank" rel="noopener noreferrer">{t("subscribe")}</a>}{message&&<p role="status" className="text-sm">{message}</p>}</section>;
}

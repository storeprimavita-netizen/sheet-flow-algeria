"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { SettingSwitch } from "@/components/fields/setting-switch";
import { notificationTypes } from "@/lib/notification-message";
import { connectTelegram, disconnectTelegram, getNotificationPreferences, saveNotificationPreference } from "../actions";

export function NotificationPreferences({initial}:{initial:Awaited<ReturnType<typeof getNotificationPreferences>>}) {
  const t=useTranslations("notificationUi"),names=useTranslations("teamNotifications");
  const activeLocale=useLocale()==="en"?"en":"ar";
  const [rows,setRows]=useState(initial.rows);
  const [linked,setLinked]=useState(initial.linked);
  const [busy,setBusy]=useState<string|null>(null);
  const [link,setLink]=useState<string|null>(null);
  const [message,setMessage]=useState("");
  const visible=notificationTypes.filter(kind=>initial.isAdmin||["taskAssigned","taskChanged","taskComment","taskDue","taskOverdue","meetingScheduled","meetingDay","meetingHour","objectivesMissing","orderAssigned","callbackDue","ordersWaiting"].includes(kind));

  async function save(kind:string,inApp:boolean,telegram:boolean) {
    setBusy(kind);setMessage("");
    try {
      const result=await saveNotificationPreference({kind,inApp,telegram,locale:activeLocale});
      if(!result.ok){setMessage(t("unavailable"));return;}
      setRows(current=>[...current.filter(row=>row.kind!==kind),{kind,in_app:inApp,telegram,locale:activeLocale}]);
      setMessage(t("saved"));
    }catch{setMessage(t("unavailable"));}finally{setBusy(null);}
  }
  async function connection(unlink:boolean) {
    setBusy("connection");setMessage("");
    try {
      if(unlink){const result=await disconnectTelegram();if(result.ok){setLinked(false);setLink(null);}else setMessage(t("unavailable"));}
      else {const result=await connectTelegram();if(result.ok)setLink(result.url);else setMessage(t("telegramUnavailable"));}
    }catch{setMessage(t("unavailable"));}finally{setBusy(null);}
  }

  return <div className="space-y-6">
    <section className="card-surface space-y-3 rounded-xl p-5">
      <h2 className="text-base font-semibold">{t("telegram")}</h2>
      <p className="text-sm text-muted-foreground">{linked?t("linked"):t("notLinked")}</p>
      <Button variant="outline" disabled={busy!==null} onClick={()=>void connection(linked)}>{linked?t("unlink"):t("connect")}</Button>
      {link&&<p><a className="text-sm underline" href={link} target="_blank" rel="noopener noreferrer">{t("openTelegram")}</a></p>}
      {link&&<p className="text-sm text-muted-foreground">{t("linkExpiry")}</p>}
      <p className="text-sm text-muted-foreground">{t("scheduleNotice")}</p>
    </section>
    <p role="status" className="text-sm">{message}</p>
    <div className="card-surface divide-y divide-border rounded-xl">
      {visible.map(kind=>{
        const row=rows.find(item=>item.kind===kind);
        return <PreferenceRow key={kind} label={names(kind)} inApp={row?.in_app??true} telegram={row?.telegram??false}
          disabled={busy!==null} onSave={(inApp,telegram)=>void save(kind,inApp,telegram)}/>;
      })}
    </div>
  </div>;
}

function PreferenceRow({label,inApp,telegram,disabled,onSave}:{label:string;inApp:boolean;telegram:boolean;disabled:boolean;onSave:(inApp:boolean,telegram:boolean)=>void}) {
  const t=useTranslations("notificationUi");
  const [inside,setInside]=useState(inApp),[outside,setOutside]=useState(telegram);
  return <section className="space-y-3 p-5">
    <h2 className="text-sm font-semibold">{label}</h2>
    <SettingSwitch label={t("inApp")} checked={inside} onCheckedChange={setInside} disabled={disabled}/>
    <SettingSwitch label={t("telegram")} checked={outside} onCheckedChange={setOutside} disabled={disabled}/>
    <Button variant="outline" size="sm" disabled={disabled||(inside===inApp&&outside===telegram)} onClick={()=>onSave(inside,outside)}>{t("save")}</Button>
  </section>;
}

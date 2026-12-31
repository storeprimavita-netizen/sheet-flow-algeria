"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { getNotificationInbox, markNotificationRead } from "./actions";

export function NotificationInbox({items}:{items:Awaited<ReturnType<typeof getNotificationInbox>>["items"]}) {
  const t=useTranslations("notificationUi"),router=useRouter();
  const [busy,setBusy]=useState<string|null>(null),[error,setError]=useState(false);
  async function mark(id:string|null) {
    setBusy(id??"all");setError(false);
    try {
      if(!(await markNotificationRead(id)).ok) {setError(true);return;}
      window.dispatchEvent(new Event("notifications:changed"));router.refresh();
    } catch {setError(true);} finally {setBusy(null);}
  }
  return <div className="space-y-4">
    <Button variant="outline" disabled={busy!==null||items.every(item=>item.readAt)} onClick={()=>void mark(null)}>{t("markAll")}</Button>
    {error&&<p role="alert" className="text-sm text-danger">{t("unavailable")}</p>}
    <ul className="card-surface divide-y divide-border rounded-xl border border-border">
      {items.map(item=><li key={item.id} className="flex flex-wrap items-start justify-between gap-4 p-4">
        <div className="min-w-0 space-y-1">
          <Link className={item.readAt?"text-sm text-muted-foreground underline":"text-sm font-semibold underline"} href={item.link}>{item.title}</Link>
          {item.body&&<p className="break-words text-sm">{item.body}</p>}
          <p className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)} · {item.readAt?t("read"):t("unread")}</p>
        </div>
        {!item.readAt&&<Button variant="outline" size="sm" disabled={busy!==null} onClick={()=>void mark(item.id)}>{t("markRead")}</Button>}
      </li>)}
    </ul>
  </div>;
}

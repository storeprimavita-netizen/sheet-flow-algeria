"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { getNotificationInbox, markNotificationRead, refreshNotificationCount } from "@/app/(app)/app/notifications/actions";
import { formatDateTime } from "@/lib/format";

type Inbox = Awaited<ReturnType<typeof getNotificationInbox>>;

export function NotificationBell() {
  const t=useTranslations("notificationUi");
  const pathname=usePathname();
  const [open,setOpen]=useState(false);
  const [unread,setUnread]=useState(0);
  const [inbox,setInbox]=useState<Inbox|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);

  const load=useCallback(async()=>{
    setLoading(true);setError(false);
    try {const next=await getNotificationInbox(1);setInbox(next);setUnread(next.unread);}
    catch {setError(true);}
    finally {setLoading(false);}
  },[]);

  useEffect(()=>{
    let active=true;
    const refresh=()=> {
      if(document.visibilityState==="hidden") return;
      void refreshNotificationCount().then(count=>{if(active)setUnread(count);}).catch(()=>{if(active)setError(true);});
    };
    refresh();
    const timer=setInterval(refresh,60000);
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("notifications:changed",refresh);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",refresh);window.removeEventListener("notifications:changed",refresh);};
  },[pathname]);

  const markAll=async()=> {
    try {
      const result=await markNotificationRead(null);
      if(!result.ok) {setError(true);return;}
      await load();
    } catch {setError(true);}
  };

  return <Sheet open={open} onOpenChange={next=>{setOpen(next);if(next)void load();}}>
    <SheetTrigger asChild>
      <Button variant="ghost" size="icon" className="relative shrink-0" aria-label={t("bell",{count:unread})}>
        <Bell className="h-4 w-4" />
        {unread>0&&<span className="absolute end-0 top-0 rounded-full bg-primary px-1 text-[10px] text-primary-foreground">{unread>99?"99+":unread}</span>}
      </Button>
    </SheetTrigger>
    <SheetContent>
      <SheetTitle>{t("title")}</SheetTitle>
      <SheetDescription>{t("purpose")}</SheetDescription>
      <div className="flex flex-wrap gap-3">
        <Link className="text-sm underline" href="/app/notifications" onClick={()=>setOpen(false)}>{t("openInbox")}</Link>
        <Link className="text-sm underline" href="/app/notifications/preferences" onClick={()=>setOpen(false)}>{t("preferences")}</Link>
        <Button variant="outline" size="sm" onClick={()=>void markAll()} disabled={loading||unread===0}>{t("markAll")}</Button>
      </div>
      {loading&&<div className="h-28 animate-pulse rounded-lg bg-border" aria-label={t("loading")} aria-busy="true" />}
      {error&&<div role="alert"><p>{t("unavailable")}</p><Button variant="outline" onClick={()=>void load()}>{t("retry")}</Button></div>}
      {!loading&&!error&&inbox?.items.length===0&&<p className="text-sm text-muted-foreground">{t("empty")}</p>}
      {!loading&&inbox&&<ul className="divide-y divide-border">
        {inbox.items.slice(0,10).map(item=><li key={item.id} className="space-y-1 py-3">
          <Link href={item.link} onClick={()=>setOpen(false)} className={item.readAt?"text-sm text-muted-foreground":"text-sm font-semibold"}>{item.title}</Link>
          {item.body&&<p className="text-sm">{item.body}</p>}
          <p className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</p>
        </li>)}
      </ul>}
    </SheetContent>
  </Sheet>;
}

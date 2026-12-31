"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { DateField, TimeField } from "@/components/fields/date-field";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/status-pill";
import { callbackFields, formatCallback } from "./_lib/callback";
import { getAttempts, saveCallbackForm, type AttemptResult } from "./actions";

export function CallbackPanel({ orderId, callbackAt, eligible, revision }: { orderId: string; callbackAt: string | null; eligible: boolean; revision: string }) {
  const t = useTranslations("callback");
  const router = useRouter();
  const current = callbackFields(callbackAt);
  const [status, action, pending] = useActionState(saveCallbackForm.bind(null, orderId), "");
  const [attempts, setAttempts] = useState<AttemptResult | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let mounted = true;
    getAttempts(orderId).then(result => { if (mounted) setAttempts(result); }).catch(() => { if (mounted) setAttempts({ ok: false }); });
    return () => { mounted = false; };
  }, [orderId, reload, revision]);
  useEffect(() => { if (status === "saved") router.refresh(); }, [status, router]);
  return (
    <section className="space-y-4 rounded-lg border border-border p-3" aria-labelledby={`callback-title-${orderId}`}>
      <h3 className="font-medium" id={`callback-title-${orderId}`}>{t("title")}</h3>
      <p className="text-xs text-muted-foreground">{t("timezone")}</p>
      {callbackAt && <p className="num">{formatCallback(callbackAt)}</p>}
      {eligible ? (
        <form action={action} aria-label={t("title")} aria-busy={pending} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field htmlFor={`callback-date-${orderId}`} label={t("date")}>
              <DateField key={current.date} id={`callback-date-${orderId}`} name="date" defaultValue={current.date} disabled={pending} />
            </Field>
            <Field htmlFor={`callback-time-${orderId}`} label={t("time")}>
              <TimeField key={current.time} id={`callback-time-${orderId}`} name="time" defaultValue={current.time} disabled={pending} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" name="operation" value="schedule" disabled={pending}>{pending ? t("saving") : t("save")}</Button>
            {callbackAt && <Button type="submit" name="operation" value="clear" variant="outline" disabled={pending}>{t("clear")}</Button>}
          </div>
          {status && <p role="status">{t(status)}</p>}
        </form>
      ) : <p className="text-muted-foreground">{t("locked")}</p>}
      <div className="space-y-2 border-t border-border pt-3">
        <h4 className="font-medium">{t("timeline")}</h4>
        <p className="text-xs text-muted-foreground">{t("recordedOnly")}</p>
        {!attempts ? <p className="animate-pulse" role="status">{t("loading")}</p> : !attempts.ok ? (
          <div><p role="alert">{t("unavailable")}</p><Button type="button" variant="outline" onClick={() => { setAttempts(null); setReload(value => value + 1); }}>{t("retry")}</Button></div>
        ) : attempts.rows.length === 0 ? <p className="text-muted-foreground">{t("empty")}</p> : (
          <ol className="space-y-2">
            {attempts.rows.map(row => <li key={row.id} className="space-y-1">
              <StatusPill kind="confirmation" status={row.status} size="sm" />
              <p className="text-xs text-muted-foreground"><time dateTime={row.createdAt}>{formatCallback(row.createdAt)}</time>{" · "}{row.actor === "member" ? row.name : t(row.actor)}</p>
            </li>)}
          </ol>
        )}
        {attempts?.ok && attempts.more && <Link className="underline" href={`/app/sell/orders/${orderId}`}>{t("fullHistory")}</Link>}
      </div>
    </section>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/status-pill";
import { formatDateTime } from "@/lib/format";
import { canActivateDomain, domainReadiness, type DomainReadiness } from "@/lib/store/domain-readiness";
import { domainAction } from "./actions";

type Row = DomainReadiness & {
  id: string;
  hostname: string;
  challenge: string;
  tls_provider: string | null;
  tls_evidence: string | null;
};

export function DomainForm({ store, rows }: { store: string; rows: Row[] }) {
  const t = useTranslations("store.admin.domains");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<Awaited<ReturnType<typeof domainAction>> | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; action: "remove" | "reset" } | null>(null);

  const apply = (data: unknown) => start(async () => {
    try {
      const result = await domainAction(data);
      setMessage(result);
      if (result === "saved") {
        setConfirm(null);
        router.refresh();
      }
    } catch {
      setMessage("failed");
    }
  });

  function confirmAction(id: string, action: "remove" | "reset") {
    if (confirm?.id === id && confirm.action === action) apply({ action, store, id });
    else setConfirm({ id, action });
  }

  return (
    <div className="space-y-4" aria-busy={pending}>
      <form
        className="card-surface space-y-3 rounded-xl p-4"
        aria-label={t("request")}
        action={form => apply({ action: "request", store, host: form.get("host") })}
      >
        <Field label={t("hostname")} htmlFor="domain-host" hint={t("hostnameHint")}>
          <Input id="domain-host" required name="host" maxLength={253} dir="ltr" autoCapitalize="none" spellCheck={false} autoComplete="off" />
        </Field>
        <Button disabled={pending}>{t("request")}</Button>
      </form>
      {!rows.length && <p className="text-sm text-muted-foreground">{t("empty")}</p>}
      {rows.map(row => {
        const state = domainReadiness(row);
        const confirmation = confirm?.id === row.id;
        return (
          <section key={row.id} className="card-surface space-y-4 rounded-xl p-4" aria-labelledby={row.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id={row.id} className="break-all font-medium"><bdi>{row.hostname}</bdi></h2>
              <StatusPill kind="domain" status={state} />
            </div>
            <p className="text-sm text-muted-foreground">{t(state)}</p>
            <div className="space-y-2">
              <p className="text-sm">{t("challenge")}</p>
              <p dir="ltr" className="break-all text-sm"><code>_mnw-store.{row.hostname}</code></p>
              <p dir="ltr" className="break-all text-sm"><code>mnw-store-verification={row.challenge}</code></p>
              <Button type="button" disabled={pending} variant="outline" onClick={() => apply({ action: "verify", store, id: row.id })}>
                {t("verify")}
              </Button>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">{t("ownershipExpires")}</dt><dd>{row.verified_expires_at ? formatDateTime(row.verified_expires_at) : t("notRecorded")}</dd></div>
              <div><dt className="text-muted-foreground">{t("certificateExpires")}</dt><dd>{row.tls_expires_at ? formatDateTime(row.tls_expires_at) : t("notRecorded")}</dd></div>
              {row.tls_provider && <div><dt className="text-muted-foreground">{t("provider")}</dt><dd><bdi>{row.tls_provider}</bdi></dd></div>}
              {row.tls_evidence && <div><dt className="text-muted-foreground">{t("evidence")}</dt><dd className="break-all"><bdi>{row.tls_evidence}</bdi></dd></div>}
            </dl>
            <p className="text-sm text-muted-foreground">{t("provisioning")}</p>
            <div className="flex flex-wrap gap-2">
              {!row.active && canActivateDomain(row) && (
                <Button type="button" disabled={pending} onClick={() => apply({ action: "activate", store, id: row.id })}>{t("activate")}</Button>
              )}
              {row.active && (
                <Button type="button" disabled={pending} variant="outline" onClick={() => apply({ action: "deactivate", store, id: row.id })}>{t("deactivate")}</Button>
              )}
              {row.verified_at && (
                <Button type="button" disabled={pending} variant="outline" onClick={() => confirmAction(row.id, "reset")}>
                  {t(confirmation && confirm?.action === "reset" ? "confirmReset" : "reset")}
                </Button>
              )}
              <Button type="button" disabled={pending} variant="outline" onClick={() => confirmAction(row.id, "remove")}>
                {t(confirmation && confirm?.action === "remove" ? "confirmRemove" : "remove")}
              </Button>
              {confirmation && <Button type="button" variant="ghost" onClick={() => setConfirm(null)}>{t("cancel")}</Button>}
            </div>
            {confirmation && <p role="status" className="text-sm">{t(confirm?.action === "reset" ? "resetWarning" : "removeWarning")}</p>}
          </section>
        );
      })}
      {message && <p role={message === "saved" ? "status" : "alert"}>{t(message)}</p>}
    </div>
  );
}

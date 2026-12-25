"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { domainAction } from "./actions";

type Row = {
  id: string;
  hostname: string;
  challenge: string;
  verified_at: string | null;
  tls_ready_at: string | null;
};
export function DomainForm({ store, rows }: { store: string; rows: Row[] }) {
  const t = useTranslations("store.admin.domains"),
    router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<Awaited<
    ReturnType<typeof domainAction>
  > | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const apply = (data: unknown) =>
    start(async () => {
      try {
        const r = await domainAction(data);
        setMessage(r);
        if (r === "saved") {
          setConfirm(null);
          router.refresh();
        }
      } catch {
        setMessage("failed");
      }
    });
  return (
    <div className="space-y-4">
      <form
        className="card-surface space-y-3 rounded-xl p-4"
        action={(form) =>
          apply({ action: "request", store, host: form.get("host") })
        }
      >
        <Field label={t("hostname")} htmlFor="domain-host">
          <Input
            id="domain-host"
            required
            name="host"
            maxLength={253}
            dir="ltr"
          />
        </Field>
        <Button disabled={pending}>{t("request")}</Button>
      </form>
      {rows.map((r) => (
        <section key={r.id} className="card-surface space-y-3 rounded-xl p-4">
          <h2 dir="ltr">{r.hostname}</h2>
          <p>
            {t(r.tls_ready_at ? "ready" : r.verified_at ? "tls" : "challenge")}
          </p>
          {!r.verified_at && (
            <>
              <p dir="ltr" className="break-all">
                <code>_mnw-store.{r.hostname}</code>
              </p>
              <p dir="ltr" className="break-all">
                <code>mnw-store-verification={r.challenge}</code>
              </p>
              <Button
                disabled={pending}
                onClick={() => apply({ action: "verify", store, id: r.id })}
              >
                {t("verify")}
              </Button>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {r.verified_at && (
              <Button
                disabled={pending}
                variant="outline"
                onClick={() => apply({ action: "deactivate", store, id: r.id })}
              >
                {t("deactivate")}
              </Button>
            )}
            <Button
              disabled={pending}
              variant="outline"
              onClick={() =>
                confirm === r.id
                  ? apply({ action: "remove", store, id: r.id })
                  : setConfirm(r.id)
              }
            >
              {t(confirm === r.id ? "confirmRemove" : "remove")}
            </Button>
            {confirm === r.id && (
              <Button variant="ghost" onClick={() => setConfirm(null)}>
                {t("cancel")}
              </Button>
            )}
          </div>
        </section>
      ))}
      {message && (
        <p role={message === "saved" ? "status" : "alert"}>{t(message)}</p>
      )}
    </div>
  );
}

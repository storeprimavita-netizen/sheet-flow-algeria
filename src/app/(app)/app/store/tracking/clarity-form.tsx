"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { updateClarity } from "./clarity-actions";

export function ClarityForm({ storeId, projectId, updatedAt }: { storeId: string; projectId: string | null; updatedAt: string | null }) {
  const t = useTranslations("clarity");
  const [status, action, pending] = useActionState(updateClarity.bind(null, storeId, updatedAt), "");
  return <form action={action} className="card-surface space-y-4 rounded-xl p-5" aria-labelledby="clarity-title" aria-busy={pending}>
    <h2 id="clarity-title" className="font-medium">{t("title")}</h2>
    <p className="text-sm text-muted-foreground">{t("purpose")}</p>
    <Field label={t("project")} htmlFor="clarity-project" hint={t("hint")}>
      <Input id="clarity-project" name="project" defaultValue={projectId ?? ""} pattern="[a-z0-9]{5,32}" maxLength={32} dir="ltr" autoComplete="off" />
    </Field>
    <p className="text-sm text-muted-foreground">{t("operations")}</p>
    {projectId && <a className="text-sm underline" href={"https://clarity.microsoft.com/projects/view/" + projectId + "/dashboard"} target="_blank" rel="noopener noreferrer">{t("dashboard")}</a>}
    <div><Button type="submit" disabled={pending}>{pending ? t("saving") : t("save")}</Button></div>
    {status && <p role="status">{t(status)}</p>}
  </form>;
}

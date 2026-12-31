"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/field";
import { SecretField } from "@/components/fields/secret-field";
import { EnumSelect } from "@/components/fields/enum-select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { updateMetaSettings } from "./actions";

export type MetaSettingsView = {
  storeId: string;
  datasetId: string;
  version: string;
  enabled: boolean;
  lifecycle: boolean;
  trigger: string;
  hasToken: boolean;
  hasCode: boolean;
  updatedAt: string | null;
};

export function TrackingSettingsForm({ view }: { view: MetaSettingsView }) {
  const t = useTranslations("metaSettings");
  const [status, action, pending] = useActionState(updateMetaSettings.bind(null, view.storeId, view.updatedAt), "");
  return (
    <form className="card-surface space-y-5 rounded-xl p-5" action={action} aria-labelledby="meta-settings-title" aria-busy={pending}>
      <h2 id="meta-settings-title" className="font-medium">{t("formTitle")}</h2>
      <label className="flex items-center gap-2">
        <Checkbox name="enabled" defaultChecked={view.enabled} />{t("enabled")}
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field htmlFor="meta-dataset" label={t("dataset")}>
          <Input id="meta-dataset" name="dataset" required dir="ltr" inputMode="numeric" pattern="[0-9]{1,32}"
            maxLength={32} autoComplete="off" defaultValue={view.datasetId} />
        </Field>
        <Field htmlFor="meta-version" label={t("version")}>
          <Input id="meta-version" name="version" required dir="ltr" maxLength={20} autoComplete="off"
            pattern="v[0-9]{1,3}[.][0-9]+" defaultValue={view.version} />
        </Field>
        <Field htmlFor="meta-token" label={t("token")} hint={view.hasToken ? t("retain") : t("tokenHint")}>
          <SecretField name="token" id="meta-token" showLabel={t("show")} hideLabel={t("hide")} />
        </Field>
        <Field htmlFor="meta-code" label={t("testCode")} hint={view.hasCode ? t("retain") : t("testCodeHint")}>
          <SecretField name="code" id="meta-code" showLabel={t("show")} hideLabel={t("hide")} />
        </Field>
        <Field htmlFor="meta-trigger" label={t("trigger")}>
          <EnumSelect id="meta-trigger" name="trigger" defaultValue={view.trigger}
            options={[{ value: "submit", label: t("submit") }, { value: "confirmed", label: t("confirmed") }]} />
        </Field>
      </div>
      {view.hasCode && (
        <label className="flex items-center gap-2"><Checkbox name="clearCode" />{t("clear")}</label>
      )}
      <label className="flex items-center gap-2">
        <Checkbox name="lifecycle" defaultChecked={view.lifecycle} />{t("lifecycle")}
      </label>
      <p className="text-sm text-muted-foreground">{t("testProcedure")}</p>
      <Button type="submit" disabled={pending}>{pending ? t("saving") : t("save")}</Button>
      {status && (
        <p role="status">{status === "saved" ? t("saved") : status === "conflict" ? t("conflict") : status === "invalid" ? t("invalid") : t("unavailable")}</p>
      )}
    </form>
  );
}

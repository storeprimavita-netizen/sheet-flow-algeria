"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/field";
import { NumberField } from "@/components/fields/number-field";
import { EnumSelect } from "@/components/fields/enum-select";
import { protectionAction } from "./actions";

function DurationFields({ id, seconds, disabled }: { id: string; seconds: number | null; disabled: boolean }) {
  const t = useTranslations("protection");
  const initial = seconds === null ? "forever" : seconds === 3600 ? "hour" : seconds === 86400 ? "day" : "custom";
  const [mode, setMode] = useState(initial);
  return <div className="grid gap-3 sm:grid-cols-2">
    <Field htmlFor={id + "-duration"} label={t("duration")}>
      <EnumSelect id={id + "-duration"} name="duration" value={mode} onChange={setMode} disabled={disabled}
        options={["hour", "day", "custom", "forever"].map(value => ({ value, label: t(value) }))} />
    </Field>
    {mode === "custom" && <Field htmlFor={id + "-minutes"} label={t("customMinutes")} hint={t("durationBounds")}>
      <NumberField id={id + "-minutes"} name="minutes" defaultValue={seconds === null ? 60 : seconds / 60} disabled={disabled} />
    </Field>}
  </div>;
}
function duration(form: FormData) {
  return form.get("duration") === "forever" ? null : form.get("duration") === "hour" ? 3600
    : form.get("duration") === "day" ? 86400 : Number(form.get("minutes")) * 60;
}
function useMutation() {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof protectionAction>> | null>(null);
  const busy = useRef(false);
  const router = useRouter();
  async function run(input: unknown) {
    if (busy.current) return;
    busy.current = true; setPending(true); setResult(null);
    try { const reply = await protectionAction(input); setResult(reply); if (reply === "saved") router.refresh(); }
    catch { setResult("unavailable"); }
    finally { busy.current = false; setPending(false); }
  }
  return { pending, result, run };
}
type Settings = { enabled: boolean; distinct_phone_limit: number; window_minutes: number; block_seconds: number | null; updated_at: string };
export function ProtectionSettingsForm({ store, settings }: { store: string; settings: Settings | null }) {
  const t = useTranslations("protection");
  const mutation = useMutation();
  return <section className="card-surface space-y-4 rounded-xl p-5">
    <h2 id="protection-rule-title" className="font-semibold">{t("ruleTitle")}</h2>
    <form key={settings?.updated_at ?? "new"} className="space-y-4" aria-labelledby="protection-rule-title" aria-busy={mutation.pending}
    onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); void mutation.run({ action: "settings", store,
      enabled: form.get("enabled") === "on", limit: Number(form.get("limit")), window: Number(form.get("window")), seconds: duration(form), expected: settings?.updated_at ?? null }); }}>
    <label className="flex items-center gap-2"><Checkbox name="enabled" defaultChecked={settings?.enabled ?? false} disabled={mutation.pending} />{t("enabled")}</label>
    <p className="text-sm text-muted-foreground">{t("offHint")}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field htmlFor="protection-limit" label={t("limit")} hint={t("limitBounds")}><NumberField id="protection-limit" name="limit" integer defaultValue={settings?.distinct_phone_limit ?? 3} disabled={mutation.pending} /></Field>
      <Field htmlFor="protection-window" label={t("window")} hint={t("windowBounds")}><NumberField id="protection-window" name="window" integer defaultValue={settings?.window_minutes ?? 10} disabled={mutation.pending} /></Field>
    </div>
    <DurationFields id="protection-rule" seconds={settings ? settings.block_seconds : 3600} disabled={mutation.pending} />
    <Button type="submit" disabled={mutation.pending}>{t(mutation.pending ? "saving" : "save")}</Button>
    </form>
    <p role="status" className="text-sm">{mutation.result && t(mutation.result)}</p>
  </section>;
}
export function ManualBlockForm({ store }: { store: string }) {
  const t = useTranslations("protection");
  const mutation = useMutation();
  return <form className="card-surface space-y-4 rounded-xl p-5" aria-labelledby="protection-manual-title" aria-busy={mutation.pending}
    onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); void mutation.run({ action: "block", store,
      ip: form.get("ip"), reason: form.get("reason"), seconds: duration(form) }); }}>
    <h2 id="protection-manual-title" className="font-semibold">{t("manualTitle")}</h2>
    <Field htmlFor="protection-ip" label={t("ip")} hint={t("ipHint")}><Input id="protection-ip" name="ip" required maxLength={64} dir="ltr" autoCapitalize="none" autoComplete="off" spellCheck={false} disabled={mutation.pending} /></Field>
    <Field htmlFor="protection-reason" label={t("reason")}><Input id="protection-reason" name="reason" required maxLength={300} disabled={mutation.pending} /></Field>
    <DurationFields id="protection-manual" seconds={3600} disabled={mutation.pending} />
    <Button type="submit" disabled={mutation.pending}>{t(mutation.pending ? "saving" : "block")}</Button>
    <p role="status" className="text-sm">{mutation.result && t(mutation.result)}</p>
  </form>;
}
export function UnblockButton({ store, id }: { store: string; id: string }) {
  const t = useTranslations("protection");
  const mutation = useMutation();
  return <div className="space-y-1"><Button type="button" size="sm" variant="outline" disabled={mutation.pending}
    onClick={() => void mutation.run({ action: "unblock", store, id })}>{t(mutation.pending ? "saving" : "unblock")}</Button>
    <p role="status" className="max-w-60 text-xs">{mutation.result && t(mutation.result)}</p></div>;
}

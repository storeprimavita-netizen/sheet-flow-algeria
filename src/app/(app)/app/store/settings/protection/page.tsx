import Link from "next/link";
import { Shield } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/button-link";
import { Empty } from "@/components/empty";
import { PageHeader } from "@/components/page-header";
import { StatusPill } from "@/components/status-pill";
import { formatDateTime } from "@/lib/format";
import { getProtectionData } from "./data";
import { ManualBlockForm, ProtectionSettingsForm, UnblockButton } from "./protection-forms";

export default async function ProtectionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const data = await getProtectionData(await searchParams);
  const t = await getTranslations("protection");
  const href = (page: number) => `/app/store/settings/protection?store=${data.store!.id}&page=${page}`;
  return <div className="space-y-6">
    <PageHeader title={t("title")} subtitle={t("purpose")}><ButtonLink href={data.store ? `/app/store/checkouts?store=${data.store.id}` : "/app/store/checkouts"} variant="outline"><Shield className="h-4 w-4" />{t("checkouts")}</ButtonLink></PageHeader>
    {!data.store ? <Empty><p>{t("noStore")}</p><ButtonLink href="/app/store">{t("openStore")}</ButtonLink></Empty> : <>
      {data.stores.length > 1 && <nav className="flex flex-wrap gap-3 text-sm" aria-label={t("chooseStore")}>{data.stores.map(store => <Link key={store.id} className="underline underline-offset-4"
        href={`/app/store/settings/protection?store=${store.id}`} aria-current={store.id === data.store!.id ? "page" : undefined}>{store.name}</Link>)}</nav>}
      <p className="rounded-lg border border-border bg-surface-raised p-4 text-sm">{t("sharedIpWarning")}</p>
      {!data.contactReady && <aside className="space-y-2 rounded-lg border border-border bg-surface-raised p-4 text-sm" role="status"><p>{t("missingContact")}</p><ButtonLink href={`/app/store/settings?store=${data.store.id}`} variant="outline">{t("configureContact")}</ButtonLink></aside>}
      <ProtectionSettingsForm key={data.store.id} store={data.store.id} settings={data.settings} />
      <ManualBlockForm key={data.store.id} store={data.store.id} />
      <section className="space-y-3" aria-labelledby="protection-history-title">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="protection-history-title" className="font-semibold">{t("history")}</h2><Link className="text-sm underline" href="/app/settings/audit">{t("audit")}</Link></div>
        <p className="text-sm text-muted-foreground">{t("unblockHint")}</p>
        {!data.rows.length ? <Empty><p>{t("empty")}</p><a className="underline" href="#protection-manual-title">{t("manualTitle")}</a></Empty> :
          <div className="card-surface max-h-[36rem] overflow-auto rounded-xl border border-border" tabIndex={0} role="region" aria-labelledby="protection-history-title">
            <table className="w-full text-start text-sm"><caption className="sr-only">{t("history")}</caption>
              <thead className="sticky top-0 z-10 bg-surface"><tr>{["ip", "state", "reason", "source", "actor", "since", "until", "stopped", "actions"].map(key => <th scope="col" key={key} className="whitespace-nowrap p-3 text-start font-medium">{t(key)}</th>)}</tr></thead>
              <tbody>{data.rows.map(row => <tr key={row.id} className="border-t border-border">
                <th scope="row" className="sticky start-0 bg-surface p-3 text-start font-mono font-normal"><bdi>{String(row.ip)}</bdi></th>
                <td className="p-3"><StatusPill kind="protection" status={row.state} /></td>
                <td className="max-w-72 break-words p-3">{row.source === "automatic" ? t("automaticReason") : row.reason}</td><td className="p-3">{t(row.source === "manual" ? "manual" : "automatic")}</td>
                <td className="p-3">{row.actorName ?? t(row.source === "automatic" ? "system" : "unknownActor")}</td><td className="whitespace-nowrap p-3">{formatDateTime(row.blocked_at)}</td>
                <td className="whitespace-nowrap p-3">{row.expires_at ? formatDateTime(row.expires_at) : t("forever")}</td><td className="num p-3">{row.stopped_attempts}</td>
                <td className="p-3">{row.state === "active" ? <UnblockButton store={data.store!.id} id={row.id} /> : "—"}</td>
              </tr>)}</tbody></table>
          </div>}
      </section>
      {(data.page > 1 || data.hasMore) && <nav className="flex justify-between gap-3" aria-label={t("pagination")}>{data.page > 1 ? <ButtonLink href={href(data.page - 1)} variant="outline">{t("previous")}</ButtonLink> : <span />}{data.hasMore && <ButtonLink href={href(data.page + 1)} variant="outline">{t("next")}</ButtonLink>}</nav>}
    </>}
  </div>;
}

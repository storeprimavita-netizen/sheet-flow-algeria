import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Activity } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ButtonLink } from "@/components/button-link";
import { Empty } from "@/components/empty";
import { StatusPill } from "@/components/status-pill";
import { formatDateTime } from "@/lib/format";
import { TRACKING_STATUS } from "@/lib/statuses";
import { getEventDiagnostics } from "./data";
import { RetryEventButton } from "./retry-button";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function TrackingEventsPage({ searchParams }: Props) {
  const data = await getEventDiagnostics(await searchParams);
  const t = await getTranslations("trackingEvents");
  const statuses = await getTranslations("status.tracking_status");
  const href = (changes: { page?: number; status?: string; store?: string }) => {
    const params = new URLSearchParams();
    const store = changes.store ?? data.selected.store;
    const status = changes.status ?? data.selected.status;
    if (store) params.set("store", store);
    if (status) params.set("status", status);
    if (changes.page && changes.page > 1) params.set("page", String(changes.page));
    return "/app/store/tracking/events?" + params;
  };
  const names = new Map(data.stores.map(store => [store.id, store.name]));
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("purpose")}>
        <ButtonLink href="/app/store/tracking" variant="outline">
          <Activity className="h-4 w-4" />{t("configuration")}
        </ButtonLink>
      </PageHeader>
      <nav className="flex flex-wrap gap-3 text-sm" aria-label={t("filterStatus")}>
        <Link href={href({ status: "" })} aria-current={!data.selected.status ? "page" : undefined}>{t("all")}</Link>
        {Object.keys(TRACKING_STATUS).map(status => (
          <Link key={status} href={href({ status })} aria-current={data.selected.status === status ? "page" : undefined}>
            {statuses(status)}
          </Link>
        ))}
      </nav>
      {data.stores.length > 1 && (
        <nav className="flex flex-wrap gap-3 text-sm" aria-label={t("filterStore")}>
          <Link href={href({ store: "" })}>{t("allStores")}</Link>
          {data.stores.map(store => <Link key={store.id} href={href({ store: store.id })}>{store.name}</Link>)}
        </nav>
      )}
      <p className="text-sm text-muted-foreground">{t("deduplication")}</p>
      {data.rows.length === 0 ? (
        <Empty><p>{t("empty")}</p><Link className="underline" href="/app/store/tracking">{t("configuration")}</Link></Empty>
      ) : (
        <div className="card-surface overflow-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label={t("title")}>
          <table className="w-full text-start text-sm">
            <caption className="sr-only">{t("title")}</caption>
            <thead className="sticky top-0 bg-surface-100">
              <tr>{["event", "store", "state", "attempts", "signals", "time", "next", "sent", "actions"].map(label => (
                <th key={label} scope="col" className="whitespace-nowrap p-3 text-start font-medium">{t(label)}</th>
              ))}</tr>
            </thead>
            <tbody>
              {data.rows.map(row => (
                <tr key={row.id} className="border-t border-border">
                  <th scope="row" className="max-w-80 p-3 text-start font-normal">
                    <p className="font-medium">{row.event_name}</p>
                    <bdi className="block break-all font-mono text-xs text-muted-foreground">{row.event_id}</bdi>
                    {row.order_id && <Link className="underline" href={`/app/sell/orders/${row.order_id}`}>{t("order")}</Link>}
                  </th>
                  <td className="p-3">{names.get(row.store_id)}</td>
                  <td className="p-3"><StatusPill kind="tracking" status={row.status} /></td>
                  <td className="p-3">
                    <p className="num">{row.attempts}</p>
                    <details className="mt-2 min-w-44 text-xs">
                      <summary className="cursor-pointer">{t("history")}</summary>
                      <ol className="mt-2 space-y-2">
                        {data.history.filter(attempt => attempt.event_id === row.id).map(attempt => (
                          <li key={attempt.attempt}>
                            <span className="num">{attempt.attempt}</span>{" · "}
                            {t("deliveryOutcome." + attempt.outcome)}
                            <p className="whitespace-nowrap text-muted-foreground">{formatDateTime(attempt.started_at)}</p>
                          </li>
                        ))}
                      </ol>
                      {!data.history.some(attempt => attempt.event_id === row.id) && <p>{t("historyEmpty")}</p>}
                    </details>
                  </td>
                  <td className="p-3">{(row.match_signals ?? []).map(signal => t("signal." + signal)).join(", ") || "—"}</td>
                  <td className="whitespace-nowrap p-3">{formatDateTime(row.event_time)}</td>
                  <td className="whitespace-nowrap p-3">{row.status === "pending" ? formatDateTime(row.next_attempt_at) : "—"}</td>
                  <td className="whitespace-nowrap p-3">{formatDateTime(row.sent_at)}</td>
                  <td className="p-3">{row.status === "failed" && row.attempts < 10 ? <RetryEventButton id={row.id} updatedAt={row.updated_at} /> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(data.page > 1 || data.hasMore) && (
        <nav className="flex justify-between gap-4" aria-label={t("pagination")}>
          {data.page > 1 ? <ButtonLink variant="outline" href={href({ page: data.page - 1 })}>{t("previous")}</ButtonLink> : <span />}
          {data.hasMore && <ButtonLink variant="outline" href={href({ page: data.page + 1 })}>{t("nextPage")}</ButtonLink>}
        </nav>
      )}
    </div>
  );
}

import Link from "next/link";
import { Shield } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { ButtonLink } from "@/components/button-link";
import { Empty } from "@/components/empty";
import { StatusPill } from "@/components/status-pill";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { getCheckoutSessions } from "./data";

export default async function CheckoutsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const data = await getCheckoutSessions(await searchParams);
  const t = await getTranslations("checkoutSessions");
  const href = (change: { store?: string; status?: string; page?: number }) => {
    const params = new URLSearchParams();
    const store = change.store ?? data.store?.id;
    const status = change.status ?? data.status;
    if (store) params.set("store", store);
    if (status) params.set("status", status);
    if (change.page && change.page > 1) params.set("page", String(change.page));
    return "/app/store/checkouts?" + params;
  };
  return <div className="space-y-6">
    <PageHeader title={t("title")} subtitle={t("purpose")}><ButtonLink href={data.store ? `/app/store/settings/protection?store=${data.store.id}` : "/app/store/settings/protection"} variant="outline"><Shield className="h-4 w-4" />{t("protection")}</ButtonLink></PageHeader>
    {!data.store ? <Empty><p>{t("noStore")}</p><ButtonLink href="/app/store">{t("openStore")}</ButtonLink></Empty> : <>
      {data.stores.length > 1 && <nav className="flex flex-wrap gap-3 text-sm" aria-label={t("chooseStore")}>{data.stores.map(store => <Link className="underline underline-offset-4" key={store.id} href={href({ store: store.id })} aria-current={store.id === data.store!.id ? "page" : undefined}>{store.name}</Link>)}</nav>}
      <nav className="flex flex-wrap gap-3 text-sm" aria-label={t("filterStatus")}>{["", "open", "converted", "contacted"].map(status => <Link className="underline underline-offset-4" key={status} href={href({ status })} aria-current={(data.status ?? "") === status ? "page" : undefined}>{t(status || "all")}</Link>)}</nav>
      <p className="text-sm text-muted-foreground">{t("privacyHint")}</p>
      {!data.rows.length ? <Empty><p>{t("empty")}</p><ButtonLink href={`/app/store/settings/protection?store=${data.store.id}`} variant="outline">{t("protection")}</ButtonLink></Empty> :
        <div className="card-surface max-h-[40rem] overflow-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label={t("title")}>
          <table className="w-full text-start text-sm"><caption className="sr-only">{t("title")}</caption>
            <thead className="sticky top-0 z-10 bg-surface"><tr>{["created", "buyer", "phone", "wilaya", "selection", "total", "state", "reason", "ip", "details"].map(key => <th scope="col" key={key} className="whitespace-nowrap p-3 text-start font-medium">{t(key)}</th>)}</tr></thead>
            <tbody>{data.rows.map(row => <tr key={row.id} className="border-t border-border">
              <th scope="row" className="sticky start-0 whitespace-nowrap bg-surface p-3 text-start font-normal"><time dateTime={row.created_at}>{formatDateTime(row.created_at)}</time></th>
              <td className="max-w-48 break-words p-3" dir="auto">{row.buyer.name}</td><td className="num whitespace-nowrap p-3"><bdi>{row.buyer.phone}</bdi></td><td className="num p-3">{row.buyer.wilaya}</td>
              <td className="min-w-44 max-w-72 p-3"><ul>{row.quote.lines.map((line, index) => <li key={index}>{line.label}{" · "}<bdi className="num">{line.quantity}</bdi></li>)}</ul></td>
              <td className="num whitespace-nowrap p-3">{formatCurrency(row.quote.total, "DZD")}</td><td className="p-3"><StatusPill kind="checkout" status={row.status} /></td>
              <td className="whitespace-nowrap p-3">{row.reason === "blocked_ip" ? t("blockedIp") : "—"}</td><td className="whitespace-nowrap p-3 font-mono"><bdi>{String(row.ip)}</bdi></td>
              <td className="min-w-48 p-3"><details><summary className="cursor-pointer">{t("details")}</summary><dl className="mt-2 space-y-2">
                <div><dt className="text-muted-foreground">{t("page")}</dt><dd className="break-all">{row.page_slug}</dd></div>
                <div><dt className="text-muted-foreground">{t("commune")}</dt><dd>{row.buyer.commune || "—"}</dd></div>
                <div><dt className="text-muted-foreground">{t("address")}</dt><dd className="max-w-80 break-words" dir="auto">{row.buyer.address || "—"}</dd></div>
                <div><dt className="text-muted-foreground">{t("merchandise")}</dt><dd className="num">{formatCurrency(row.quote.merchandise, "DZD")}</dd></div>
                <div><dt className="text-muted-foreground">{t("deliveryFee")}</dt><dd className="num">{formatCurrency(row.quote.deliveryFee, "DZD")}</dd></div>
              </dl>{row.converted_order_id && <Link className="mt-3 block underline" href={`/app/sell/orders/${row.converted_order_id}`}>{t("order")}</Link>}
              {row.status === "converted" && !row.converted_order_id && <p className="mt-3 text-muted-foreground">{t("orderUnavailable")}</p>}</details></td>
            </tr>)}</tbody></table>
        </div>}
      {(data.page > 1 || data.hasMore) && <nav className="flex justify-between gap-3" aria-label={t("pagination")}>{data.page > 1 ? <ButtonLink href={href({ page: data.page - 1 })} variant="outline">{t("previous")}</ButtonLink> : <span />}{data.hasMore && <ButtonLink href={href({ page: data.page + 1 })} variant="outline">{t("next")}</ButtonLink>}</nav>}
    </>}
  </div>;
}

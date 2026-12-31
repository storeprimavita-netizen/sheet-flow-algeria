import { notFound } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Empty } from "@/components/empty";
import { ButtonLink } from "@/components/button-link";
import { createClient } from "@/lib/supabase/server";
import { requireStoreAdmin } from "../../_lib/data";
import { DomainForm } from "./domain-form";

export default async function DomainsPage({
  searchParams,
}: {
  searchParams: Promise<{ store?: string | string[] }>;
}) {
  const { workspaceId } = await requireStoreAdmin();
  const { store: selected } = await searchParams;
  if (selected !== undefined && !z.uuid().safeParse(selected).success) notFound();
  const db = await createClient();
  const stores = await db
    .from("stores")
    .select("id,name")
    .eq("workspace_id", workspaceId)
    .order("created_at")
    .order("id");
  if (stores.error) throw new Error("Domain stores unavailable");
  const t = await getTranslations("store.admin.domains");
  if (!stores.data.length) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("title")} subtitle={t("purpose")} />
        <Empty>
          <p>{t("noStore")}</p>
          <ButtonLink href="/app/store">{t("openStore")}</ButtonLink>
        </Empty>
      </div>
    );
  }
  const store = selected
    ? stores.data.find(candidate => candidate.id === selected)
    : stores.data[0];
  if (!store) notFound();
  const rows = await db
    .from("store_domains")
    .select("id,hostname,challenge,verified_at,verified_expires_at,tls_ready_at,tls_expires_at,tls_provider,tls_evidence,tls_status,active")
    .eq("workspace_id", workspaceId)
    .eq("store_id", store.id)
    .order("hostname");
  if (rows.error) throw new Error("Domain settings unavailable");
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("purpose")} />
      {stores.data.length > 1 && (
        <nav className="flex flex-wrap gap-3 text-sm" aria-label={t("chooseStore")}>
          {stores.data.map(candidate => (
            <Link
              key={candidate.id}
              href={`/app/store/settings/domains?store=${candidate.id}`}
              aria-current={candidate.id === store.id ? "page" : undefined}
              className="underline underline-offset-4"
            >
              {candidate.name}
            </Link>
          ))}
        </nav>
      )}
      <DomainForm key={store.id} store={store.id} rows={rows.data} />
    </div>
  );
}

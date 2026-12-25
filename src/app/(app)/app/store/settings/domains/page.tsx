import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import { getStore, requireStoreAdmin } from "../../_lib/data";
import { DomainForm } from "./domain-form";

export default async function DomainsPage() {
  const { workspaceId } = await requireStoreAdmin();
  const store = await getStore();
  if (!store) notFound();
  const db = await createClient();
  const rows = await db
    .from("store_domains")
    .select("id,hostname,challenge,verified_at,tls_ready_at")
    .eq("workspace_id", workspaceId)
    .eq("store_id", store.id)
    .order("hostname");
  if (rows.error) throw new Error("Domain settings unavailable");
  const t = await getTranslations("store.admin.domains");
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("purpose")} />
      <DomainForm store={store.id} rows={rows.data} />
    </div>
  );
}

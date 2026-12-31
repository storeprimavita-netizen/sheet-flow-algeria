import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { PageHeader } from "@/components/page-header";
import { ButtonLink } from "@/components/button-link";
import { Empty } from "@/components/empty";
import { createClient } from "@/lib/supabase/server";
import { environmentMetaDestination, metaDestination } from "@/lib/integrations/meta-outbox";
import { createAdminClient } from "@/lib/supabase/admin";
import { trackingEncryptionReady } from "@/lib/integrations/tracking-credentials";

import { requireStoreAdmin } from "../_lib/data";
import { TrackingSettingsForm } from "./settings-form";
import { ClarityForm } from "./clarity-form";

type Props = { searchParams: Promise<{ store?: string | string[] }> };

export default async function TrackingSettings({ searchParams }: Props) {
  const { workspaceId } = await requireStoreAdmin();
  const t = await getTranslations("metaSettings");
  const db = await createClient();
  const stores = await db.from("stores").select("id,name")
    .eq("workspace_id", workspaceId).order("name").order("id").throwOnError();
  const requested = (await searchParams).store;
  if (requested !== undefined && !z.uuid().safeParse(requested).success) notFound();
  const store = requested ? stores.data.find(row => row.id === requested) : stores.data[0];
  if (requested && !store) notFound();
  if (!store) {
    return <Empty><p>{t("empty")}</p><ButtonLink href="/app/store">{t("stores")}</ButtonLink></Empty>;
  }
  const { data } = await db.from("store_meta_configs")
    .select("dataset_id,graph_version,purchase_trigger,enabled,lifecycle,has_token,has_test_code,updated_at")
    .eq("workspace_id", workspaceId).eq("store_id", store.id).maybeSingle().throwOnError();

  const analytics = await db.from("store_analytics_configs").select("clarity_project_id,updated_at")
    .eq("workspace_id", workspaceId).eq("store_id", store.id).maybeSingle().throwOnError();

  let fallback = null;
  if (!data) {
    try {
      fallback = environmentMetaDestination(workspaceId, store.id);
    } catch {
      // An administrator can replace invalid deployment configuration with a validated store row.
    }
  }
  let credentialsReadable = false;
  const enabled = data?.enabled ?? fallback?.enabled ?? false;
  if (enabled) {
    try {
      // The page already established active admin membership and persisted store ownership.
      credentialsReadable = !!(await metaDestination(await createAdminClient(), workspaceId, store.id));
    } catch {
      credentialsReadable = false;
    }
  }
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("purpose")} />
      {stores.data.length > 1 && (
        <nav aria-label={t("stores")} className="flex flex-wrap gap-3 text-sm">
          {stores.data.map(candidate => (
            <Link key={candidate.id} aria-current={candidate.id === store.id ? "page" : undefined}
              href={"/app/store/tracking?store=" + candidate.id}>
              {candidate.name}
            </Link>
          ))}
        </nav>
      )}
      <section className="space-y-2 text-sm">
        <h2 className="font-medium">{store.name}</h2>
        <p className="text-muted-foreground">{data ? t("databaseSource") : fallback ? t("environmentSource") : t("unconfigured")}</p>
        <p className="text-muted-foreground">{t("consent")}</p>
        {enabled && <p role="status" className="text-muted-foreground">{credentialsReadable ? t("backendReadable") : t("backendUnreadable")}</p>}
        <p className="text-muted-foreground">{t("value")}</p>
      </section>
      {!trackingEncryptionReady() && (
        <p role="status" className="rounded-lg border border-border p-4 text-sm">{t("keyMissing")}</p>
      )}
      <TrackingSettingsForm key={store.id} view={{
        storeId: store.id,
        datasetId: data?.dataset_id ?? fallback?.datasetId ?? "",
        version: data?.graph_version ?? fallback?.graphVersion ?? "",
        enabled: data?.enabled ?? fallback?.enabled ?? false,
        lifecycle: data?.lifecycle ?? fallback?.lifecycle ?? true,
        trigger: data?.purchase_trigger ?? fallback?.purchaseTrigger ?? "submit",
        hasToken: data?.has_token ?? !!fallback?.accessToken,
        hasCode: data?.has_test_code ?? false,
        updatedAt: data?.updated_at ?? null,
      }} />
      <ClarityForm key={"clarity:" + store.id} storeId={store.id}
        projectId={analytics.data?.clarity_project_id ?? null} updatedAt={analytics.data?.updated_at ?? null} />
      <ButtonLink href={"/app/store/tracking/events?store=" + store.id}>{t("events")}</ButtonLink>
    </div>
  );
}

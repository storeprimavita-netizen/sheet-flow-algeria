import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

import { ButtonLink } from "@/components/button-link";
import { Empty } from "@/components/empty";
import { PageHeader } from "@/components/page-header";
import { publicSettingsSchema } from "@/lib/store/settings";

import { SettingsForm } from "../_components/settings-form";
import { getStore, requireStoreAdmin } from "../_lib/data";

export default async function StoreSettingsPage({ searchParams }: { searchParams: Promise<Record<string,string|string[]|undefined>> }) {
  const { workspaceId } = await requireStoreAdmin();
  const selected=z.object({store:z.uuid().optional()}).safeParse(await searchParams);
  if(!selected.success) notFound();
  const t = await getTranslations("store.admin");
  const protection = await getTranslations("protection");
  let store;
  if(selected.data.store) {
    const db=await createClient();
    const result=await db.from("stores").select("*").eq("workspace_id",workspaceId).eq("id",selected.data.store).maybeSingle();
    if(result.error) throw Error("Store settings unavailable");
    if(!result.data) notFound();
    store=result.data;
  } else store=await getStore();
  const parsed = store ? publicSettingsSchema.safeParse(store.settings) : null;
  return (
    <div className="space-y-6">
      <div>
        <PageHeader title={t("settings.title")} subtitle={t("settings.purpose")}>{store && <><ButtonLink href={`/app/store/settings/domains?store=${store.id}`} variant="outline">{t("domains.title")}</ButtonLink><ButtonLink href={`/app/store/settings/protection?store=${store.id}`} variant="outline">{protection("title")}</ButtonLink></>}</PageHeader>
      </div>
      {!store ? (
        <Empty>
          <p className="mb-3">{t("settings.noStore")}</p>
          <ButtonLink href="/app/store">{t("settings.goHub")}</ButtonLink>
        </Empty>
      ) : (
        <SettingsForm key={store.id} store={{ id: store.id, name: store.name, slug: store.slug, status: store.status, settings: parsed?.success ? parsed.data : {} }} />
      )}
    </div>
  );
}

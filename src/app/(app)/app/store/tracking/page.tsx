import {getTranslations} from "next-intl/server";
import Link from "next/link";
import {notFound} from "next/navigation";
import {PageHeader} from "@/components/page-header";
import {ButtonLink} from "@/components/button-link";
import {Empty} from "@/components/empty";
import {createClient} from "@/lib/supabase/server";
import {environmentMetaDestination} from "@/lib/integrations/meta-outbox";
import {requireStoreAdmin} from "../_lib/data";
import {TrackingSettingsForm} from "./settings-form";

export default async function TrackingSettings({searchParams}:{searchParams:Promise<{store?:string}>}) {
  const {workspaceId}=await requireStoreAdmin();
  const t=await getTranslations("metaSettings");
  const db=await createClient();
  const stores=await db.from("stores").select("id,name").eq("workspace_id",workspaceId).order("name").order("id").throwOnError();
  const requested=(await searchParams).store;
  const store=requested?stores.data.find(row=>row.id===requested):stores.data[0];
  if(requested&&!store) notFound();
  if(!store) return <Empty><p>{t("empty")}</p><ButtonLink href="/app/store">{t("stores")}</ButtonLink></Empty>;
  const {data}=await db.from("store_meta_configs").select("dataset_id,graph_version,purchase_trigger,enabled,lifecycle,has_token,has_test_code,updated_at")
    .eq("workspace_id",workspaceId).eq("store_id",store.id).maybeSingle().throwOnError();
  let fallback=null;
  if(!data) {
    try {fallback=environmentMetaDestination(workspaceId,store.id);} catch { /* The admin can replace invalid environment settings. */ }
  }
  return <div className="space-y-6">
    <PageHeader title={t("title")} subtitle={store.name}/>
    {stores.data.length>1 && <nav aria-label={t("stores")} className="flex flex-wrap gap-3">
      {stores.data.map(s=><Link key={s.id} aria-current={s.id===store.id?"page":undefined} href={"/app/store/tracking?store="+s.id}>{s.name}</Link>)}
    </nav>}
    <TrackingSettingsForm key={store.id} view={{storeId:store.id,datasetId:data?.dataset_id??fallback?.datasetId??"",
      version:data?.graph_version??fallback?.graphVersion??"",enabled:data?.enabled??fallback?.enabled??false,
      lifecycle:data?.lifecycle??fallback?.lifecycle??true,trigger:data?.purchase_trigger??fallback?.purchaseTrigger??"submit",
      hasToken:data?.has_token??!!fallback?.accessToken,hasCode:data?.has_test_code??false,updatedAt:data?.updated_at??null}}/>
    <ButtonLink href={"/app/store/tracking/events?store="+store.id}>{t("events")}</ButtonLink>
  </div>;
}

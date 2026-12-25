import "server-only";
import {z} from "zod";
import {getUser,requireAdminProfile} from "@/lib/rbac";
import {createAdminClient} from "@/lib/supabase/admin";
import {environmentMetaDestination} from "./meta-outbox";
import {openTrackingSecrets,sealTrackingSecrets} from "./tracking-credentials";

export const metaSettingsInput=z.object({
  storeId:z.uuid(),datasetId:z.string().regex(/^\d{1,32}$/),graphVersion:z.string().regex(/^v\d{1,3}\.\d+$/),
  enabled:z.boolean(),purchaseTrigger:z.enum(["submit","confirmed"]),lifecycle:z.boolean(),
  accessToken:z.string().regex(/^[!-~]{0,4096}$/),testEventCode:z.string().regex(/^[\w-]{0,100}$/),
  clearTestCode:z.boolean(),updatedAt:z.string().max(64).nullable(),
}).strict();

/** No caller-provided workspace, no caller-provided principal, no secret-bearing result. */
export async function saveMetaSettings(input:unknown):Promise<"saved"|"invalid"|"conflict"|"unavailable"> {
  const {workspaceId}=await requireAdminProfile();
  const user=await getUser();
  if(!user) return "unavailable";
  const result=metaSettingsInput.safeParse(input);
  if(!result.success) return "invalid";
  const x=result.data;
  try {
    const db=await createAdminClient();
    const store=await db.from("stores").select("id").eq("workspace_id",workspaceId).eq("id",x.storeId).maybeSingle().throwOnError();
    if(!store.data) return "invalid";
    const {data:old}=await db.from("store_meta_configs").select("updated_at,dataset_id,key_version,secret,has_test_code")
      .eq("workspace_id",workspaceId).eq("store_id",x.storeId).maybeSingle().throwOnError();
    if((old?.updated_at??null)!==x.updatedAt) return "conflict";
    const scope={workspaceId,storeId:x.storeId,datasetId:x.datasetId};
    const same=old?.dataset_id===x.datasetId;
    let secret=same?old?.secret??null:null;
    let version=same?old?.key_version??null:null;
    let hasCode=same && !!old?.has_test_code;
    const credentialsChanged=!!x.accessToken || !!x.testEventCode || x.clearTestCode;
    if(credentialsChanged || (x.enabled && (!secret || version!==process.env.TRACKING_ENCRYPTION_ACTIVE_VERSION))) {
      const prior=secret && version && (!x.accessToken || (hasCode&&!x.clearTestCode&&!x.testEventCode))
        ? openTrackingSecrets(scope,version,secret) : undefined;
      const fallback=!old&&!x.accessToken?environmentMetaDestination(workspaceId,x.storeId):null;
      const token=x.accessToken || prior?.accessToken || (fallback?.datasetId===x.datasetId?fallback.accessToken:undefined);
      const code=x.clearTestCode?undefined:x.testEventCode || prior?.testEventCode;
      if(!token) return "invalid";
      const sealed=sealTrackingSecrets(scope,{accessToken:token,testEventCode:code});
      secret=sealed.secret;version=sealed.version;hasCode=!!code;
    }
    const values={dataset_id:x.datasetId,graph_version:x.graphVersion,enabled:x.enabled,purchase_trigger:x.purchaseTrigger,
      lifecycle:x.lifecycle,secret,key_version:version,has_test_code:hasCode,updated_by:user.id};
    if(old) {
      const saved=await db.from("store_meta_configs").update(values)
        .eq("store_id",x.storeId).eq("workspace_id",workspaceId).eq("updated_at",old.updated_at).select("store_id").maybeSingle().throwOnError();
      return saved.data?"saved":"conflict";
    }
    const saved=await db.from("store_meta_configs").insert({...values,workspace_id:workspaceId,store_id:x.storeId});
    return saved.error?.code==="23505"?"conflict":saved.error?"unavailable":"saved";
  } catch { return "unavailable"; }
}

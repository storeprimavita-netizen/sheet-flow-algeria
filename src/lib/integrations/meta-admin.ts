import "server-only";

import { z } from "zod";
import { getUser, requireAdminProfile } from "@/lib/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { environmentMetaDestination } from "./meta-outbox";
import { openTrackingSecrets, sealTrackingSecrets } from "./tracking-credentials";

export const metaSettingsInput = z.object({
  storeId: z.uuid(),
  datasetId: z.string().regex(/^\d{1,32}$/),
  graphVersion: z.string().max(20).regex(/^v\d{1,3}\.\d+$/),
  enabled: z.boolean(),
  purchaseTrigger: z.enum(["submit", "confirmed"]),
  lifecycle: z.boolean(),
  accessToken: z.string().regex(/^[!-~]{0,4096}$/),
  testEventCode: z.string().regex(/^[\w-]{0,100}$/),
  clearTestCode: z.boolean(),
  updatedAt: z.iso.datetime({ offset: true }).max(64).nullable(),
}).strict();

/** Derive the workspace and principal from the authenticated administrator. */
export async function saveMetaSettings(input: unknown): Promise<"saved" | "invalid" | "conflict" | "unavailable"> {
  const { workspaceId } = await requireAdminProfile();
  const user = await getUser();
  if (!user) return "unavailable";
  const parsed = metaSettingsInput.safeParse(input);
  if (!parsed.success) return "invalid";
  const value = parsed.data;
  try {
    const db = await createAdminClient();
    const store = await db.from("stores").select("id")
      .eq("workspace_id", workspaceId).eq("id", value.storeId).maybeSingle().throwOnError();
    if (!store.data) return "invalid";
    const { data: previous } = await db.from("store_meta_configs")
      .select("updated_at,dataset_id,key_version,secret,has_test_code")
      .eq("workspace_id", workspaceId).eq("store_id", value.storeId).maybeSingle().throwOnError();
    if ((previous?.updated_at ?? null) !== value.updatedAt) return "conflict";

    const scope = { workspaceId, storeId: value.storeId, datasetId: value.datasetId };
    const sameDataset = previous?.dataset_id === value.datasetId;
    let secret = sameDataset ? previous?.secret ?? null : null;
    let version = sameDataset ? previous?.key_version ?? null : null;
    let hasCode = sameDataset && !!previous?.has_test_code;
    const credentialsChanged = !!value.accessToken || !!value.testEventCode || value.clearTestCode;
    const needsEncryption = value.enabled && (!secret || version !== process.env.TRACKING_ENCRYPTION_ACTIVE_VERSION);
    if (credentialsChanged || needsEncryption) {
      const retainExisting = !value.accessToken || (hasCode && !value.clearTestCode && !value.testEventCode);
      const prior = secret && version && retainExisting ? openTrackingSecrets(scope, version, secret) : undefined;
      const fallback = !previous && !value.accessToken ? environmentMetaDestination(workspaceId, value.storeId) : null;
      const fallbackToken = fallback?.datasetId === value.datasetId ? fallback.accessToken : undefined;
      const token = value.accessToken || prior?.accessToken || fallbackToken;
      const code = value.clearTestCode ? undefined : value.testEventCode || prior?.testEventCode;
      if (!token) return "invalid";
      const sealed = sealTrackingSecrets(scope, { accessToken: token, testEventCode: code });
      secret = sealed.secret;
      version = sealed.version;
      hasCode = !!code;
    }
    const values = {
      dataset_id: value.datasetId,
      graph_version: value.graphVersion,
      enabled: value.enabled,
      purchase_trigger: value.purchaseTrigger,
      lifecycle: value.lifecycle,
      secret,
      key_version: version,
      has_test_code: hasCode,
      updated_by: user.id,
    };
    if (previous) {
      const saved = await db.from("store_meta_configs").update(values)
        .eq("store_id", value.storeId).eq("workspace_id", workspaceId).eq("updated_at", previous.updated_at)
        .select("store_id").maybeSingle().throwOnError();
      return saved.data ? "saved" : "conflict";
    }
    const saved = await db.from("store_meta_configs").insert({ ...values, workspace_id: workspaceId, store_id: value.storeId });
    if (saved.error?.code === "23505") return "conflict";
    return saved.error ? "unavailable" : "saved";
  } catch {
    return "unavailable";
  }
}

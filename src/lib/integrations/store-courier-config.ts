import "server-only";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { sealCourierCredentials, openCourierCredentials } from "./courier-credentials";

const inputSchema = z.object({
  storeId: z.string().uuid(), courier: z.string().regex(/^[a-z0-9_-]{2,60}$/),
  credentials: z.record(z.string(), z.string().min(1)),
});

/** No credentials or ciphertext are returned to an action caller. */
export async function saveStoreCourierCredentials(input: unknown): Promise<void> {
  const parsed = inputSchema.parse(input);
  const { workspaceId } = await requireAdminProfile();
  const admin = await createAdminClient();
  const { data: store, error } = await admin.from("stores").select("id")
    .eq("id", parsed.storeId).eq("workspace_id", workspaceId).single();
  if (error || !store) throw new Error("Store not found in workspace");
  const version = process.env.COURIER_ENCRYPTION_ACTIVE_VERSION;
  if (!version) throw new Error("Courier encryption key version unavailable");
  const scope = `${workspaceId}/${store.id}/${parsed.courier}`;
  const ciphertext = sealCourierCredentials(parsed.credentials, scope, version);
  const { error: writeError } = await admin.from("store_courier_credentials").upsert({
    workspace_id: workspaceId, store_id: store.id, courier_key: parsed.courier,
    ciphertext, key_version: version,
  }, { onConflict: "workspace_id,store_id,courier_key" });
  if (writeError) throw new Error("Courier configuration could not be saved");
}

/** Resolve from persisted order ownership; a caller cannot choose another store's config. */
export async function credentialsForOrder(orderId: string, courier: string): Promise<Record<string, string>> {
  z.string().uuid().parse(orderId);
  z.string().regex(/^[a-z0-9_-]{2,60}$/).parse(courier);
  const { workspaceId } = await requireAdminProfile();
  const admin = await createAdminClient();
  const { data: order, error } = await admin.from("orders").select("store_id")
    .eq("workspace_id", workspaceId).eq("id", orderId).single();
  if (error || !order?.store_id) throw new Error("Order requires explicit store ownership");
  const { data: config, error: readError } = await admin.from("store_courier_credentials")
    .select("ciphertext,key_version").eq("workspace_id", workspaceId)
    .eq("store_id", order.store_id).eq("courier_key", courier).single();
  if (readError || !config) throw new Error("Store courier configuration unavailable");
  return openCourierCredentials(config.ciphertext, `${workspaceId}/${order.store_id}/${courier}`, config.key_version);
}

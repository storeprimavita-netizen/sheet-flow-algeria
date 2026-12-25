import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";
import { metaPayloadSchema, sendMetaEvent } from "./meta-capi";
import {openTrackingSecrets} from "./tracking-credentials";

type Db = SupabaseClient<Database>;
const destinationSchema = z.object({
  workspaceId: z.string().uuid(),
  storeId: z.string().uuid(),
  datasetId: z.string().regex(/^[0-9]{1,32}$/),
  graphVersion: z.string().regex(/^v[0-9]+\.[0-9]+$/),
  accessToken: z.string().min(1).max(4096),
  enabled: z.boolean(),
  purchaseTrigger: z.enum(["submit", "confirmed"]).default("submit"),
  lifecycle: z.boolean().default(true),
}).strict();

export function environmentMetaDestination(workspaceId: string, storeId: string) {
  const raw = process.env.META_TRACKING_DESTINATIONS;
  if (!raw) return null;
  let entries: unknown;
  try { entries = JSON.parse(raw); } catch { throw new Error("Invalid tracking configuration"); }
  const map = z.record(z.string(), z.unknown()).safeParse(entries);
  if (!map.success) throw new Error("Invalid tracking configuration");
  const entry = map.data[storeId];
  if (entry === undefined) return null;
  const result = destinationSchema.safeParse(entry);
  if (!result.success || result.data.storeId !== storeId || result.data.workspaceId !== workspaceId)
    throw new Error("Invalid tracking destination scope");
  return result.data;
}

export async function metaDestination(db:Db, workspaceId:string, storeId:string) {
  const {data,error}=await db.from("store_meta_configs").select("dataset_id,graph_version,enabled,purchase_trigger,lifecycle,key_version,secret")
    .eq("workspace_id",workspaceId).eq("store_id",storeId).maybeSingle();
  if(error) throw Error("Tracking configuration unavailable");
  if(!data) return environmentMetaDestination(workspaceId,storeId);
  if(!data.enabled) return null;
  if(!data.key_version || !data.secret) throw Error("Tracking credential unavailable");
  const {accessToken}=openTrackingSecrets({workspaceId,storeId,datasetId:data.dataset_id},data.key_version,data.secret);
  return destinationSchema.parse({workspaceId,storeId,datasetId:data.dataset_id,graphVersion:data.graph_version,
    purchaseTrigger:data.purchase_trigger,lifecycle:data.lifecycle,enabled:true,accessToken});
}

export async function publicDatasetId(db:Db,workspaceId: string, storeId: string) {
  const config = await metaDestination(db,workspaceId, storeId);
  return config?.enabled ? config.datasetId : null;
}

export async function browserTrackingEnabled(db:Db,workspaceId: string, storeId: string) {
  if (process.env.VERCEL_ENV !== "production" || process.env.VERCEL !== "1") return false;
  try { return !!(await publicDatasetId(db,workspaceId,storeId)); } catch { return false; }
}

/** Trusted producers supply the saved order identity, authoritative value and recorded consent. */
export async function enqueueMetaEvent(db: Db, input: {
  workspaceId: string; storeId: string; orderId: string | null; consent: boolean; payload: unknown;
}): Promise<"queued" | "skipped"> {
  if (!input.consent) return "skipped";
  const config = await metaDestination(db,input.workspaceId, input.storeId);
  if (!config?.enabled) return "skipped";
  const parsed = metaPayloadSchema.safeParse(input.payload);
  if (!parsed.success) throw new Error("Invalid tracking event");
  const payload = parsed.data;
  const { error } = await db.from("tracking_events").upsert({
    workspace_id: input.workspaceId, store_id: input.storeId, order_id: input.orderId,
    dataset_id: config.datasetId, event_id: payload.event_id, event_name: payload.event_name,
    event_time: new Date(payload.event_time * 1000).toISOString(), consent: true, payload,
  }, { onConflict: "store_id,event_id,event_name", ignoreDuplicates: true });
  if (error) throw new Error("Tracking enqueue failed");
  return "queued";
}

export async function drainMetaEvents(db: Db, workspaceId?: string) {
  const totals = { claimed: 0, sent: 0, skipped: 0, expired: 0, retry: 0, failed: 0, unrecorded: 0 };
  // A preview sharing a database must never consume production events.
  if (process.env.VERCEL_ENV !== "production") return totals;
  const batch = await db.rpc("claim_meta_events", { p_limit: 10, ...(workspaceId ? { p_workspace: workspaceId } : {}) });
  if (batch.error) throw new Error("Tracking claim failed");
  totals.claimed = batch.data.length;
  await Promise.all(batch.data.map(async row => {
    let outcome: Awaited<ReturnType<typeof sendMetaEvent>> = "retry";
    try {
      const config = await metaDestination(db,row.workspace_id, row.store_id);
      outcome = config?.enabled && config.datasetId === row.dataset_id
        ? await sendMetaEvent(config, { storeId: row.store_id, consent: row.consent, payload: row.payload })
        : "skipped";
    } catch { /* Preserve the immutable event and use the durable retry schedule. */ }
    if (!row.lease) { totals.unrecorded++; return; }
    const result = await db.rpc("finish_meta_event", { p_id: row.id, p_lease: row.lease, p_result: outcome });
    if (result.error || !result.data) totals.unrecorded++;
    else totals[outcome]++;
  }));
  return totals;
}

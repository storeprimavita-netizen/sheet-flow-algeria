import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";

const destination = z.object({ workspaceId: z.string().uuid(), url: z.string().url(), token: z.string().min(1).max(4096).regex(/^[^\r\n]+$/).optional() });
type Alert = Database["public"]["Tables"]["dispatch_alerts"]["Row"];

async function deliver(alert: Alert): Promise<{ delivered: boolean; status?: number; error?: "config" | "http" | "transport" }> {
  let target: z.infer<typeof destination>;
  try {
    const config = z.record(z.string(), z.unknown()).parse(JSON.parse(process.env.DISPATCH_ALERT_DESTINATIONS ?? "{}"));
    target = destination.parse(config[alert.destination_key]);
    if (target.workspaceId !== alert.workspace_id) return { delivered: false, error: "config" };
    const url = new URL(target.url);
    const localTest = process.env.NODE_ENV === "test" && url.protocol === "http:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if ((!localTest && url.protocol !== "https:") || url.username || url.password || url.hash) {
      return { delivered: false, error: "config" };
    }
  } catch { return { delivered: false, error: "config" }; }
  try {
    const response = await fetch(target.url, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json", Accept: "application/json",
        "Idempotency-Key": alert.id, ...(target.token ? { Authorization: `Bearer ${target.token}` } : {}) },
      // Operational identifiers only: no recipient/order contents, credentials or ciphertext.
      body: JSON.stringify({ alertId: alert.id, operationId: alert.operation_id,
        workspaceId: alert.workspace_id, orderId: alert.order_id, kind: alert.kind,
        claimState: alert.claim_state, createdAt: alert.created_at }),
    });
    await response.body?.cancel(); // Response content is never persisted or logged.
    return response.ok ? { delivered: true, status: response.status } : { delivered: false, status: response.status, error: "http" };
  } catch { return { delivered: false, error: "transport" }; }
}

/** DB outbox retries notifications only. Dispatch claims are never retried/released. */
export async function runDispatchMonitor(admin: SupabaseClient<Database>) {
  const queued = await admin.rpc("enqueue_dispatch_alerts");
  if (queued.error) throw new Error("Dispatch alert detection failed");
  const leased = await admin.rpc("claim_dispatch_alerts", { p_limit: 20, p_lease_seconds: 30 });
  if (leased.error) throw new Error("Dispatch notification leasing failed");
  const results = await Promise.allSettled((leased.data ?? []).map(async (alert) => {
    const outcome = await deliver(alert);
    const finished = await admin.rpc("finish_dispatch_alert", {
      p_alert_id: alert.id, p_lease_token: alert.lease_token!, p_delivered: outcome.delivered,
      p_response_status: outcome.status, p_error_code: outcome.error,
    });
    if (finished.error) throw new Error("Dispatch notification result could not be recorded");
    return finished.data ? (outcome.delivered ? "delivered" : "failed") : "leaseLost";
  }));
  return {
    queued: queued.data ?? 0, leased: leased.data?.length ?? 0,
    delivered: results.filter((r) => r.status === "fulfilled" && r.value === "delivered").length,
    failed: results.filter((r) => r.status === "fulfilled" && r.value === "failed").length,
    leaseLost: results.filter((r) => r.status === "fulfilled" && r.value === "leaseLost").length,
    unrecorded: results.filter((r) => r.status === "rejected").length,
  };
}

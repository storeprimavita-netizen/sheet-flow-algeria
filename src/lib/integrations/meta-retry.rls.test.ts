import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { otherWorkspaceAdmin } from "./carrier-test-fixtures";

const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;
describe.skipIf(!url || !service || !anon || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("bounded administrator Meta event retry", () => {
  let db: SupabaseClient<Database>;
  let owner: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  let foreign: typeof owner;
  let agent: typeof owner;
  let store: string;

  beforeAll(async () => {
    db = createClient<Database>(url!, service!, { auth: { persistSession: false } });
    owner = await otherWorkspaceAdmin(db, url!, anon!);
    foreign = await otherWorkspaceAdmin(db, url!, anon!);
    agent = await otherWorkspaceAdmin(db, url!, anon!);
    expect((await db.from("profiles").update({ role: "confirmation_agent" }).eq("workspace_id", agent.workspaceId)).error).toBeNull();
    const result = await db.from("stores").insert({ workspace_id: owner.workspaceId, slug: "retry-" + crypto.randomUUID().slice(0, 12), name: "Synthetic retry" }).select("id").single();
    expect(result.error).toBeNull();
    store = result.data!.id;
  });
  afterEach(async () => {
    expect((await db.from("tracking_events").delete().eq("workspace_id", owner.workspaceId)).error).toBeNull();
    expect((await db.from("store_meta_configs").delete().eq("workspace_id", owner.workspaceId)).error).toBeNull();
  });
  afterAll(async () => {
    if (agent) await agent.dispose();
    if (foreign) await foreign.dispose();
    if (owner) await owner.dispose();
  });

  async function fixture(change: { status?: string; attempts?: number; age?: number; firstAge?: number } = {}) {
    const id = crypto.randomUUID();
    const second = Math.floor(Date.now() / 1000) - (change.age ?? 0);
    const result = await db.from("tracking_events").insert({
      workspace_id: owner.workspaceId, store_id: store, dataset_id: "123",
      event_name: "ViewContent", event_id: id, event_time: new Date(second * 1000).toISOString(),
      consent: true, status: change.status ?? "failed", attempts: change.attempts ?? 1,
      first_attempt_at: new Date(Date.now() - (change.firstAge ?? 0) * 1000).toISOString(),
      payload: { event_name: "ViewContent", event_id: id, event_time: second, action_source: "website",
        event_source_url: "https://example.invalid/product", user_data: { external_id: ["a".repeat(64)] } },
    }).select("*").single();
    expect(result.error).toBeNull();
    return result.data!;
  }

  test("preserves identity and delivery budget, audits the actor and rejects a stale second request", async () => {
    const row = await fixture();
    const args = { p_event: row.id, p_expected: row.updated_at };
    const changed = await owner.client.rpc("retry_meta_event", args);
    expect(changed.error).toBeNull();
    expect(changed.data).toBe(true);
    expect((await owner.client.rpc("retry_meta_event", args)).data).toBe(false);
    const after = await db.from("tracking_events").select("*").eq("id", row.id).single().throwOnError();
    expect(after.data).toMatchObject({ status: "pending", attempts: row.attempts, event_id: row.event_id,
      event_time: row.event_time, payload: row.payload, dataset_id: row.dataset_id, first_attempt_at: row.first_attempt_at });
    const history = await db.from("audit_log").select("actor,new_row").eq("workspace_id", owner.workspaceId).eq("row_id", row.id).throwOnError();
    expect(history.data).toHaveLength(1);
    expect(history.data![0].actor).toBeTruthy();
    expect(history.data![0].new_row).toMatchObject({ manual_retry: true, attempts: 1, status: "pending" });
  });

  test("refuses other workspaces, agents, anonymous callers and missing expected snapshots", async () => {
    const row = await fixture();
    const args = { p_event: row.id, p_expected: row.updated_at };
    expect((await foreign.client.rpc("retry_meta_event", args)).data).toBe(false);
    expect((await agent.client.rpc("retry_meta_event", args)).error?.code).toBe("42501");
    expect((await createClient<Database>(url!, anon!).rpc("retry_meta_event", args)).error).toBeTruthy();
    expect((await owner.client.rpc("retry_meta_event", { ...args, p_expected: new Date(0).toISOString() })).data).toBe(false);
    expect((await db.from("tracking_events").select("status").eq("id", row.id).single()).data?.status).toBe("failed");
  });

  test("never revives sent, leased, expired, exhausted or old uncertain outcomes", async () => {
    const cases = [
      { status: "sent" }, { status: "sending" }, { status: "pending" }, { status: "skipped" },
      { status: "expired" }, { attempts: 10 }, { age: 8 * 86400 }, { firstAge: 48 * 3600 },
    ];
    for (const options of cases) {
      const row = await fixture(options);
      const result = await owner.client.rpc("retry_meta_event", { p_event: row.id, p_expected: row.updated_at });
      expect(result.error).toBeNull();
      expect(result.data).toBe(false);
      expect((await db.from("tracking_events").select("status,attempts").eq("id", row.id).single()).data)
        .toEqual({ status: row.status, attempts: row.attempts });
    }
  });

  test("concurrent administrators can queue only one retry", async () => {
    const row = await fixture();
    const results = await Promise.all([owner.client, owner.client].map(client =>
      client.rpc("retry_meta_event", { p_event: row.id, p_expected: row.updated_at })));
    expect(results.map(result => result.error)).toEqual([null, null]);
    expect(results.map(result => result.data).sort()).toEqual([false, true]);
  });

  test("attempt history survives reclaim and restart without accepting a stale acknowledgement", async () => {
    const row = await fixture();
    const requeue = async () => {
      const current = await db.from("tracking_events").select("updated_at").eq("id", row.id).single().throwOnError();
      expect((await owner.client.rpc("retry_meta_event", { p_event: row.id, p_expected: current.data.updated_at })).data).toBe(true);
    };
    const claim = async () => {
      const result = await db.rpc("claim_meta_events", { p_workspace: owner.workspaceId, p_limit: 1 });
      expect(result.error).toBeNull();
      expect(result.data).toHaveLength(1);
      return result.data![0];
    };
    await requeue();
    const failed = await claim();
    expect((await db.rpc("finish_meta_event", { p_id: row.id, p_lease: failed.lease!, p_result: "failed" })).data).toBe(true);
    await requeue();
    const interrupted = await claim();
    await db.from("tracking_events").update({ lease_until: new Date(0).toISOString() }).eq("id", row.id).throwOnError();
    const restarted = createClient<Database>(url!, service!, { auth: { persistSession: false } });
    const reclaimed = await restarted.rpc("claim_meta_events", { p_workspace: owner.workspaceId, p_limit: 1 }).throwOnError();
    expect(reclaimed.data).toHaveLength(1);
    expect((await db.rpc("finish_meta_event", { p_id: row.id, p_lease: interrupted.lease!, p_result: "sent" })).data).toBe(false);
    expect((await restarted.rpc("finish_meta_event", { p_id: row.id, p_lease: reclaimed.data![0].lease!, p_result: "sent" })).data).toBe(true);
    const history = await owner.client.from("tracking_event_deliveries").select("attempt,outcome,finished_at")
      .eq("event_id", row.id).order("attempt").throwOnError();
    expect(history.data?.map(attempt => attempt.outcome)).toEqual(["failed", "unknown", "sent"]);
    expect(history.data?.map(attempt => attempt.attempt)).toEqual([2, 3, 4]);
    expect(history.data?.every(attempt => attempt.finished_at !== null)).toBe(true);
    expect((await foreign.client.from("tracking_event_deliveries").select("*").eq("event_id", row.id)).data).toEqual([]);
    expect((await agent.client.from("tracking_event_deliveries").select("*").eq("event_id", row.id)).data).toEqual([]);
    expect((await owner.client.from("tracking_event_deliveries").delete().eq("event_id", row.id)).error).toBeTruthy();
  });

  test("disabled store configuration cannot be bypassed by a direct retry call", async () => {
    const row = await fixture();
    expect((await db.from("store_meta_configs").insert({ store_id: store, workspace_id: owner.workspaceId,
      dataset_id: "123", graph_version: "v25.0", purchase_trigger: "submit", enabled: false })).error).toBeNull();
    expect((await owner.client.rpc("retry_meta_event", { p_event: row.id, p_expected: row.updated_at })).data).toBe(false);
  });
});

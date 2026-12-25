import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { otherWorkspaceAdmin } from "./carrier-test-fixtures";
vi.mock("server-only", () => ({}));
import { runDispatchMonitor } from "./dispatch-monitor";

const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;

describe.skipIf(!url || !service || !anon || !/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url))("dispatch alerts (actual DB and authorized local HTTP receiver)", () => {
  let db: SupabaseClient<Database>; let server: Server; let base: string; let ws: string; let store: string;
  let identity: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  let mode: "success" | "fail-first" | "fail-primary" | "drop-once";
  const receipts: { key: string; path: string; body: Record<string, unknown>; authorized: boolean }[] = [];
  const accepted = new Set<string>();
  const fixture = async (uncertain = false) => {
    const row = await db.from("orders").insert({ workspace_id: ws, store_id: store, quantity: 1, confirmation_status: "confirmed" }).select("id").single();
    expect(row.error).toBeNull();
    const claim = await db.rpc("acquire_shipment_dispatch", { p_workspace_id: ws, p_order_id: row.data!.id,
      p_carrier: "dzship", p_courier_key: "sandbox", p_store_id: store });
    expect(claim.error).toBeNull(); expect(claim.data).toBeTruthy();
    if (uncertain) expect((await db.rpc("mark_dispatch_uncertain", { p_workspace_id: ws, p_order_id: row.data!.id, p_operation_id: claim.data! })).error).toBeNull();
    expect((await db.from("shipment_dispatch_claims").update({ created_at: new Date(Date.now()-10000).toISOString() }).eq("order_id", row.data!.id)).error).toBeNull();
    return { order: row.data!.id, operation: claim.data! };
  };
  const due = async () => {
    expect((await db.from("dispatch_alerts").update({ next_attempt_at: new Date(Date.now()-1000).toISOString() }).eq("workspace_id", ws).eq("status", "pending")).error).toBeNull();
  };
  const rows = async () => (await db.from("dispatch_alerts").select("*").eq("workspace_id", ws).order("created_at")).data!;
  const attempts = async () => (await db.from("dispatch_alert_attempts").select("*").eq("workspace_id", ws).order("attempt_number")).data!;

  beforeAll(async () => {
    db = createClient<Database>(url!, service!, { auth: { persistSession: false } });
    identity = await otherWorkspaceAdmin(db, url!, anon!); ws = identity.workspaceId;
    const created = await db.from("stores").insert({ workspace_id: ws, slug: `monitor-${crypto.randomUUID().slice(0,12)}`, name: "Synthetic monitoring store" }).select("id").single();
    expect(created.error).toBeNull(); store = created.data!.id;
    server = createServer((request, response) => {
      let body = "";
      request.on("data", (chunk) => { body += String(chunk); });
      request.on("end", () => {
        const key = String(request.headers["idempotency-key"]);
        receipts.push({ key, path: request.url!, body: JSON.parse(body) as Record<string, unknown>, authorized: request.headers.authorization === "Bearer synthetic-notification-token" });
        if ((mode === "fail-first" && receipts.length === 1) || (mode === "fail-primary" && request.url === "/primary")) {
          response.writeHead(503).end("synthetic unavailable"); return;
        }
        accepted.add(key); // Receiver honors Idempotency-Key, including an accepted/lost response.
        if (mode === "drop-once" && receipts.length === 1) { response.destroy(); return; }
        response.writeHead(202).end("accepted");
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  beforeEach(async () => {
    mode = "success"; receipts.length = 0; accepted.clear();
    vi.stubEnv("DISPATCH_ALERT_DESTINATIONS", JSON.stringify({
      primary: { workspaceId: ws, url: `${base}/primary`, token: "synthetic-notification-token" },
      escalation: { workspaceId: ws, url: `${base}/escalation`, token: "synthetic-notification-token" },
    }));
    expect((await db.from("dispatch_monitor_settings").upsert({ workspace_id: ws, enabled: true,
      destination: "primary", escalation_destination: "escalation", stale_after_seconds: 1,
      uncertain_after_seconds: 1, escalate_after_seconds: 3600, max_attempts: 3, retry_base_seconds: 60 })).error).toBeNull();
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await db.from("shipments").delete().eq("workspace_id", ws);
    await db.from("shipment_dispatch_claims").delete().eq("workspace_id", ws);
    await db.from("orders").delete().eq("workspace_id", ws);
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); });
    if (identity) await identity.dispose();
  });

  test("actual delivery is acknowledged and audited; repeated detection does not deliver duplicates", async () => {
    const claim = await fixture();
    expect(await runDispatchMonitor(db)).toMatchObject({ queued: 1, leased: 1, delivered: 1, failed: 0 });
    expect(receipts).toHaveLength(1); expect(receipts[0].authorized).toBe(true);
    expect(receipts[0].body).toMatchObject({ operationId: claim.operation, kind: "stale", claimState: "pending" });
    expect(JSON.stringify(receipts[0].body)).not.toContain("synthetic-notification-token");
    expect((await attempts())[0]).toMatchObject({ outcome: "delivered", response_status: 202, error_code: null });
    expect((await rows())[0].status).toBe("delivered");
    expect(await runDispatchMonitor(db)).toMatchObject({ queued: 0, leased: 0 });
    expect(receipts).toHaveLength(1);
  });

  test("HTTP failure is audited, waits for retry time and survives a new worker client", async () => {
    await fixture(); mode = "fail-first";
    expect(await runDispatchMonitor(db)).toMatchObject({ failed: 1 });
    expect((await attempts())[0]).toMatchObject({ outcome: "failed", response_status: 503, error_code: "http" });
    expect((await rows())[0].status).toBe("pending");
    expect(await runDispatchMonitor(db)).toMatchObject({ leased: 0 });
    await due();
    const restarted = createClient<Database>(url!, service!, { auth: { persistSession: false } });
    expect(await runDispatchMonitor(restarted)).toMatchObject({ delivered: 1 });
    expect(receipts).toHaveLength(2); expect(receipts[0].key).toBe(receipts[1].key);
    expect((await attempts()).map((row) => row.outcome)).toEqual(["failed", "delivered"]);
  });

  test("lost notification acknowledgement is retried with the same idempotency key", async () => {
    await fixture(); mode = "drop-once";
    expect(await runDispatchMonitor(db)).toMatchObject({ failed: 1 });
    expect((await attempts())[0].error_code).toBe("transport");
    await due(); expect(await runDispatchMonitor(db)).toMatchObject({ delivered: 1 });
    expect(receipts).toHaveLength(2); expect(accepted.size).toBe(1);
    expect(receipts[0].key).toBe(receipts[1].key);
  });

  test("uncertain outcomes use their own classification and escalate to the configured destination", async () => {
    await fixture(true);
    expect((await db.from("dispatch_monitor_settings").update({ escalate_after_seconds: 2 }).eq("workspace_id", ws)).error).toBeNull();
    expect(await runDispatchMonitor(db)).toMatchObject({ queued: 2, delivered: 2 });
    expect(receipts.map((row) => row.body.kind).sort()).toEqual(["escalation", "uncertain"]);
    expect(receipts.find((row) => row.body.kind === "escalation")!.path).toBe("/escalation");
    expect(await runDispatchMonitor(db)).toMatchObject({ leased: 0 });
    expect((await db.from("shipment_dispatch_claims").select("state").eq("workspace_id", ws).single()).data!.state).toBe("uncertain");
  });

  test("expired worker lease records an unknown attempt and rejects late acknowledgements", async () => {
    await fixture(); await db.rpc("enqueue_dispatch_alerts");
    const lease = await db.rpc("claim_dispatch_alerts", { p_limit: 1, p_lease_seconds: 15 });
    const abandoned = lease.data![0];
    expect((await db.from("dispatch_alerts").update({ leased_until: new Date(Date.now()-1000).toISOString() }).eq("id", abandoned.id)).error).toBeNull();
    expect(await runDispatchMonitor(db)).toMatchObject({ delivered: 1 });
    expect((await attempts()).map((row) => row.outcome)).toEqual(["unknown", "delivered"]);
    expect((await db.rpc("finish_dispatch_alert", { p_alert_id: abandoned.id, p_lease_token: abandoned.lease_token!, p_delivered: true })).data).toBe(false);
  });

  test("resolved claims cancel queued alerts and concurrent workers cannot double-deliver", async () => {
    const resolved = await fixture(); await db.rpc("enqueue_dispatch_alerts");
    expect((await db.from("shipments").insert({ workspace_id: ws, order_id: resolved.order,
      carrier: "dzship", courier_key: "sandbox", parcel_id: crypto.randomUUID() })).error).toBeNull();
    expect(await runDispatchMonitor(db)).toMatchObject({ leased: 0 });
    expect((await rows())[0].status).toBe("cancelled"); expect(receipts).toHaveLength(0);
    await fixture();
    const workers = await Promise.all([runDispatchMonitor(db), runDispatchMonitor(db)]);
    expect(workers.reduce((sum, row) => sum+row.delivered, 0)).toBe(1); expect(receipts).toHaveLength(1);
  });

  test("bounded retry exhaustion remains auditable and can still escalate", async () => {
    await fixture(); mode = "fail-primary";
    await db.from("dispatch_monitor_settings").update({ max_attempts: 1 }).eq("workspace_id", ws);
    expect(await runDispatchMonitor(db)).toMatchObject({ failed: 1 });
    expect((await rows())[0].status).toBe("failed");
    expect(await runDispatchMonitor(db)).toMatchObject({ leased: 0 });
    await db.from("dispatch_monitor_settings").update({ escalate_after_seconds: 2 }).eq("workspace_id", ws);
    expect(await runDispatchMonitor(db)).toMatchObject({ queued: 1, delivered: 1 });
    expect(receipts.map((row) => row.path)).toEqual(["/primary", "/escalation"]);
  });

  test("missing destination records a redacted configuration failure without HTTP delivery", async () => {
    await fixture(); vi.stubEnv("DISPATCH_ALERT_DESTINATIONS", "{}");
    expect(await runDispatchMonitor(db)).toMatchObject({ failed: 1 });
    expect(receipts).toHaveLength(0); expect((await attempts())[0].error_code).toBe("config");
  });

  test("a workspace cannot select a different workspace's backend destination", async () => {
    await fixture();
    vi.stubEnv("DISPATCH_ALERT_DESTINATIONS", JSON.stringify({ primary: { workspaceId: crypto.randomUUID(), url: `${base}/primary` } }));
    expect(await runDispatchMonitor(db)).toMatchObject({ failed: 1 });
    expect(receipts).toHaveLength(0); expect((await attempts())[0].error_code).toBe("config");
  });

  test("production cannot send notification credentials over loopback HTTP", async () => {
    await fixture(); vi.stubEnv("NODE_ENV", "production");
    expect(await runDispatchMonitor(db)).toMatchObject({ failed: 1 });
    expect(receipts).toHaveLength(0); expect((await attempts())[0].error_code).toBe("config");
  });

  test("notification history is admin-scoped and cannot be forged by a session client", async () => {
    await fixture(); await runDispatchMonitor(db);
    expect((await identity.client.from("dispatch_alerts").select("id").eq("workspace_id", ws)).data).toHaveLength(1);
    expect((await identity.client.from("dispatch_alert_attempts").select("id").eq("workspace_id", ws)).data).toHaveLength(1);
    const other = createClient(url!, anon!, { auth: { persistSession: false } });
    expect((await other.auth.signInWithPassword({ email: "admin@seed.mnw", password: "SeedDev!2026" })).error).toBeNull();
    for (const table of ["dispatch_monitor_settings", "dispatch_alerts", "dispatch_alert_attempts"]) {
      expect((await other.from(table).select("*").eq("workspace_id", ws)).data).toHaveLength(0);
    }
    expect((await identity.client.from("dispatch_alerts").update({ status: "delivered" }).eq("workspace_id", ws)).error?.code).toBe("42501");
    expect((await identity.client.rpc("claim_dispatch_alerts")).error?.code).toBe("42501");
    expect(JSON.stringify(await attempts())).not.toContain("synthetic-notification-token");
  });

  test("authenticated roles cannot bypass settings RLS with truncate or trigger privileges", () => {
    const sql = "select has_table_privilege('authenticated','public.dispatch_monitor_settings','TRUNCATE'),has_table_privilege('authenticated','public.dispatch_monitor_settings','TRIGGER'),has_table_privilege('authenticated','public.dispatch_monitor_settings','REFERENCES');";
    const result = execFileSync("docker", ["exec", "-i", "supabase_db_mnw-erp", "psql", "-U", "postgres", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], { input: sql, encoding: "utf8" });
    expect(result.trim()).toBe("f|f|f");
  });
});

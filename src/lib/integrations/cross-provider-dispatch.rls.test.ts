import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import type { CarrierProvider } from "./carrier-provider";
import { otherWorkspaceAdmin } from "./carrier-test-fixtures";

vi.mock("server-only", () => ({}));
const zr = vi.hoisted(() => ({ create: vi.fn(), find: vi.fn(), detail: vi.fn() }));
vi.mock("./zrexpress", async () => ({
  ...await vi.importActual<typeof import("./zrexpress")>("./zrexpress"),
  getZRCredentials: async () => ({ tenantId: "synthetic", apiKey: "synthetic" }),
  createZRParcel: zr.create, findZRParcelByExternalId: zr.find, getZRParcel: zr.detail,
}));
import { pushToZR } from "./zrexpress-push";
import { dispatchDZShipOrder } from "./dzship-dispatch";

const url = process.env.LOCAL_SUPABASE_URL;
const key = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;

describe.skipIf(!url || !key || !anon || !/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url))("shared dispatch ownership (actual local DB; simulated couriers)", () => {
  let db: SupabaseClient<Database>;
  let identity: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  let ws: string; let store: string;
  const orders: string[] = [];
  const counts = new Map<string, { zr: number; dz: number }>();
  const parcels = new Map<string, { id: string }>();
  const increment = (id: string, carrier: "zr" | "dz") => {
    const current = counts.get(id) ?? { zr: 0, dz: 0 };
    current[carrier]++; counts.set(id, current);
  };
  const provider = (create?: CarrierProvider["createParcel"]): CarrierProvider => ({
    id: "dzship:sandbox",
    capabilities: { stopDesks: false, rates: false, labels: false, cancellation: false, polling: true, webhooks: false },
    createParcel: create ?? (async (request) => {
      increment(request.reference, "dz");
      return { parcelId: `DZTEST-${request.reference}`, trackingNumber: `DZTEST-${request.reference}` };
    }),
    trackParcel: async () => [],
  });
  const order = async (legacy = false) => {
    const { data, error } = await db.from("orders").insert({
      workspace_id: ws, store_id: legacy ? null : store, confirmation_status: "confirmed",
      delivery_status: "wait_for_deposit", customer_name: "Synthetic race", customer_phone: "0551234567",
      commune: "Bab Ezzouar", address: "Synthetic street", wilaya_code: 16,
      delivery_type: "home", quantity: 1, sale_price: 1000, delivery_fee: 500,
    }).select("id").single();
    expect(error).toBeNull(); orders.push(data!.id); return data!.id;
  };

  beforeAll(async () => {
    db = createClient<Database>(url!, key!, { auth: { persistSession: false } });
    identity = await otherWorkspaceAdmin(db, url!, anon!); ws = identity.workspaceId;
    const created = await db.from("stores").insert({ workspace_id: ws, name: "Synthetic race store", slug: `race-${crypto.randomUUID().slice(0, 12)}` }).select("id").single();
    expect(created.error).toBeNull(); store = created.data!.id;
    expect((await db.from("wilaya_fees").update({ priced: true, home_fee: 500 }).eq("workspace_id", ws).eq("wilaya_code", 16)).error).toBeNull();
    const territory = crypto.randomUUID();
    expect((await db.from("zr_territories").insert([
      { id: territory, workspace_id: ws, level: "wilaya", code: 16, name: "Alger" },
      { id: crypto.randomUUID(), workspace_id: ws, level: "commune", parent_id: territory, name: "Bab Ezzouar" },
    ])).error).toBeNull();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    zr.find.mockImplementation(async (_credentials: unknown, id: string) => parcels.get(id) ?? null);
    zr.create.mockImplementation(async (_credentials: unknown, input: { externalId: string }) => {
      increment(input.externalId, "zr");
      const parcel = { id: crypto.randomUUID() }; parcels.set(input.externalId, parcel); return parcel;
    });
    zr.detail.mockResolvedValue({ trackingNumber: "SYNTHETIC-TRACK", state: null });
  });
  afterAll(async () => {
    if (!db || !identity) return;
    await db.from("zr_shipments").delete().eq("workspace_id", ws);
    await db.from("shipments").delete().eq("workspace_id", ws);
    await db.from("shipment_dispatch_claims").delete().eq("workspace_id", ws);
    if (orders.length) await db.from("orders").delete().in("id", orders);
    await identity.dispose();
  });

  for (const first of ["zr", "dz"] as const) {
    test(`${first} first: simultaneous provider requests initiate exactly one create`, async () => {
      const id = await order();
      const calls = first === "zr"
        ? [pushToZR(db, ws, id), dispatchDZShipOrder(db, provider(), ws, id)]
        : [dispatchDZShipOrder(db, provider(), ws, id), pushToZR(db, ws, id)];
      const results = await Promise.all(calls);
      expect(results.filter((value) => value.ok)).toHaveLength(1);
      const count = counts.get(id)!; expect(count.zr + count.dz).toBe(1);
      const claim = await db.from("shipment_dispatch_claims").select("operation_id,carrier,state,store_id").eq("order_id", id).single();
      expect(claim.error).toBeNull(); expect(claim.data!.state).toBe("completed");
      expect(claim.data!.store_id).toBe(store);
      expect(claim.data!.carrier).toBe(count.zr ? "zrexpress" : "dzship");
      expect((await db.from("shipment_dispatch_transitions").select("to_state").eq("operation_id", claim.data!.operation_id).order("created_at")).data?.map((row) => row.to_state)).toEqual(["pending", "completed"]);
      await Promise.all([pushToZR(db, ws, id), dispatchDZShipOrder(db, provider(), ws, id)]);
      expect(count.zr + count.dz).toBe(1);
    });
  }

  test("a ZR timeout retains ownership; restarted lookup links the existing parcel without creating again", async () => {
    const id = await order();
    zr.create.mockImplementationOnce(async (_credentials: unknown, input: { externalId: string }) => {
      increment(input.externalId, "zr"); const parcel = { id: crypto.randomUUID() };
      parcels.set(input.externalId, parcel); throw new Error("Synthetic uncertain response");
    });
    expect((await pushToZR(db, ws, id)).ok).toBe(false);
    const before = await db.from("shipment_dispatch_claims").select("operation_id,state").eq("order_id", id).single();
    expect(before.data!.state).toBe("uncertain");
    const restarted = createClient<Database>(url!, key!, { auth: { persistSession: false } });
    expect((await pushToZR(restarted, ws, id)).ok).toBe(true);
    expect((await db.from("shipment_dispatch_claims").select("operation_id,state").eq("order_id", id).single()).data)
      .toEqual({ operation_id: before.data!.operation_id, state: "completed" });
    expect(counts.get(id)).toEqual({ zr: 1, dz: 0 });
    expect((await db.from("shipment_dispatch_transitions").select("to_state")
      .eq("operation_id", before.data!.operation_id).order("created_at")).data?.map((row) => row.to_state))
      .toEqual(["pending", "uncertain", "completed"]);
    const replacement = await order();
    expect((await dispatchDZShipOrder(db, provider(), ws, replacement)).ok).toBe(true);
  });

  test("unknown DZ outcome blocks both providers after restart and permits only audited escalation", async () => {
    const id = await order();
    const timeout = provider(async (request) => { increment(request.reference, "dz"); throw new Error("Synthetic timeout"); });
    expect((await dispatchDZShipOrder(db, timeout, ws, id)).ok).toBe(false);
    const restarted = createClient<Database>(url!, key!, { auth: { persistSession: false } });
    expect((await pushToZR(restarted, ws, id)).ok).toBe(false);
    expect((await dispatchDZShipOrder(restarted, provider(), ws, id)).ok).toBe(false);
    const actor = (await identity.client.auth.getUser()).data.user!;
    expect((await db.rpc("request_dispatch_reconciliation", {
      p_workspace_id: ws, p_order_id: id, p_actor: actor.id, p_reason: "missing_response",
    })).error).toBeNull();
    expect((await db.from("shipment_dispatch_claims").select("state").eq("order_id", id).single()).data!.state).toBe("uncertain");
    expect(counts.get(id)).toEqual({ zr: 0, dz: 1 });
  });

  for (const owner of ["zr", "dz"] as const) {
    test(`${owner} owns an in-flight operation: the other provider cannot initiate creation`, async () => {
      const id = await order();
      let entered!: () => void; let release!: () => void;
      const started = new Promise<void>((resolve) => { entered = resolve; });
      const continueCreate = new Promise<void>((resolve) => { release = resolve; });
      zr.create.mockImplementationOnce(async (_credentials: unknown, input: { externalId: string }) => {
        increment(input.externalId, "zr"); entered(); await continueCreate;
        return { id: crypto.randomUUID() };
      });
      const delayed = provider(async (request) => {
        increment(request.reference, "dz"); entered(); await continueCreate;
        return { parcelId: `DZTEST-${id}`, trackingNumber: `DZTEST-${id}` };
      });
      const winning = owner === "zr" ? pushToZR(db, ws, id) : dispatchDZShipOrder(db, delayed, ws, id);
      try {
        await started;
        const losing = owner === "zr" ? await dispatchDZShipOrder(db, provider(), ws, id) : await pushToZR(db, ws, id);
        expect(losing.ok).toBe(false);
        expect(counts.get(id)).toEqual(owner === "zr" ? { zr: 1, dz: 0 } : { zr: 0, dz: 1 });
      } finally { release(); }
      expect((await winning).ok).toBe(true);
    });
  }

  test("legacy unattributed ZR orders remain sendable and incorrect store IDs cannot claim", async () => {
    const legacy = await order(true);
    expect((await pushToZR(db, ws, legacy)).ok).toBe(true);
    const id = await order();
    const bad = await identity.client.rpc("acquire_shipment_dispatch", {
      p_workspace_id: ws, p_order_id: id, p_carrier: "zrexpress", p_courier_key: "zrexpress",
      p_store_id: crypto.randomUUID(), p_link_only: false,
    });
    expect(bad.error?.message).toContain("store mismatch");
    expect((await db.from("shipment_dispatch_claims").select("order_id").eq("order_id", id)).data).toHaveLength(0);
  });

  test("session-admin ZR dispatch works; claim identity cannot be reassigned or reopened", async () => {
    const id = await order();
    expect((await pushToZR(identity.client as SupabaseClient<Database>, ws, id)).ok).toBe(true);
    expect((await db.from("shipment_dispatch_claims").update({ carrier: "dzship", courier_key: "sandbox" }).eq("order_id", id)).error?.message).toContain("immutable");
    expect((await db.from("shipment_dispatch_claims").update({ operation_id: crypto.randomUUID() }).eq("order_id", id)).error?.message).toContain("immutable");
    expect((await db.from("shipment_dispatch_claims").update({ state: "pending" }).eq("order_id", id)).error?.message).toContain("reopened");
    const denied = createClient<Database>(url!, anon!, { auth: { persistSession: false } });
    expect((await denied.auth.signInWithPassword({ email: "confirmation@seed.mnw", password: "SeedDev!2026" })).error).toBeNull();
    const candidate = await order();
    expect((await denied.rpc("acquire_shipment_dispatch", {
      p_workspace_id: ws, p_order_id: candidate, p_carrier: "zrexpress", p_courier_key: "zrexpress", p_store_id: store,
    })).error?.code).toBe("42501");
    expect((await db.from("shipment_dispatch_claims").select("order_id").eq("order_id", candidate)).data).toHaveLength(0);
  });

  test("a process exiting after acquisition leaves a durable reservation blocking both providers", async () => {
    const id = await order();
    const script = `
      const e = process.env;
      const response = await fetch(e.LOCAL_SUPABASE_URL + '/rest/v1/rpc/acquire_shipment_dispatch', {
        method: 'POST', headers: { apikey: e.LOCAL_SUPABASE_SERVICE_ROLE_KEY,
          Authorization: 'Bearer ' + e.LOCAL_SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_workspace_id: e.AUDIT_DISPATCH_WS, p_order_id: e.AUDIT_DISPATCH_ORDER,
          p_carrier: 'dzship', p_courier_key: 'sandbox', p_store_id: e.AUDIT_DISPATCH_STORE })
      });
      if (!response.ok) throw new Error('Synthetic acquisition failed: ' + response.status);
      process.stdout.write(JSON.stringify(await response.json()));
    `;
    const operation = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      encoding: "utf8", env: { ...process.env, AUDIT_DISPATCH_WS: ws, AUDIT_DISPATCH_ORDER: id, AUDIT_DISPATCH_STORE: store },
    })) as string;
    expect(operation).toMatch(/^[0-9a-f-]{36}$/);
    const restarted = createClient<Database>(url!, key!, { auth: { persistSession: false } });
    expect((await pushToZR(restarted, ws, id)).ok).toBe(false);
    expect((await dispatchDZShipOrder(restarted, provider(), ws, id)).ok).toBe(false);
    const claim = await db.from("shipment_dispatch_claims").select("operation_id,state").eq("order_id", id).single();
    expect(claim.data).toEqual({ operation_id: operation, state: "pending" });
    expect(counts.has(id)).toBe(false);
  });
});

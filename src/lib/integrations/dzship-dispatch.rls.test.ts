import { createClient } from "@supabase/supabase-js";
import { describe, expect, test, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import type { CarrierProvider } from "./carrier-provider";

vi.mock("server-only", () => ({}));
import { dispatchDZShipOrder, recoverDZShipOrder } from "./dzship-dispatch";

const url = process.env.LOCAL_SUPABASE_URL;
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;

describe.skipIf(!url || !serviceKey)("DZShip durable dispatch (local synthetic seed)", () => {
  test("concurrent requests create one parcel and one shipment; a timeout leaves an uncertain claim", async () => {
    const admin = createClient<Database>(url!, serviceKey!, { auth: { persistSession: false } });
    const { data: workspace } = await admin.from("workspaces").select("id").limit(1).single();
    const { data: orders, error } = await admin.from("orders").insert([0, 1].map(() => ({
      workspace_id: workspace!.id, confirmation_status: "confirmed" as const,
      delivery_status: "wait_for_deposit" as const, delivery_type: "home" as const,
      customer_name: "Synthetic dispatch fixture", customer_phone: "0551234567",
      commune: "Bab Ezzouar", wilaya_code: 16, sale_price: 1000, quantity: 1, delivery_fee: 300,
    }))).select("id,workspace_id");
    expect(error).toBeNull();
    const candidates = orders ?? [];
    const { data: existing } = await admin.from("shipment_dispatch_claims").select("order_id")
      .in("order_id", candidates.map((row) => row.id));
    const { data: sent } = await admin.from("shipments").select("order_id")
      .in("order_id", candidates.map((row) => row.id));
    const blocked = new Set([...(existing ?? []), ...(sent ?? [])].map((row) => row.order_id));
    const free = candidates.filter((row) => !blocked.has(row.id) && row.workspace_id === candidates[0]?.workspace_id);
    expect(free.length).toBeGreaterThanOrEqual(2);
    const created = vi.fn(async () => ({ parcelId: `DZTEST-${crypto.randomUUID()}`, trackingNumber: `DZTEST-${crypto.randomUUID()}` }));
    const provider = { id: "dzship:sandbox", createParcel: created } as unknown as CarrierProvider;
    const first = free[0];
    const { data: store, error: storeError } = await admin.from("stores").insert({
      workspace_id: first.workspace_id, name: "Synthetic dispatch store", slug: `dispatch-${crypto.randomUUID().slice(0, 12)}`,
    }).select("id").single();
    expect(storeError).toBeNull();
    for (const order of free.slice(0, 2)) {
      expect((await admin.from("orders").update({ store_id: store!.id }).eq("id", order.id)).error).toBeNull();
    }
    try {
      const results = await Promise.all([
        dispatchDZShipOrder(admin, provider, first.workspace_id, first.id),
        dispatchDZShipOrder(admin, provider, first.workspace_id, first.id),
      ]);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(created).toHaveBeenCalledTimes(1);
      const { data: rows } = await admin.from("shipments").select("id,state").eq("order_id", first.id);
      expect(rows).toHaveLength(1);
      expect(rows![0].state).toBe("created");
      const { data: claim } = await admin.from("shipment_dispatch_claims").select("state").eq("order_id", first.id).single();
      expect(claim?.state).toBe("completed");
    } finally {
      await admin.from("shipments").delete().eq("order_id", first.id);
      await admin.from("shipment_dispatch_claims").delete().eq("order_id", first.id);
    }
    const second = free[1];
    const timeoutProvider = { id: "dzship:sandbox", createParcel: async () => { throw new Error("timeout"); } } as unknown as CarrierProvider;
    try {
      const result = await dispatchDZShipOrder(admin, timeoutProvider, second.workspace_id, second.id);
      expect(result.ok).toBe(false);
      const { data: claim } = await admin.from("shipment_dispatch_claims").select("state").eq("order_id", second.id).single();
      expect(claim?.state).toBe("uncertain");
      const { data: actor } = await admin.from("profiles").select("user_id")
        .eq("workspace_id", second.workspace_id).eq("role", "admin").eq("is_active", true).limit(1).single();
      expect(actor).not.toBeNull();
      expect((await admin.rpc("request_dispatch_reconciliation", {
        p_workspace_id: second.workspace_id, p_order_id: second.id,
        p_actor: crypto.randomUUID(), p_reason: "missing_response",
      })).error?.message).toContain("Forbidden");
      expect((await admin.rpc("request_dispatch_reconciliation", {
        p_workspace_id: second.workspace_id, p_order_id: second.id,
        p_actor: actor!.user_id, p_reason: "missing_response",
      })).error).toBeNull();
      expect((await admin.from("shipment_reconciliation_reviews").select("id")
        .eq("workspace_id", second.workspace_id).eq("order_id", second.id)).data).toHaveLength(1);
      const retry = await dispatchDZShipOrder(admin, provider, second.workspace_id, second.id);
      expect(retry.ok).toBe(false);
      await expect(recoverDZShipOrder(admin, provider, second.workspace_id, second.id)).rejects.toThrow("manual reconciliation");
      expect((await admin.rpc("record_dzship_observation", {
        p_workspace_id: second.workspace_id, p_order_id: second.id,
        p_parcel_id: "DZTEST-recovery", p_tracking_number: "DZTEST-recovery", p_courier_key: "sandbox",
      })).error).toBeNull();
      const restarted = createClient<Database>(url!, serviceKey!, { auth: { persistSession: false } });
      const unavailable = { ...provider, trackParcel: async () => { throw new Error("unavailable"); } };
      await expect(recoverDZShipOrder(restarted, unavailable, second.workspace_id, second.id)).rejects.toThrow("unavailable");
      expect((await restarted.from("shipment_dispatch_claims").select("state").eq("order_id", second.id).single()).data?.state).toBe("uncertain");
      const confirmed = { ...provider, trackParcel: async () => [{ state: "created", occurredAt: new Date().toISOString(), situation: null }] };
      const recovered = await Promise.all([
        recoverDZShipOrder(restarted, confirmed, second.workspace_id, second.id),
        recoverDZShipOrder(restarted, confirmed, second.workspace_id, second.id),
      ]);
      expect(recovered[0]).toBe(recovered[1]);
      expect(created).toHaveBeenCalledTimes(1);
      expect((await restarted.from("shipment_events").select("id").eq("shipment_id", recovered[0])).data).toHaveLength(1);
    } finally {
      await admin.from("shipments").delete().eq("order_id", second.id);
      await admin.from("shipment_dispatch_claims").delete().eq("order_id", second.id);
      for (const order of free.slice(0, 2)) {
        expect((await admin.from("orders").update({ store_id: null }).eq("id", order.id)).error).toBeNull();
      }
      expect((await admin.from("stores").delete().eq("id", store!.id)).error).toBeNull();
      expect((await admin.from("orders").delete().in("id", free.map((row) => row.id))).error).toBeNull();
    }
  }, 30000);
});


import { createClient } from "@supabase/supabase-js";
import { describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { syncShipmentTracking } from "./shipment-sync";
import type { CarrierProvider } from "./carrier-provider";
import type { Database } from "@/lib/supabase/database.types";

const url = process.env.LOCAL_SUPABASE_URL;
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe.skipIf(!url)("carrier tracking persistence (local)", () => {
  test("records once and refuses stale state without touching the order", async () => {
    const admin = createClient<Database>(url!, serviceKey, { auth: { persistSession: false } });
    const { data: order } = await admin.from("orders").select("id,workspace_id,delivery_status").limit(1).single();
    const parcelId = `sync-test-${crypto.randomUUID()}`;
    const { data: shipment, error } = await admin.from("shipments").insert({
      workspace_id: order!.workspace_id, order_id: order!.id, carrier: "dzship", courier_key: "sandbox", parcel_id: parcelId,
    }).select("id").single();
    expect(error).toBeNull();
    let events = [{ state: "in_transit", occurredAt: "2026-12-07T01:00:00Z", situation: null }];
    const provider = {
      id: "dzship:sandbox",
      trackParcel: vi.fn(async () => events),
    } as unknown as CarrierProvider;
    try {
      const wrongCourier = { ...provider, id: "dzship:yalidine" };
      await expect(syncShipmentTracking(admin, wrongCourier, order!.workspace_id, shipment!.id))
        .rejects.toThrow("does not match");
      expect(provider.trackParcel).not.toHaveBeenCalled();
      expect(await syncShipmentTracking(admin, provider, order!.workspace_id, shipment!.id)).toBe(1);
      expect(await syncShipmentTracking(admin, provider, order!.workspace_id, shipment!.id)).toBe(1);
      events = [{ state: "created", occurredAt: "2026-12-06T01:00:00Z", situation: null }];
      await syncShipmentTracking(admin, provider, order!.workspace_id, shipment!.id);
      const { data: current } = await admin.from("shipments").select("state").eq("id", shipment!.id).single();
      expect(current!.state).toBe("in_transit");
      const { count } = await admin.from("shipment_events").select("id", { count: "exact", head: true }).eq("shipment_id", shipment!.id);
      expect(count).toBe(2);
      const { data: afterOrder } = await admin.from("orders").select("delivery_status").eq("id", order!.id).single();
      expect(afterOrder!.delivery_status).toBe(order!.delivery_status);
    } finally {
      const { error: cleanupError } = await admin.from("shipments").delete().eq("id", shipment!.id);
      expect(cleanupError).toBeNull();
    }
  });
});

import { createClient } from "@supabase/supabase-js";
import { describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { dzshipProvider } from "./dzship";
import { syncShipmentTracking } from "./shipment-sync";
import type { Database } from "@/lib/supabase/database.types";

const url = process.env.LOCAL_SUPABASE_URL;
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

describe.skipIf(!url || process.env.DZSHIP_SANDBOX_LIVE !== "1")("DZShip sandbox lifecycle (opt-in)", () => {
  test("quotes, lists desks, creates, tracks, labels and cancels a no-parcel shipment", async () => {
    const admin = createClient<Database>(url!, serviceKey, { auth: { persistSession: false } });
    const { data: order } = await admin.from("orders").select("id,workspace_id,delivery_status").limit(1).single();
    const provider = dzshipProvider("sandbox");
    const rate = await provider.getRate!(16, "home");
    expect(rate.deliveryFeeDzd).toBeGreaterThanOrEqual(0);
    const desks = await provider.listDesks!(16);
    expect(desks.length).toBeGreaterThan(0);
    const parcel = await provider.createParcel({
      reference: order!.id,
      recipient: { fullName: "Amine Bouzid", phone: "0551234567", wilayaCode: 16, communeName: "Bab Ezzouar", addressLine: "Rue 1" },
      deliveryType: "home", productList: "Synthetic item x1", codAmountDzd: 4500,
    });
    expect(parcel.trackingNumber).toMatch(/^DZTEST-/);
    const { data: shipment, error } = await admin.from("shipments").insert({
      workspace_id: order!.workspace_id, order_id: order!.id, carrier: "dzship", courier_key: "sandbox",
      parcel_id: parcel.parcelId, tracking_number: parcel.trackingNumber,
    }).select("id").single();
    expect(error).toBeNull();
    try {
      expect(await syncShipmentTracking(admin, provider, order!.workspace_id, shipment!.id)).toBeGreaterThan(0);
      const { count } = await admin.from("shipment_events").select("id", { head: true, count: "exact" }).eq("shipment_id", shipment!.id);
      expect(count).toBeGreaterThan(0);
      const label = await provider.getLabel!(parcel.trackingNumber!);
      expect(label.pdf?.length).toBeGreaterThan(100);
      await provider.cancelParcel!(parcel.trackingNumber!);
      const { data: after } = await admin.from("orders").select("delivery_status").eq("id", order!.id).single();
      expect(after!.delivery_status).toBe(order!.delivery_status);
    } finally {
      const { error: cleanupError } = await admin.from("shipments").delete().eq("id", shipment!.id);
      expect(cleanupError).toBeNull();
    }
  }, 45000);
});

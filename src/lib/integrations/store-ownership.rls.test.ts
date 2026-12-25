import { createClient } from "@supabase/supabase-js";
import { describe, expect, test } from "vitest";
const url = process.env.LOCAL_SUPABASE_URL;
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;

describe.skipIf(!url || !serviceKey)("store shipment ownership (local)", () => {
  test("copies ownership, rejects cross-store IDs and locks dispatched ownership", async () => {
    const admin = createClient(url!, serviceKey!, { auth: { persistSession: false } });
    const { data: workspace } = await admin.from("workspaces").select("id").limit(1).single();
    const ws = workspace!.id as string;
    const ids: string[] = [];
    let orderId: string | undefined;
    try {
      for (let i = 0; i < 2; i++) {
        const { data, error } = await admin.from("stores").insert({ workspace_id: ws,
          name: "Synthetic ownership store", slug: `scope-${crypto.randomUUID().slice(0, 12)}` }).select("id").single();
        expect(error).toBeNull(); ids.push(data!.id);
      }
      const { data: order, error } = await admin.from("orders").insert({ workspace_id: ws,
        store_id: ids[0], quantity: 1 }).select("id").single();
      expect(error).toBeNull(); orderId = order!.id;
      const parcel = { workspace_id: ws, order_id: orderId, carrier: "dzship", courier_key: "sandbox", parcel_id: crypto.randomUUID() };
      expect((await admin.from("shipments").insert({ ...parcel, store_id: ids[1] })).error?.message).toContain("does not match");
      const { data: shipment, error: created } = await admin.from("shipments").insert(parcel).select("id,store_id").single();
      expect(created).toBeNull(); expect(shipment!.store_id).toBe(ids[0]);
      expect((await admin.from("orders").update({ store_id: ids[1] }).eq("id", orderId!)).error?.message).toContain("locked");
      expect((await admin.from("shipments").update({ store_id: ids[1] }).eq("id", shipment!.id)).error?.message).toContain("does not match");
    } finally {
      if (orderId) {
        await admin.from("shipments").delete().eq("order_id", orderId);
        await admin.from("orders").delete().eq("id", orderId);
      }
      if (ids.length) expect((await admin.from("stores").delete().in("id", ids)).error).toBeNull();
    }
  });
});

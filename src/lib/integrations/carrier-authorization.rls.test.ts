import { createClient } from "@supabase/supabase-js";
import { describe, expect, test } from "vitest";
import { otherWorkspaceAdmin } from "./carrier-test-fixtures";
const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;

describe.skipIf(!url || !service || !anon)("carrier resource authorization (local)", () => {
  test("resource IDs cannot cross workspace or nested store boundaries; session roles cannot read credentials or call dispatch RPCs", async () => {
    const svc = createClient(url!, service!, { auth: { persistSession: false } });
    const signed = async (email: string) => {
      const client = createClient(url!, anon!, { auth: { persistSession: false } });
      const { error } = await client.auth.signInWithPassword({ email, password: "SeedDev!2026" });
      expect(error).toBeNull(); return client;
    };
    const admin = await signed("admin@seed.mnw");
    const outsider = await otherWorkspaceAdmin(svc, url!, anon!);
    const other = outsider.client;
    const agent = await signed("confirmation@seed.mnw");
    const user = (await admin.auth.getUser()).data.user!;
    const ws = (await svc.from("profiles").select("workspace_id").eq("user_id", user.id).single()).data!.workspace_id as string;
    const stores: string[] = []; const orders: string[] = [];
    try {
      for (let i = 0; i < 2; i++) {
        const store = await svc.from("stores").insert({ workspace_id: ws, name: "Synthetic IDOR store", slug: `idor-${crypto.randomUUID().slice(0, 12)}` }).select("id").single();
        expect(store.error).toBeNull(); stores.push(store.data!.id);
        const order = await svc.from("orders").insert({ workspace_id: ws, store_id: stores[i], quantity: 1 }).select("id").single();
        expect(order.error).toBeNull(); orders.push(order.data!.id);
      }
      const shipment = await svc.from("shipments").insert({ workspace_id: ws, order_id: orders[0], carrier: "dzship", courier_key: "sandbox", parcel_id: crypto.randomUUID() }).select("id").single();
      expect(shipment.error).toBeNull();
      const id = shipment.data!.id as string;
      const event = await svc.from("shipment_events").insert({ workspace_id: ws, shipment_id: id, state: "created", occurred_at: new Date().toISOString() }).select("id").single();
      expect(event.error).toBeNull();
      expect((await admin.from("orders").select("id").eq("store_id", stores[1]).eq("id", orders[0])).data).toHaveLength(0);
      expect((await admin.from("shipments").select("id").eq("store_id", stores[1]).eq("id", id)).data).toHaveLength(0);
      expect((await admin.from("shipments").select("id").eq("order_id", orders[1]).eq("id", id)).data).toHaveLength(0);
      expect((await admin.from("shipment_events").select("id").eq("shipment_id", crypto.randomUUID()).eq("id", event.data!.id)).data).toHaveLength(0);
      expect((await other.from("orders").select("id").eq("id", orders[0])).data).toHaveLength(0);
      for (const client of [agent, other]) {
        expect((await client.from("shipments").select("id").eq("id", id)).data).toHaveLength(0);
        expect((await client.from("shipment_events").select("id").eq("id", event.data!.id)).data).toHaveLength(0);
      }
      for (const client of [admin, agent, other]) {
        expect((await client.from("store_courier_credentials").select("id")).error?.code).toBe("42501");
        expect((await client.rpc("recover_dzship_dispatch", { p_workspace_id: ws, p_order_id: orders[0] })).error?.code).toBe("42501");
        expect((await client.rpc("claim_dzship_dispatch", { p_workspace_id: ws, p_order_id: orders[0] })).error?.code).toBe("42501");
      }
      // Existing authority is workspace-wide: admins can see both stores.
      expect((await admin.from("orders").select("id").in("id", orders)).data).toHaveLength(2);
    } finally {
      if (orders.length) {
        await svc.from("shipments").delete().in("order_id", orders);
        await svc.from("orders").delete().in("id", orders);
      }
      if (stores.length) expect((await svc.from("stores").delete().in("id", stores)).error).toBeNull();
      await outsider.dispose();
    }
  });
});

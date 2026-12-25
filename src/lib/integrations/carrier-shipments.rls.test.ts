import { createClient } from "@supabase/supabase-js";
import { describe, expect, test } from "vitest";
import { otherWorkspaceAdmin } from "./carrier-test-fixtures";

const url = process.env.LOCAL_SUPABASE_URL;
const anonKey = process.env.LOCAL_SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;

describe.skipIf(!url || !serviceKey)("shared carrier shipments RLS (local)", () => {
  test("admin scope, agent refusal and cross-workspace isolation", async () => {
    const svc = createClient(url!, serviceKey!, { auth: { persistSession: false } });
    const signed = async (email: string) => {
      const client = createClient(url!, anonKey, { auth: { persistSession: false } });
      const { error } = await client.auth.signInWithPassword({ email, password: "SeedDev!2026" });
      if (error) throw error;
      return client;
    };
    const admin = await signed("admin@seed.mnw");
    const agent = await signed("confirmation@seed.mnw");
    const outsider = await otherWorkspaceAdmin(svc, url!, anonKey);
    const otherAdmin = outsider.client;
    const { data: user } = await admin.auth.getUser();
    const { data: otherUser } = await otherAdmin.auth.getUser();
    const { data: profile } = await svc.from("profiles").select("workspace_id").eq("user_id", user.user!.id).single();
    const workspaceId = profile!.workspace_id as string;
    const { data: otherProfile } = await svc.from("profiles").select("workspace_id").eq("user_id", otherUser.user!.id).single();
    const otherWorkspaceId = otherProfile!.workspace_id as string;
    const { data: order } = await svc.from("orders").select("id").eq("workspace_id", workspaceId).limit(1).single();
    const parcelId = `rls-test-${crypto.randomUUID()}`;
    const { data: shipment, error: insertError } = await svc.from("shipments")
      .insert({ workspace_id: workspaceId, order_id: order!.id, carrier: "dzship", courier_key: "sandbox", parcel_id: parcelId })
      .select("id").single();
    expect(insertError).toBeNull();
    try {
      const id = shipment!.id as string;
      expect((await admin.from("shipments").select("id").eq("id", id)).data).toHaveLength(1);
      expect((await agent.from("shipments").select("id").eq("id", id)).data).toHaveLength(0);
      expect((await otherAdmin.from("shipments").select("id").eq("id", id)).data).toHaveLength(0);
      const { data: deniedUpdate } = await agent.from("shipments").update({ state: "delivered" }).eq("id", id).select("id");
      expect(deniedUpdate).toHaveLength(0);
      const { error: eventError } = await svc.from("shipment_events").insert({
        workspace_id: workspaceId, shipment_id: id, state: "created", occurred_at: new Date().toISOString(),
      });
      expect(eventError).toBeNull();
      const { error: crossScopeError } = await svc.from("shipment_events").insert({
        workspace_id: otherWorkspaceId, shipment_id: id, state: "created", occurred_at: new Date().toISOString(),
      });
      expect(crossScopeError?.code).toBe("23503");
      expect((await admin.from("shipment_events").select("id").eq("shipment_id", id)).data).toHaveLength(1);
      expect((await agent.from("shipment_events").select("id").eq("shipment_id", id)).data).toHaveLength(0);
      expect((await otherAdmin.from("shipment_events").select("id").eq("shipment_id", id)).data).toHaveLength(0);
    } finally {
      await svc.from("shipments").delete().eq("id", shipment!.id);
      await outsider.dispose();
    }
  });
});


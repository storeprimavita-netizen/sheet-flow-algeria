import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { CarrierProvider } from "./carrier-provider";

/** Poll one persisted shipment. The DB RPC serializes event/state writes; orders are untouched. */
export async function syncShipmentTracking(
  admin: SupabaseClient<Database>,
  provider: CarrierProvider,
  workspaceId: string,
  shipmentId: string,
): Promise<number> {
  const { data: shipment, error } = await admin.from("shipments")
    .select("carrier, courier_key, parcel_id, tracking_number")
    .eq("workspace_id", workspaceId)
    .eq("id", shipmentId)
    .single();
  if (error || !shipment) throw new Error("Shipment not found in workspace");
  const expectedProvider = shipment.carrier === "dzship" ? `dzship:${shipment.courier_key}` : shipment.carrier;
  if (provider.id !== expectedProvider) {
    throw new Error("Carrier adapter does not match shipment");
  }
  const reference = shipment.tracking_number ?? shipment.parcel_id;
  const events = await provider.trackParcel(reference);
  let applied = 0;
  for (const event of events) {
    if (!event.occurredAt || Number.isNaN(Date.parse(event.occurredAt))) {
      throw new Error("Carrier event has no valid timestamp; no state was guessed");
    }
    const { error: writeError } = await admin.rpc("apply_shipment_tracking", {
      p_workspace_id: workspaceId,
      p_shipment_id: shipmentId,
      p_state: event.state,
      p_occurred_at: event.occurredAt,
      p_situation: event.situation ?? undefined,
      p_provider_event_id: `${event.occurredAt}:${event.state}`,
      p_live: true,
    });
    if (writeError) throw new Error(`Shipment tracking persistence failed: ${writeError.code}`);
    applied++;
  }
  return applied;
}

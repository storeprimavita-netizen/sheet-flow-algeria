import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { CarrierProvider } from "./carrier-provider";
import { pushToZR } from "./zrexpress-push";
import { getZRCredentials, getZRParcel } from "./zrexpress";

/** Adapts the existing ZR path; it does not replace its push, webhook or cron. */
export function zrexpressProvider(
  supabase: SupabaseClient<Database>,
  workspaceId: string,
): CarrierProvider {
  return {
    id: "zrexpress",
    capabilities: {
      stopDesks: true,
      rates: false,
      labels: false,
      cancellation: false,
      webhooks: true,
      polling: true,
    },
    async createParcel(request) {
      const orderId = request.reference;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
        throw new Error("ZR requires the internal order UUID as its reference");
      }
      const result = await pushToZR(supabase, workspaceId, orderId);
      if (!result.ok) throw new Error(result.error);
      const { data, error } = await supabase.from("zr_shipments")
        .select("parcel_id, tracking_number")
        .eq("workspace_id", workspaceId)
        .eq("order_id", orderId)
        .single();
      if (error || !data) throw new Error("ZR parcel created but local shipment lookup failed; reconcile before retrying");
      return { parcelId: data.parcel_id, trackingNumber: data.tracking_number };
    },
    async trackParcel(parcelId) {
      const creds = await getZRCredentials(supabase, workspaceId);
      const parcel = await getZRParcel(creds, parcelId);
      return [{
        state: parcel.state?.slug ?? parcel.state?.name ?? "unknown",
        occurredAt: parcel.lastStateUpdateAt ?? null,
        situation: parcel.situation?.slug ?? parcel.situation?.name ?? null,
      }];
    },
  };
}

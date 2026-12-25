import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { CarrierProvider } from "./carrier-provider";
import { orderCashOnDelivery } from "@/lib/pricing-order";

/** A claim is never released after an ambiguous network outcome. An operator must reconcile it. */
export async function dispatchDZShipOrder(
  admin: SupabaseClient<Database>, provider: CarrierProvider, workspaceId: string, orderId: string,
  stopDeskId?: string,
): Promise<{ ok: true; shipmentId: string } | { ok: false; reason: string }> {
  if (provider.id !== "dzship:sandbox") return { ok: false, reason: "Only sandbox dispatch is enabled" };
  const { data: order, error: readError } = await admin.from("orders")
    .select("id, workspace_id, store_id, confirmation_status, delivery_status, delivery_type, customer_name, customer_phone, wilaya_code, commune, address, exact_merchandise, sale_price, quantity, delivery_fee, product:products(name)")
    .eq("workspace_id", workspaceId).eq("id", orderId).maybeSingle();
  if (readError || !order) return { ok: false, reason: "Order not found in workspace" };
  if (!order.store_id) return { ok: false, reason: "Order requires explicit store ownership" };
  if (order.confirmation_status !== "confirmed" || order.delivery_status !== "wait_for_deposit") {
    return { ok: false, reason: "Order is not eligible for dispatch" };
  }
  if (!order.customer_name?.trim() || !order.customer_phone?.trim() || !order.commune?.trim() ||
      !order.wilaya_code || order.wilaya_code < 1 || order.wilaya_code > 58 ||
      (order.sale_price == null && order.exact_merchandise == null) || order.quantity < 1 || order.delivery_fee == null ||
      (order.delivery_type === "stopdesk" && !stopDeskId)) {
    return { ok: false, reason: "Order is missing required shipment details" };
  }
  if (order.delivery_type === "stopdesk") {
    if (!provider.capabilities.stopDesks || !provider.listDesks) {
      return { ok: false, reason: "Courier does not support stop desks" };
    }
    try {
      const desks = await provider.listDesks(order.wilaya_code);
      if (!desks.some((desk) => desk.id === stopDeskId)) {
        return { ok: false, reason: "Stop desk is not available for this wilaya" };
      }
    } catch { return { ok: false, reason: "Stop desk availability could not be verified" }; }
  }
  const { data: claimed, error: claimError } = await admin.rpc("acquire_shipment_dispatch", {
    p_workspace_id: workspaceId, p_order_id: orderId, p_store_id: order.store_id,
    p_carrier: "dzship", p_courier_key: "sandbox", p_link_only: false,
  });
  if (claimError) return { ok: false, reason: `Dispatch claim failed: ${claimError.code}` };
  if (!claimed) return { ok: false, reason: "Order is already dispatched or requires reconciliation" };

  let parcel: Awaited<ReturnType<CarrierProvider["createParcel"]>>;
  try {
    parcel = await provider.createParcel({
      reference: order.id,
      recipient: {
        fullName: order.customer_name, phone: order.customer_phone,
        wilayaCode: order.wilaya_code, communeName: order.commune,
        addressLine: order.address ?? undefined,
      },
      deliveryType: order.delivery_type,
      stopDeskId,
      productList: `${order.product?.name ?? "Item"} x${order.quantity}`,
      codAmountDzd: orderCashOnDelivery(order),
    });
  } catch {
    const { error } = await admin.rpc("mark_dzship_dispatch_uncertain", {
      p_workspace_id: workspaceId, p_order_id: orderId,
    });
    if (error) throw new Error(`Dispatch outcome uncertain and claim update failed: ${error.code}`);
    return { ok: false, reason: "DZShip outcome uncertain; reconcile the internal reference before retrying" };
  }
  if (!parcel.trackingNumber) {
    const { error } = await admin.rpc("mark_dzship_dispatch_uncertain", { p_workspace_id: workspaceId, p_order_id: orderId });
    if (error) throw new Error(`Dispatch response invalid and claim update failed: ${error.code}`);
    return { ok: false, reason: "DZShip returned no tracking number; reconcile the internal reference" };
  }
  const { error: evidenceError } = await admin.rpc("record_dzship_observation", {
    p_workspace_id: workspaceId, p_order_id: orderId, p_parcel_id: parcel.parcelId,
    p_tracking_number: parcel.trackingNumber, p_courier_key: "sandbox",
  });
  if (evidenceError) {
    await admin.rpc("mark_dzship_dispatch_uncertain", { p_workspace_id: workspaceId, p_order_id: orderId });
    return { ok: false, reason: "Parcel response could not be recorded; manual reconciliation required" };
  }
  const { data: shipmentId, error: finishError } = await admin.rpc("finish_dzship_dispatch", {
    p_workspace_id: workspaceId, p_order_id: orderId,
    p_parcel_id: parcel.parcelId, p_tracking_number: parcel.trackingNumber,
    p_courier_key: "sandbox",
  });
  if (finishError || !shipmentId) {
    const { error } = await admin.rpc("mark_dzship_dispatch_uncertain", { p_workspace_id: workspaceId, p_order_id: orderId });
    if (error) throw new Error(`Parcel created and claim update failed: ${error.code}`);
    return { ok: false, reason: "Parcel created but persistence is uncertain; reconcile before retrying" };
  }
  return { ok: true, shipmentId };
}

/** Never creates a parcel. Recover only a durable, previously observed response. */
export async function recoverDZShipOrder(
  admin: SupabaseClient<Database>, provider: CarrierProvider, workspaceId: string, orderId: string,
): Promise<string> {
  const { data: claim, error } = await admin.from("shipment_dispatch_claims")
    .select("state,shipment_id,store_id,observed_tracking_number,observed_courier_key")
    .eq("workspace_id", workspaceId).eq("order_id", orderId).single();
  if (error || !claim?.store_id) throw new Error("Dispatch claim not found in workspace");
  if (claim.state === "completed" && claim.shipment_id) return claim.shipment_id;
  if (!claim.observed_tracking_number || provider.id !== `dzship:${claim.observed_courier_key}`) {
    throw new Error("No matching persisted provider evidence; manual reconciliation required");
  }
  // If the service is down, leave the durable claim untouched. Never create.
  const events = await provider.trackParcel(claim.observed_tracking_number);
  if (events.length === 0) throw new Error("Provider has not confirmed the observed parcel");
  const { data: shipmentId, error: recoveryError } = await admin.rpc("recover_dzship_dispatch", {
    p_workspace_id: workspaceId, p_order_id: orderId,
  });
  if (recoveryError || !shipmentId) throw new Error("Shipment recovery could not be committed");
  return shipmentId;
}

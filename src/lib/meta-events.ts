export type BrowserEvent = "ViewContent" | "AddToCart" | "InitiateCheckout";
export type OrderEvent = "Lead" | "Purchase" | "OrderConfirmed" | "OrderDelivered" | "OrderReturned";

export function orderEventId(publicOrderId: string, name: OrderEvent) {
  return `${publicOrderId}:${name}`;
}

export function browsingEventId(sessionId: string, name: BrowserEvent, pageId: string) {
  return `${sessionId}:${name}:${pageId}`;
}

export function metaOrderEvents(
  transition: "submit" | "confirmed" | "delivered" | "returned",
  purchaseTrigger: "submit" | "confirmed",
): OrderEvent[] {
  switch (transition) {
    case "submit": return [purchaseTrigger === "submit" ? "Purchase" : "Lead"];
    case "confirmed": return purchaseTrigger === "confirmed" ? ["Purchase", "OrderConfirmed"] : ["OrderConfirmed"];
    case "delivered": return ["OrderDelivered"];
    case "returned": return ["OrderReturned"];
  }
}

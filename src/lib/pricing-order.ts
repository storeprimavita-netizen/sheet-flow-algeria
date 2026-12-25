type OrderAmount = { sale_price: number | null; quantity: number; exact_merchandise?: number | null };

/** D99 exact bundle charge, with the original per-unit calculation for legacy orders. */
export function orderMerchandise(order: OrderAmount): number {
  return order.exact_merchandise ?? (order.sale_price ?? 0) * order.quantity;
}

export function orderCashOnDelivery(order: OrderAmount & { delivery_fee: number | null }): number {
  return orderMerchandise(order) + (order.delivery_fee ?? 0);
}

/** Allocate a fixed bundle charge proportionally across quoted pieces in position order.
 * Cumulative cent rounding guarantees that courier item amounts sum to the original charge. */
export function courierBundleItems(productName: string, merchandise: number,
  lines: { selection_label: string; quantity: number; unit_price: number }[]) {
  const cents = (value: number) => BigInt(Math.round(value * 100));
  const quoted = lines.reduce((sum,line) => sum + cents(line.unit_price) * BigInt(line.quantity), BigInt(0));
  if (quoted <= BigInt(0)) throw new Error("Missing priced order lines");
  const charged = cents(merchandise);
  let running = BigInt(0), allocated = BigInt(0);
  const items: {productName: string; quantity: number; unitPrice: number}[] = [];
  for (const line of lines) {
    const name = productName === line.selection_label ? productName : productName+" / "+line.selection_label;
    for (let piece=0;piece<line.quantity;piece++) {
      running += cents(line.unit_price);
      const next = (BigInt(2) * charged * running + quoted) / (BigInt(2) * quoted);
      const unitPrice = Number(next - allocated)/100;
      allocated = next;
      const last = items.at(-1);
      if (last && last.productName === name && last.unitPrice === unitPrice) last.quantity++;
      else items.push({productName:name,quantity:1,unitPrice});
    }
  }
  return items;
}

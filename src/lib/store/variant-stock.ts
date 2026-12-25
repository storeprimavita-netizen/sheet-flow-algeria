/** D54.4 / D58: a size is out only when its own count plus the product's not-assigned pieces are used up. */
export function sizeInStock(variantStock: number, productStock: number, allVariantsStock: number): boolean {
  const unassigned = productStock - allVariantsStock;
  return variantStock + Math.max(0, unassigned) > 0;
}
type VariantStock = { id: string; stock: number; is_active: boolean };

/** D58 counts every variant, including retired sizes, when determining unassigned stock. */
export function basketInStock(
  productStock: number,
  variants: readonly VariantStock[],
  pieces: readonly string[],
): boolean {
  if (!pieces.length) return false;
  const demand = new Map<string, number>();
  for (const id of pieces) demand.set(id, (demand.get(id) ?? 0) + 1);

  let assignedStock = 0;
  let missing = 0;
  for (const variant of variants) {
    assignedStock += variant.stock;
    const quantity = demand.get(variant.id);
    if (quantity === undefined) continue;
    if (!variant.is_active) return false;
    missing += Math.max(0, quantity - variant.stock);
    demand.delete(variant.id);
  }
  return demand.size === 0 && missing <= Math.max(0, productStock - assignedStock);
}

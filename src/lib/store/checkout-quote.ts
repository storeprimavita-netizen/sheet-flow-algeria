import { piecesCharge, type OfferInput } from "./offer-price";
import { basketInStock } from "./variant-stock";

type Variant = { id: string; label: string; price: number; stock: number; is_active: boolean };
type QuoteInput = {
  product: { label: string; price: number | null; stock: number };
  variants: readonly Variant[];
  pieces: readonly (string | null)[];
  offerId: string | null;
  offers: readonly OfferInput[];
  deliveryFee: number;
};

/** Called with current server-side prices, stock (including inactive sizes), and delivery fee. */
export function quoteStoreBasket({ product, variants, pieces, offerId, offers, deliveryFee }: QuoteInput) {
  if (!Number.isFinite(deliveryFee) || deliveryFee <= 0 || !pieces.length) return null;
  const offer = offers.find((entry) => entry.id === offerId);
  if (offerId !== null && !offer) return null;
  if (pieces.length !== (offer?.qty ?? 1)) return null;
  if (offer && (!Number.isFinite(offer.total) || offer.total <= 0)) return null;

  const selectedIds = pieces.filter((id): id is string => id !== null);
  if (variants.length) {
    if (selectedIds.length !== pieces.length || !basketInStock(product.stock, variants, selectedIds)) return null;
  } else if (selectedIds.length || pieces.length > product.stock) return null;

  const lookup = new Map(variants.map((v) => [v.id, v]));
  const units: number[] = [];
  const lines = new Map<string | null, { variantId: string | null; label: string; unitPrice: number; quantity: number }>();
  for (const id of pieces) {
    const item = id === null ? product : lookup.get(id);
    if (!item || item.price === null || !Number.isSafeInteger(item.price) || item.price <= 0) return null;
    units.push(item.price);
    const line = lines.get(id);
    if (line) line.quantity++;
    else lines.set(id, { variantId: id, label: item.label, unitPrice: item.price, quantity: 1 });
  }
  const merchandise = offer ? piecesCharge(units, offer).charge : units[0];
  return { merchandise, deliveryFee, total: merchandise + deliveryFee, lines: [...lines.values()], offer: offer ?? null };
}

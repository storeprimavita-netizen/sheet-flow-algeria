import { expect, test } from "vitest";
import { quoteStoreBasket } from "./checkout-quote";

const basket = {
  product: { label: "Item", price: 4000, stock: 3 },
  variants: [
    { id: "a", label: "A", price: 4500, stock: 2, is_active: true },
    { id: "b", label: "B", price: 3500, stock: 1, is_active: true },
  ],
  pieces: ["a", "b", "a"], offers: [{ id: "three", label: "Three", qty: 3, total: 10000 }],
  offerId: "three", deliveryFee: 500,
};

test("mixed selection snapshots preserve exact merchandise and a separate delivery fee", () => {
  expect(quoteStoreBasket(basket)).toMatchObject({
    merchandise: 10000, deliveryFee: 500, total: 10500,
    lines: [{ variantId: "a", quantity: 2, unitPrice: 4500 }, { variantId: "b", quantity: 1, unitPrice: 3500 }],
  });
  expect(quoteStoreBasket({ ...basket, offers: [{ ...basket.offers[0], total: 14000 }] })?.merchandise).toBe(12500);
});

test("unavailable selections, unpriced delivery and stale offers cannot produce a quote", () => {
  expect(quoteStoreBasket({ ...basket, offerId: "old" })).toBeNull();
  expect(quoteStoreBasket({ ...basket, pieces: ["a", "a", "a"] })).toBeNull();
  expect(quoteStoreBasket({ ...basket, deliveryFee: 0 })).toBeNull();
  expect(quoteStoreBasket({ ...basket, pieces: ["a"] })).toBeNull();
});

test("single unsized product needs actual stock and a positive current price", () => {
  const single = { ...basket, variants: [], pieces: [null], offerId: null };
  expect(quoteStoreBasket(single)?.total).toBe(4500);
  expect(quoteStoreBasket({ ...single, product: { ...single.product, stock: 0 } })).toBeNull();
});

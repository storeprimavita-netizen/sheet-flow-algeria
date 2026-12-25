import { expect, test } from "vitest";
import { basketInStock } from "./variant-stock";

const variants = [
  { id: "s", stock: 1, is_active: true },
  { id: "m", stock: 0, is_active: true },
  { id: "l", stock: 2, is_active: false },
];

test("repeated and mixed sizes share the same unassigned pieces", () => {
  expect(basketInStock(5, variants, ["s", "s", "m"])).toBe(true);
  expect(basketInStock(4, variants, ["s", "s", "m"])).toBe(false);
});

test("inactive stock is allocated but cannot be ordered", () => {
  expect(basketInStock(3, variants, ["m"])).toBe(false);
  expect(basketInStock(6, variants, ["l"])).toBe(false);
  expect(basketInStock(6, variants, ["x"])).toBe(false);
  expect(basketInStock(6, variants, [])).toBe(false);
});

test("assigned size remains available when the unassigned pool is negative", () => {
  expect(basketInStock(1, variants, ["s"])).toBe(true);
  expect(basketInStock(1, variants, ["s", "s"])).toBe(false);
});

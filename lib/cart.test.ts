import { describe, expect, it } from "vitest";
import { oneLess, sameLine, stockWarning } from "@/lib/cart";
import type { CartItem } from "@/types";

const line = (patch: Partial<CartItem>): CartItem => ({
  id: 1,
  name: "Silk Pleat Top",
  category: "tops",
  subcategory: null,
  folder: "Tops",
  price: 1490,
  stock: 5,
  overview: null,
  sizes: [],
  stylingTip: null,
  imageUrl: null,
  quantity: 1,
  size: "Small",
  ...patch,
});

describe("sameLine", () => {
  it("is the same product in the same size", () => {
    expect(sameLine(line({}), line({ quantity: 3 }))).toBe(true);
    expect(sameLine(line({}), line({ size: "Medium" }))).toBe(false);
    expect(sameLine(line({}), line({ id: 2 }))).toBe(false);
  });
});

describe("oneLess", () => {
  it.each([
    { quantity: 3, max: 5, expected: 2 },
    { quantity: 10, max: 4, expected: 4 },
    { quantity: 1, max: 5, expected: 1 },
    { quantity: 5, max: 0, expected: 1 },
  ])("$quantity with room for $max goes to $expected", ({ quantity, max, expected }) => {
    expect(oneLess(quantity, max)).toBe(expected);
  });
});

describe("stockWarning", () => {
  it("is null while the line fits, including products without sizes", () => {
    expect(stockWarning(line({ quantity: 5 }))).toBeNull();
    expect(stockWarning(line({ size: null, quantity: 5 }))).toBeNull();
  });

  it("names the size that is over its stock", () => {
    expect(stockWarning(line({ quantity: 6 }))).toBe("Only 5 left in size Small");
    expect(stockWarning(line({ size: null, quantity: 6 }))).toBe("Only 5 left in stock");
  });

  // Stock is per size now: other sizes in the bag don't use it up.
  it("doesn't count other sizes of the same product", () => {
    const small = line({ quantity: 3, stock: 3 });
    const medium = line({ size: "Medium", quantity: 3, stock: 4 });
    expect([small, medium].map(stockWarning)).toEqual([null, null]);
  });

  it("says a sold-out size or product has to be removed", () => {
    expect(stockWarning(line({ stock: 0 }))).toBe("Size Small is sold out. Remove it to check out.");
    expect(stockWarning(line({ size: null, stock: 0 }))).toBe("Sold out. Remove it to check out.");
  });
});

import { describe, expect, it } from "vitest";
import { oneLess, parseCartChange, sameLine, stockWarning, withFreshStock, withLine } from "@/lib/cart";
import type { CartItem } from "@/types";

const line = (patch: Partial<CartItem>): CartItem => ({
  id: 1,
  name: "Silk Pleat Top",
  category: "tops",
  subcategory: null,
  folder: "Tops",
  price: 1490,
  stock: 5,
  isActive: true,
  reorderLevel: 5,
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

describe("withLine", () => {
  // The product as quick view passes it: price and stock are the chosen size's.
  const { quantity: _q, size: _s, ...product } = line({});

  it("adds a new line, capped at the stock", () => {
    expect(withLine([], product, "Small", 2, "add")).toEqual([line({ quantity: 2 })]);
    expect(withLine([], product, "Small", 9, "add")).toEqual([line({ quantity: 5 })]);
  });

  it("adds onto the same product in the same size, never above the stock", () => {
    expect(withLine([line({ quantity: 1 })], product, "Small", 2, "add")).toEqual([line({ quantity: 3 })]);
    expect(withLine([line({ quantity: 4 })], product, "Small", 3, "add")).toEqual([line({ quantity: 5 })]);
  });

  it("keeps other sizes as their own lines", () => {
    const bag = [line({ quantity: 1 })];
    expect(withLine(bag, product, "Medium", 2, "add")).toEqual([line({ quantity: 1 }), line({ size: "Medium", quantity: 2 })]);
  });

  // Buy Now: bag has 1, shopper picks 2, checkout shows 2.
  it("set makes the line exactly the picked quantity", () => {
    expect(withLine([line({ quantity: 1 })], product, "Small", 2, "set")).toEqual([line({ quantity: 2 })]);
    expect(withLine([line({ quantity: 4 })], product, "Small", 1, "set")).toEqual([line({ quantity: 1 })]);
    expect(withLine([], product, "Small", 2, "set")).toEqual([line({ quantity: 2 })]);
    expect(withLine([], product, "Small", 9, "set")).toEqual([line({ quantity: 5 })]);
  });

  // Stock went down since the line was added: the line comes down to it (quick view blocks this add).
  it("brings a line above the current stock down to it", () => {
    expect(withLine([line({ quantity: 5 })], { ...product, stock: 3 }, "Small", 1, "add")).toEqual([line({ quantity: 3 })]);
  });

  it("leaves the bag unchanged when nothing is in stock", () => {
    const bag = [line({ stock: 0 })];
    expect(withLine(bag, { ...product, stock: 0 }, "Small", 1, "add")).toBe(bag);
    expect(withLine([], { ...product, stock: 0 }, "Small", 1, "set")).toEqual([]);
  });
});

describe("withFreshStock", () => {
  it("takes stock and price from the server and keeps the shopper's quantities", () => {
    const bag = [line({ quantity: 3 }), line({ size: "Medium", quantity: 1 })];
    const fresh = [line({ quantity: 1, stock: 2, price: 1290 }), line({ size: "Medium", quantity: 1, stock: 0 })];
    expect(withFreshStock(bag, fresh)).toEqual([
      line({ quantity: 3, stock: 2, price: 1290 }),
      line({ size: "Medium", quantity: 1, stock: 0 }),
    ]);
  });

  it("keeps lines the server's copy doesn't have yet", () => {
    const bag = [line({ quantity: 2 }), line({ id: 2, quantity: 1 })];
    expect(withFreshStock(bag, [line({ stock: 1 })])).toEqual([line({ quantity: 2, stock: 1 }), line({ id: 2, quantity: 1 })]);
  });

  it("doesn't mix up a product without a size and the same product in a size", () => {
    const bag = [line({ size: null, quantity: 1 })];
    expect(withFreshStock(bag, [line({ stock: 0 })])).toEqual(bag);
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

describe("parseCartChange", () => {
  it("accepts an add of at least 1 and a set of 0 or more", () => {
    expect(parseCartChange({ productId: 3, size: " Small ", quantity: 2, mode: "add" })).toEqual({
      productId: 3,
      size: "Small",
      quantity: 2,
      mode: "add",
    });
    expect(parseCartChange({ productId: 3, quantity: 0, mode: "set" })).toEqual({
      productId: 3,
      size: null,
      quantity: 0,
      mode: "set",
    });
  });

  it("treats an empty size as no size", () => {
    expect(parseCartChange({ productId: 3, size: "  ", quantity: 1, mode: "add" })).toMatchObject({ size: null });
  });

  it("refuses an unknown mode, a bad product id and bad quantities", () => {
    expect(parseCartChange({ productId: 3, quantity: 1, mode: "replace" })).toHaveProperty("error");
    expect(parseCartChange({ productId: "x", quantity: 1, mode: "add" })).toHaveProperty("error");
    expect(parseCartChange({ productId: 3, quantity: 0, mode: "add" })).toHaveProperty("error");
    expect(parseCartChange({ productId: 3, quantity: -1, mode: "set" })).toHaveProperty("error");
    expect(parseCartChange({ productId: 3, quantity: 1.5, mode: "set" })).toHaveProperty("error");
    expect(parseCartChange({ productId: 3, quantity: 1000, mode: "set" })).toHaveProperty("error");
    expect(parseCartChange(undefined)).toHaveProperty("error");
  });
});

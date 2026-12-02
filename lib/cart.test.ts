import { describe, expect, it } from "vitest";
import { oneLess, roomFor, stockWarning } from "@/lib/cart";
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
  features: null,
  stylingTip: null,
  imageUrl: null,
  quantity: 1,
  size: "Small",
  ...patch,
});

describe("roomFor", () => {
  it("is the whole stock when the product has one line", () => {
    const small = line({});
    expect(roomFor([small, line({ id: 2, quantity: 4 })], small)).toBe(5);
  });

  it("counts other sizes of the same product", () => {
    const small = line({ quantity: 3 });
    const medium = line({ size: "Medium", quantity: 3 });
    expect(roomFor([small, medium], small)).toBe(2);
  });

  it("never goes below zero", () => {
    const small = line({ stock: 2 });
    expect(roomFor([small, line({ stock: 2, size: "Medium", quantity: 5 })], small)).toBe(0);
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
    const bag = line({ size: null, quantity: 5 });
    expect(stockWarning([bag], bag)).toBeNull();
  });

  it("warns about a single line over stock", () => {
    const small = line({ quantity: 6 });
    expect(stockWarning([small], small)).toBe("Only 5 left in stock");
  });

  it("warns on both sizes when together they're over stock, and clears when one is lowered", () => {
    const small = line({ quantity: 3 });
    const medium = line({ size: "Medium", quantity: 3 });
    expect(stockWarning([small, medium], small)).toBe("Only 5 left across all sizes");
    expect(stockWarning([small, medium], medium)).toBe("Only 5 left across all sizes");

    const fixed = [line({ quantity: 2 }), medium];
    expect(fixed.map((i) => stockWarning(fixed, i))).toEqual([null, null]);
  });

  it("asks to remove a size when there are more sizes than pieces left", () => {
    const small = line({ stock: 1 });
    const medium = line({ stock: 1, size: "Medium" });
    expect(stockWarning([small, medium], small)).toBe("Only 1 left across all sizes. Remove a size.");
    expect(stockWarning([small], small)).toBeNull();
  });

  it("says a sold-out product has to be removed", () => {
    const small = line({ stock: 0 });
    expect(stockWarning([small], small)).toBe("Sold out. Remove it to check out.");
  });
});

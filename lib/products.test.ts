import { describe, expect, it } from "vitest";
import { parseSizes, serializeProduct, sizeDetails, sizeLabel, usualSizes } from "@/lib/products";
import type { Row } from "@/types/supabase";

const row = (size: string, price = "", stock = "") => ({ size, price, stock });

describe("parseSizes", () => {
  it("turns the form's rows into sizes, trimming them", () => {
    expect(parseSizes([row(" Small ", "", "4"), row("50ml", "1890.50", "2")])).toEqual([
      { size: "Small", price: null, stock: 4 },
      { size: "50ml", price: 1890.5, stock: 2 },
    ]);
  });

  // The API receives the same rows as numbers, and null for "the product's price".
  it("accepts numbers and null as well as strings", () => {
    expect(parseSizes([{ size: "M", price: null, stock: 3 }, { size: "L", price: 1500, stock: 0 }])).toEqual([
      { size: "M", price: null, stock: 3 },
      { size: "L", price: 1500, stock: 0 },
    ]);
  });

  it("skips blank rows, and an empty stock means 0", () => {
    expect(parseSizes([])).toEqual([]);
    expect(parseSizes([row(""), row("  ", " ", " ")])).toEqual([]);
    expect(parseSizes([row("Small"), row(""), row("Large", "", "1")])).toEqual([
      { size: "Small", price: null, stock: 0 },
      { size: "Large", price: null, stock: 1 },
    ]);
  });

  it("refuses a row without a size", () => {
    expect(parseSizes([row("", "1890")])).toBe("Every size row needs a size, e.g. Small or 50ml.");
    expect(parseSizes([row(" ", "", "3")])).toBe("Every size row needs a size, e.g. Small or 50ml.");
  });

  it("refuses a size listed twice, ignoring case and spaces", () => {
    expect(parseSizes([row("Small"), row("small ")])).toBe('Size "small" is listed twice.');
  });

  it.each(["0", "-5", "abc", "100000000"])("refuses the price %j", (price) => {
    expect(parseSizes([row("50ml", price)])).toBe(
      'Size "50ml" needs a price above 0, or leave it empty to use the product\'s price.'
    );
  });

  it.each(["-1", "1.5", "abc"])("refuses the stock %j", (stock) => {
    expect(parseSizes([row("Small", "", stock)])).toBe('Size "Small" needs a stock of 0 or more, in whole numbers.');
  });

  it("refuses something that isn't a list", () => {
    expect(parseSizes({ Small: 3 })).toBe("Sizes must be a list.");
  });
});

describe("sizeDetails", () => {
  const top = {
    price: 1490,
    stock: 7,
    sizes: [
      { size: "Small", price: null, stock: 4 },
      { size: "Large", price: 1690, stock: 3 },
    ],
  };

  it("gives the size's stock, and its price or the product's", () => {
    expect(sizeDetails(top, "Small")).toEqual({ price: 1490, stock: 4 });
    expect(sizeDetails(top, "Large")).toEqual({ price: 1690, stock: 3 });
  });

  it("has no stock for a size the product doesn't have", () => {
    expect(sizeDetails(top, "XL")).toEqual({ price: 1490, stock: 0 });
    expect(sizeDetails(top, null)).toEqual({ price: 1490, stock: 0 });
  });

  it("uses the product itself when it has no sizes", () => {
    expect(sizeDetails({ price: 990, stock: 20, sizes: [] }, null)).toEqual({ price: 990, stock: 20 });
  });
});

describe("usual sizes", () => {
  it("goes by subcategory, then category", () => {
    expect(usualSizes({ category: "shoes", subcategory: "heels" })).toContain("39");
    expect(usualSizes({ category: "tops", subcategory: null })).toEqual(["Small", "Medium", "Large"]);
    expect(usualSizes({ category: "accessories", subcategory: "earrings" })).toEqual([]);
    expect(sizeLabel({ category: "accessories", subcategory: "rings" })).toBe("Ring Size");
    expect(sizeLabel({ category: "accessories", subcategory: "handbags" })).toBe("Size");
  });
});

describe("serializeProduct", () => {
  const product: Row<"products"> = {
    id: 1,
    name: "Silk Pleat Top",
    category: "tops",
    subcategory: null,
    price: 1490,
    stock: 7,
    overview: null,
    is_active: true,
    reorder_level: 5,
    styling_tip: null,
    image_url: null,
    created_at: "",
    updated_at: "",
  };
  const size = (s: string, sort_order: number, stock: number, price: number | null = null) => ({
    id: sort_order,
    product_id: 1,
    size: s,
    price,
    stock,
    sort_order,
  });

  it("lists sizes in display order", () => {
    const result = serializeProduct({ ...product, product_sizes: [size("Large", 3, 3, 1690), size("Small", 1, 4)] });
    expect(result.sizes).toEqual([
      { size: "Small", price: null, stock: 4 },
      { size: "Large", price: 1690, stock: 3 },
    ]);
  });

  it("has no sizes when none were loaded", () => {
    expect(serializeProduct(product).sizes).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { parseProductInput } from "@/lib/productInput";

const base = { name: "Linen Top", category: "tops", price: "499", stock: "3" };

describe("parseProductInput", () => {
  it("parses a valid product", () => {
    const result = parseProductInput(base);
    expect(typeof result).toBe("object");
    if (typeof result === "string") return;
    expect(result.data).toMatchObject({ name: "Linen Top", category: "tops", subcategory: null, price: 499, stock: 3 });
    expect(result.image).toBeNull();
  });

  it("enforces the category/subcategory pairing", () => {
    expect(parseProductInput({ ...base, category: "hats" })).toBe("Please choose a valid category.");
    expect(parseProductInput({ ...base, category: "shoes" })).toBe("Please choose a valid subcategory.");
    expect(parseProductInput({ ...base, subcategory: "heels" })).toBe("Please choose a valid subcategory.");
    expect(typeof parseProductInput({ ...base, category: "Shoes", subcategory: "Heels" })).toBe("object");
  });

  it("refuses a missing or empty price instead of saving 0, but accepts an explicit 0", () => {
    const { price: _price, ...noPrice } = base;
    expect(parseProductInput(noPrice)).toBe("Please enter a price.");
    expect(parseProductInput({ ...base, price: "" })).toBe("Please enter a price.");
    expect(parseProductInput({ ...base, price: "  " })).toBe("Please enter a price.");
    expect(parseProductInput({ ...base, price: null })).toBe("Please enter a price.");
    for (const price of ["0", 0]) {
      const free = parseProductInput({ ...base, price });
      if (typeof free === "string") throw new Error(free);
      expect(free.data.price).toBe(0);
    }
  });

  it("rejects negative prices and fractional or negative stock", () => {
    expect(parseProductInput({ ...base, price: "-1" })).toBe("Price must be a non-negative number.");
    expect(parseProductInput({ ...base, price: "abc" })).toBe("Price must be a non-negative number.");
    expect(parseProductInput({ ...base, stock: "1.5" })).toBe("Stock must be a non-negative whole number.");
    expect(parseProductInput({ ...base, stock: "-2" })).toBe("Stock must be a non-negative whole number.");
  });

  it("reads sizes and makes the stock their total", () => {
    const result = parseProductInput({
      ...base,
      stock: "99",
      sizes: [
        { size: "Small", price: null, stock: 4 },
        { size: "Large", price: 1690, stock: 3 },
      ],
    });
    if (typeof result === "string") throw new Error(result);
    expect(result.sizes).toEqual([
      { size: "Small", price: null, stock: 4 },
      { size: "Large", price: 1690, stock: 3 },
    ]);
    expect(result.data.stock).toBe(7);
  });

  // The admin form sends [] when every size row was removed: the single stock field counts then.
  it("treats missing or empty sizes as a product without sizes", () => {
    for (const body of [base, { ...base, sizes: [] }]) {
      const result = parseProductInput(body);
      if (typeof result === "string") throw new Error(result);
      expect(result.sizes).toEqual([]);
      expect(result.data.stock).toBe(3);
    }
  });

  it("reads the low-stock level, defaulting to 5", () => {
    for (const [value, expected] of [[undefined, 5], ["", 5], ["0", 0], [8, 8]] as const) {
      const result = parseProductInput({ ...base, reorderLevel: value });
      if (typeof result === "string") throw new Error(result);
      expect(result.data.reorder_level).toBe(expected);
    }
    for (const bad of ["-1", "2.5", "abc"]) {
      expect(parseProductInput({ ...base, reorderLevel: bad })).toBe("Low-stock level must be a whole number of 0 or more.");
    }
  });

  it("passes on a size error", () => {
    expect(parseProductInput({ ...base, sizes: [{ size: "Small", stock: -1 }] })).toBe(
      'Size "Small" needs a stock of 0 or more, in whole numbers.'
    );
  });

  it("accepts image data URLs only for allowed types", () => {
    const png = `data:image/png;base64,${Buffer.from("fake").toString("base64")}`;
    const result = parseProductInput({ ...base, image: png });
    if (typeof result === "string") throw new Error(result);
    expect(result.image?.mimeType).toBe("image/png");
    expect(parseProductInput({ ...base, image: "data:image/svg+xml;base64,AAAA" })).toBe(
      "Image must be a PNG, JPEG, WEBP or GIF."
    );
  });
});

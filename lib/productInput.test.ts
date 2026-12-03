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

  it("rejects negative prices and fractional or negative stock", () => {
    expect(parseProductInput({ ...base, price: "-1" })).toBe("Price must be a non-negative number.");
    expect(parseProductInput({ ...base, price: "abc" })).toBe("Price must be a non-negative number.");
    expect(parseProductInput({ ...base, stock: "1.5" })).toBe("Stock must be a non-negative whole number.");
    expect(parseProductInput({ ...base, stock: "-2" })).toBe("Stock must be a non-negative whole number.");
  });

  it("parses perfume size prices from JSON and rejects bad JSON", () => {
    const result = parseProductInput({ ...base, category: "perfumes", features: '{"50ml": 1890, "100ml": "2990"}' });
    if (typeof result === "string") throw new Error(result);
    expect(result.data.features).toEqual({ "50ml": 1890, "100ml": 2990 });
    expect(parseProductInput({ ...base, features: "{oops" })).toMatch(/^Features must be JSON/);
  });

  // The admin form sends size prices as an object, and {} when every size row was removed.
  it("keeps size prices sent as an object and stores {} as no size prices", () => {
    const sized = parseProductInput({ ...base, features: { "50ml": 1890 } });
    if (typeof sized === "string") throw new Error(sized);
    expect(sized.data.features).toEqual({ "50ml": 1890 });

    const none = parseProductInput({ ...base, features: {} });
    if (typeof none === "string") throw new Error(none);
    expect(none.data.features).toBeNull();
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

import { str } from "@/lib/api";
import { isCategory, isValidSubcategory, parseSizes } from "@/lib/products";
import type { ProductSize } from "@/types";
import type { Database } from "@/types/supabase";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_DATA_URL = /^data:(image\/(?:png|jpe?g|webp|gif));base64,(.+)$/;

export interface ParsedImage {
  mimeType: string;
  data: Uint8Array<ArrayBuffer>;
}

export type ProductInput = {
  data: Database["public"]["Tables"]["products"]["Insert"];
  /** Saved with set_product_sizes; empty for a product without sizes. */
  sizes: ProductSize[];
  image: ParsedImage | null;
};

/** Validates an admin create/update payload. Returns an error message on failure. */
export function parseProductInput(body: unknown): ProductInput | string {
  const b = (body ?? {}) as Record<string, unknown>;

  const name = str(b.name);
  if (!name) return "Product name is required.";

  const category = str(b.category).toLowerCase();
  if (!isCategory(category)) return "Please choose a valid category.";
  const subcategory = str(b.subcategory).toLowerCase() || null;
  if (!isValidSubcategory(category, subcategory)) return "Please choose a valid subcategory.";

  // Number("") and Number(null) are 0: an empty price must not save as ₱0.
  if (b.price == null || (typeof b.price === "string" && !b.price.trim())) return "Please enter a price.";
  const price = Number(b.price);
  if (!Number.isFinite(price) || price < 0) return "Price must be a non-negative number.";

  const sizes = parseSizes(b.sizes ?? []);
  if (typeof sizes === "string") return sizes;

  // With sizes, the product's stock is their total (the database keeps it that way too).
  const stock = sizes.length ? sizes.reduce((sum, s) => sum + s.stock, 0) : Number(b.stock ?? 0);
  if (!Number.isInteger(stock) || stock < 0) return "Stock must be a non-negative whole number.";

  // Empty means the default of 5 (the same "under 5" rule as the low-stock report).
  const reorderLevel = b.reorderLevel == null || b.reorderLevel === "" ? 5 : Number(b.reorderLevel);
  if (!Number.isInteger(reorderLevel) || reorderLevel < 0) return "Low-stock level must be a whole number of 0 or more.";

  let image: ParsedImage | null = null;
  if (typeof b.image === "string" && b.image) {
    const match = IMAGE_DATA_URL.exec(b.image);
    if (!match) return "Image must be a PNG, JPEG, WEBP or GIF.";
    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length > MAX_IMAGE_BYTES) return "Image must be 5 MB or smaller.";
    image = { mimeType: match[1], data: new Uint8Array(buffer) };
  }

  return {
    data: {
      name,
      category,
      subcategory,
      price,
      stock,
      overview: str(b.overview) || null,
      styling_tip: str(b.stylingTip) || null,
      reorder_level: reorderLevel,
      image_url: str(b.imageUrl) || null,
    },
    sizes,
    image,
  };
}

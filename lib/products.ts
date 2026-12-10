import type { Category, Product, ProductSize } from "@/types";
import type { Row } from "@/types/supabase";

export const SHIPPING_COST = 100;

/** Embeds a product's sizes in a products query: supabase.from("products").select(PRODUCT_WITH_SIZES). */
export const PRODUCT_WITH_SIZES = "*, product_sizes(*)";

export const CATEGORIES: Record<Category, string[]> = {
  tops: [],
  bottoms: [],
  vestments: ["capes", "cloaks", "robes"],
  dresses: [],
  perfumes: [],
  shoes: ["sandals", "heels", "flats"],
  accessories: ["handbags", "earrings", "necklace", "bracelets", "rings"],
};

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && value in CATEGORIES;
}

export function isValidSubcategory(category: Category, subcategory: string | null) {
  const subs = CATEGORIES[category];
  return subcategory === null ? subs.length === 0 : subs.includes(subcategory);
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function folderLabel(category: string, subcategory: string | null) {
  return subcategory
    ? `${capitalize(category)} > ${capitalize(subcategory)}`
    : capitalize(category);
}

/** Storefront URL for a product's listing page. */
export function productListPath(p: Pick<Product, "category" | "subcategory">) {
  return p.subcategory ? `/${p.category}/${p.subcategory}` : `/${p.category}`;
}

/** Size label and the usual sizes per subcategory or category, offered as a starting point in the admin form. */
const USUAL_SIZES: Record<string, { label: string; sizes: string[] }> = {
  flats: { label: "Size", sizes: ["36", "37", "38", "39", "40", "41"] },
  heels: { label: "Size", sizes: ["36", "37", "38", "39", "40", "41"] },
  sandals: { label: "Size", sizes: ["36", "37", "38", "39", "40", "41"] },
  perfumes: { label: "Size", sizes: ["30ml", "50ml", "75ml", "100ml"] },
  necklace: { label: "Length", sizes: ["14 inches", "16 inches", "18 inches", "20 inches", "24 inches"] },
  bracelets: {
    label: "Wrist Size",
    sizes: ["Small (6–6.5 inches)", "Medium (6.5–7 inches)", "Large (7–7.5 inches)"],
  },
  rings: { label: "Ring Size", sizes: ["5", "5.5", "6", "6.5", "7", "7.5", "8", "8.5"] },
  tops: { label: "Size", sizes: ["Small", "Medium", "Large"] },
  bottoms: { label: "Size", sizes: ["Small", "Medium", "Large"] },
  dresses: { label: "Size", sizes: ["Small", "Medium", "Large"] },
  capes: { label: "Size", sizes: ["Small", "Medium", "Large"] },
  cloaks: { label: "Size", sizes: ["Small", "Medium", "Large"] },
  robes: { label: "Size", sizes: ["Small", "Medium", "Large"] },
};

type Kind = { category: string; subcategory: string | null };

/** "Size", "Length", "Ring Size"... for the size picker. */
export const sizeLabel = (p: Kind) => USUAL_SIZES[p.subcategory ?? p.category]?.label ?? "Size";

/** The usual sizes for this kind of product; empty for earrings and handbags. */
export const usualSizes = (p: Kind) => USUAL_SIZES[p.subcategory ?? p.category]?.sizes ?? [];

/** Price and stock of one size of a product, or of the product itself when it has no sizes. An unknown size has no stock. */
export function sizeDetails(product: Pick<Product, "price" | "stock" | "sizes">, size: string | null) {
  if (product.sizes.length === 0) return { price: product.price, stock: product.stock };
  const match = product.sizes.find((s) => s.size === size);
  return { price: match?.price ?? product.price, stock: match?.stock ?? 0 };
}

/** One row of the admin product form's sizes, as typed. */
export interface SizeRow {
  size: string;
  price: string;
  stock: string;
}

const text = (value: unknown) => (typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "");

/**
 * Checks a product's sizes: the admin form's rows (strings) or the same rows as numbers.
 * Blank rows are skipped; an empty price means the product's price and an empty stock means 0.
 * Returns an error message for a row without a size, a size listed twice, a price that isn't
 * above 0, or a stock that isn't a whole number of 0 or more.
 */
export function parseSizes(rows: unknown): ProductSize[] | string {
  if (!Array.isArray(rows)) return "Sizes must be a list.";
  const sizes: ProductSize[] = [];
  const seen = new Set<string>();
  for (const row of rows as Record<string, unknown>[]) {
    const size = text(row?.size);
    const price = text(row?.price);
    const stock = text(row?.stock);
    if (!size && !price && !stock) continue;
    if (!size) return "Every size row needs a size, e.g. Small or 50ml.";
    if (seen.has(size.toLowerCase())) return `Size "${size}" is listed twice.`;
    seen.add(size.toLowerCase());

    const priceValue = price === "" ? null : Number(price);
    // The database stores up to 99,999,999.99.
    if (priceValue !== null && (!Number.isFinite(priceValue) || priceValue <= 0 || priceValue >= 1e8)) {
      return `Size "${size}" needs a price above 0, or leave it empty to use the product's price.`;
    }
    const stockValue = stock === "" ? 0 : Number(stock);
    if (!Number.isInteger(stockValue) || stockValue < 0) {
      return `Size "${size}" needs a stock of 0 or more, in whole numbers.`;
    }
    sizes.push({ size, price: priceValue, stock: stockValue });
  }
  return sizes;
}

type ProductRow = Row<"products"> & { product_sizes?: Row<"product_sizes">[] | null };

export function serializeProduct(row: ProductRow): Product {
  const sizes = [...(row.product_sizes ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((s) => ({ size: s.size, price: s.price === null ? null : Number(s.price), stock: s.stock }));
  return {
    id: row.id,
    name: row.name,
    category: row.category as Category,
    subcategory: row.subcategory,
    folder: folderLabel(row.category, row.subcategory),
    price: Number(row.price),
    stock: row.stock,
    overview: row.overview,
    sizes,
    stylingTip: row.styling_tip,
    imageUrl: row.image_url,
    isActive: row.is_active,
    reorderLevel: row.reorder_level,
  };
}

/** Normalizes a stored image path into something next/image can load. */
export function imageSrc(url: string | null | undefined) {
  if (!url) return "/images/placeholder.svg";
  if (url.startsWith("http") || url.startsWith("/")) return url;
  return "/" + url.replace(/^public\//, "");
}

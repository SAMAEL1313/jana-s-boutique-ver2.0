import type { Category, Product } from "@/types";
import type { Row } from "@/types/supabase";

export const SHIPPING_COST = 100;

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

export function parseFeatures(value: unknown): Record<string, number> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>)
    .map(([k, v]) => [k, Number(v)] as const)
    .filter(([, v]) => Number.isFinite(v));
  return entries.length ? Object.fromEntries(entries) : null;
}

/** One row of the admin product form's size prices. */
export interface SizeRow {
  size: string;
  price: string;
}

/**
 * Turns the admin form's size rows into `features` ({ "50ml": 1890 }). Blank rows are skipped.
 * Returns an error message for a row without a size, a size listed twice, or a price that isn't above 0.
 */
export function sizePrices(rows: SizeRow[]): Record<string, number> | string {
  const prices: Record<string, number> = {};
  const seen = new Set<string>();
  for (const row of rows) {
    const size = row.size.trim();
    const price = row.price.trim();
    if (!size && !price) continue;
    if (!size) return "Every size price needs a size, e.g. 50ml.";
    if (seen.has(size.toLowerCase())) return `Size "${size}" is listed twice.`;
    seen.add(size.toLowerCase());
    // Number("") is 0, so a blank price is refused here too.
    const value = Number(price);
    if (!Number.isFinite(value) || value <= 0) return `Size "${size}" needs a price above 0.`;
    prices[size] = value;
  }
  return prices;
}

export function serializeProduct(row: Row<"products">): Product {
  return {
    id: row.id,
    name: row.name,
    category: row.category as Category,
    subcategory: row.subcategory,
    folder: folderLabel(row.category, row.subcategory),
    price: Number(row.price),
    stock: row.stock,
    overview: row.overview,
    features: parseFeatures(row.features),
    stylingTip: row.styling_tip,
    imageUrl: row.image_url,
  };
}

/** Normalizes a stored image path into something next/image can load. */
export function imageSrc(url: string | null | undefined) {
  if (!url) return "/images/placeholder.svg";
  if (url.startsWith("http") || url.startsWith("/")) return url;
  return "/" + url.replace(/^public\//, "");
}

import type { CartItem, Product } from "@/types";

type Line = Pick<CartItem, "id" | "size">;

/** A bag line is one product in one size. */
export const sameLine = (a: Line, b: Line) => a.id === b.id && a.size === b.size;

/**
 * The bag with this product in this size put in. "add" adds `quantity` to what's there; "set" makes the line
 * exactly `quantity` (Buy Now). Never above `product.stock` (the size's stock); unchanged if nothing fits.
 */
export function withLine(
  bag: CartItem[],
  product: Product,
  size: string | null,
  quantity: number,
  mode: "add" | "set"
): CartItem[] {
  const existing = bag.find((item) => sameLine(item, { id: product.id, size }));
  const wanted = mode === "add" && existing ? existing.quantity + quantity : quantity;
  const fits = Math.min(wanted, product.stock);
  if (fits < 1) return bag;
  if (existing) return bag.map((item) => (item === existing ? { ...item, quantity: fits } : item));
  return [...bag, { ...product, quantity: fits, size }];
}

/** The bag with each line's stock and price taken from `fresh` (the server's copy); quantities stay as they are. */
export function withFreshStock(bag: CartItem[], fresh: CartItem[]): CartItem[] {
  return bag.map((item) => {
    const match = fresh.find((f) => sameLine(f, item));
    return match ? { ...item, stock: match.stock, price: match.price } : item;
  });
}

/** One less than `quantity`, or straight down to `max` when that's lower, but never below 1. */
export const oneLess = (quantity: number, max: number) => Math.max(1, Math.min(quantity - 1, max));

/** What's wrong with this line's quantity, or null if it can be bought. Each size has its own stock (`line.stock`). */
export function stockWarning(line: CartItem): string | null {
  if (line.stock <= 0) return line.size ? `Size ${line.size} is sold out. Remove it to check out.` : "Sold out. Remove it to check out.";
  if (line.quantity <= line.stock) return null;
  return `Only ${line.stock} left${line.size ? ` in size ${line.size}` : " in stock"}`;
}

export interface CartChange {
  productId: number;
  size: string | null;
  quantity: number;
  mode: "add" | "set";
}

/** One bag change from a PATCH body, or an error message. "add" needs at least 1; "set" allows 0 (remove). */
export function parseCartChange(body: unknown): CartChange | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const productId = Number(b.productId);
  const quantity = Number(b.quantity);
  const mode = b.mode;
  if (mode !== "add" && mode !== "set") return { error: "Invalid bag change." };
  if (!Number.isInteger(productId) || productId < 1) return { error: "Invalid bag change." };
  if (!Number.isInteger(quantity) || quantity < (mode === "add" ? 1 : 0) || quantity > 999) {
    return { error: "Invalid quantity." };
  }
  const size = typeof b.size === "string" && b.size.trim() ? b.size.trim() : null;
  return { productId, size, quantity, mode };
}

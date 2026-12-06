import type { CartItem } from "@/types";

type Line = Pick<CartItem, "id" | "size">;

/** A bag line is one product in one size. */
export const sameLine = (a: Line, b: Line) => a.id === b.id && a.size === b.size;

/** One less than `quantity`, or straight down to `max` when that's lower, but never below 1. */
export const oneLess = (quantity: number, max: number) => Math.max(1, Math.min(quantity - 1, max));

/** What's wrong with this line's quantity, or null if it can be bought. Each size has its own stock (`line.stock`). */
export function stockWarning(line: CartItem): string | null {
  if (line.stock <= 0) return line.size ? `Size ${line.size} is sold out. Remove it to check out.` : "Sold out. Remove it to check out.";
  if (line.quantity <= line.stock) return null;
  return `Only ${line.stock} left${line.size ? ` in size ${line.size}` : " in stock"}`;
}

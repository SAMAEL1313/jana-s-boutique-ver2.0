import type { CartItem } from "@/types";

type Line = Pick<CartItem, "id" | "size">;

/** A bag line is one product in one size. */
export const sameLine = (a: Line, b: Line) => a.id === b.id && a.size === b.size;

/** The most this line can hold. Stock is per product, so other sizes of it in the bag use up the same stock. */
export function roomFor(items: CartItem[], line: CartItem): number {
  const otherSizes = items
    .filter((i) => i.id === line.id && !sameLine(i, line))
    .reduce((sum, i) => sum + i.quantity, 0);
  return Math.max(0, line.stock - otherSizes);
}

/** One less than `quantity`, or straight down to `max` when that's lower, but never below 1. */
export const oneLess = (quantity: number, max: number) => Math.max(1, Math.min(quantity - 1, max));

/** What's wrong with this line's quantity, or null if it can be bought. */
export function stockWarning(items: CartItem[], line: CartItem): string | null {
  if (line.stock <= 0) return "Sold out. Remove it to check out.";
  if (line.quantity <= roomFor(items, line)) return null;
  const sizes = items.filter((i) => i.id === line.id);
  // More sizes than pieces: lowering quantities can't fix that, only removing a size can.
  if (sizes.length > line.stock) return `Only ${line.stock} left across all sizes. Remove a size.`;
  return `Only ${line.stock} left${sizes.length > 1 ? " across all sizes" : " in stock"}`;
}

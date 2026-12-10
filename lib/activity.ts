import type { Json } from "@/types/supabase";

/** One audit_log row, with the product name or order number looked up by the API. */
export interface ActivityEntry {
  id: number;
  tableName: string;
  rowId: number;
  action: "insert" | "update" | "delete";
  changes: Json;
  createdAt: string;
  /** Product name or order number, when the row still exists. */
  label: string | null;
}

const FIELD_NAMES: Record<string, string> = {
  name: "name",
  price: "price",
  category: "category",
  subcategory: "subcategory",
  overview: "overview",
  styling_tip: "styling tip",
  image_url: "photo",
  reorder_level: "low-stock level",
};

const show = (value: Json | undefined) =>
  value === null || value === undefined || value === "" ? "none" : typeof value === "string" ? value : JSON.stringify(value);

/** A plain-English line for one admin change, e.g. "Order ORD-1 marked paid". */
export function describeActivity(entry: ActivityEntry): string {
  const changes = (entry.changes ?? {}) as Record<string, Json>;

  if (entry.tableName === "products") {
    const product = entry.label ?? (typeof changes.name === "string" ? changes.name : `product #${entry.rowId}`);
    if (entry.action === "insert") return `Added product ${product}`;
    if (entry.action === "delete") return `Deleted product ${product}`;
    const parts: string[] = [];
    for (const [field, pair] of Object.entries(changes)) {
      const [before, after] = Array.isArray(pair) ? pair : [undefined, pair];
      if (field === "is_active") parts.push(after === false ? "hidden from the store" : "shown in the store again");
      else if (field === "image_url") parts.push("photo changed");
      else if (field === "overview" || field === "styling_tip") parts.push(`${FIELD_NAMES[field]} edited`);
      else if (FIELD_NAMES[field]) parts.push(`${FIELD_NAMES[field]} ${show(before)} → ${show(after)}`);
    }
    return parts.length ? `${product}: ${parts.join(", ")}` : `Edited product ${product}`;
  }

  if (entry.tableName === "orders") {
    const order = `Order ${entry.label ?? `#${entry.rowId}`}`;
    const parts: string[] = [];
    const status = changes.status;
    if (Array.isArray(status)) parts.push(`${show(status[0])} → ${show(status[1])}`);
    const payment = changes.payment_status;
    if (Array.isArray(payment)) {
      const after = payment[1];
      parts.push(
        after === "paid"
          ? "marked paid"
          : after === "unpaid"
            ? "payment undone"
            : after === "refund_due"
              ? "refund due"
              : after === "refunded"
                ? "marked refunded"
                : `payment ${show(payment[0])} → ${show(after)}`
      );
    }
    return parts.length ? `${order}: ${parts.join(", ")}` : `${order} changed`;
  }

  return `${entry.tableName} #${entry.rowId} ${entry.action}`;
}

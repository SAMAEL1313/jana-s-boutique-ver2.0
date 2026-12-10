import type { OrderDTO, OrderStatus, PaymentStatus } from "@/types";

// The database triggers (supabase/migrations) enforce these rules. The helpers here
// only decide which controls to show, so a refused change is rare.

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  paid: "Paid",
  refund_due: "Refund due",
  refunded: "Refunded",
};

type OrderState = Pick<OrderDTO, "status" | "paymentStatus">;

/** The one status an order can move forward to, or null. Cancelling is separate. */
export function nextStatus(status: OrderStatus): "shipped" | "delivered" | null {
  if (status === "pending") return "shipped";
  if (status === "shipped") return "delivered";
  return null;
}

/** Why the order can't move forward yet, or null if it can. */
export function forwardBlocked(order: OrderState): string | null {
  if (order.status === "pending" && order.paymentStatus !== "paid") return "Mark the payment as received before shipping.";
  return null;
}

export const canCancel = (status: OrderStatus) => status === "pending" || status === "shipped";

/** The payment buttons the admin sees for this order. */
export function paymentActions(order: OrderState): { label: string; value: "paid" | "unpaid" | "refunded" }[] {
  if (order.status === "pending" && order.paymentStatus === "unpaid") return [{ label: "Mark as paid", value: "paid" }];
  if (order.status === "pending" && order.paymentStatus === "paid") return [{ label: "Undo paid", value: "unpaid" }];
  if (order.status === "cancelled" && order.paymentStatus === "refund_due") return [{ label: "Mark refunded", value: "refunded" }];
  return [];
}

/** What the customer sees about the payment, or null when there's nothing to say. */
export function customerPaymentNote(order: OrderState): string | null {
  if (order.paymentStatus === "unpaid" && order.status === "pending") return "Awaiting payment confirmation";
  if (order.paymentStatus === "refund_due") return "Refund in progress";
  if (order.paymentStatus === "refunded") return "Refunded";
  return null;
}

// ---------- input from the admin and the checkout ----------

/** A GCash reference number: digits only, 8 to 20 long (also fits QR PH later). Same rule as the database. */
export const PAYMENT_REFERENCE_PATTERN = /^[0-9]{8,20}$/;

/** The reference without spaces, or an error message. */
export function parsePaymentReference(value: unknown): string | { error: string } {
  const reference = typeof value === "string" ? value.replace(/\s+/g, "") : "";
  if (!reference) return { error: "Enter the GCash reference number of your payment." };
  if (!PAYMENT_REFERENCE_PATTERN.test(reference)) {
    return { error: "The reference number should be 8 to 20 digits, as shown in your GCash receipt." };
  }
  return reference;
}

export type OrderChange =
  | { kind: "status"; status: "shipped" | "delivered" }
  | { kind: "payment"; paymentStatus: "paid" | "unpaid" | "refunded" };

/** The admin's change from a PATCH body ({ status } or { paymentStatus }), or an error message. */
export function parseOrderChange(body: unknown): OrderChange | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const hasStatus = b.status !== undefined;
  const hasPayment = b.paymentStatus !== undefined;
  if (hasStatus === hasPayment) return { error: "Send either a status or a payment status." };
  if (hasStatus) {
    if (b.status === "shipped" || b.status === "delivered") return { kind: "status", status: b.status };
    return { error: "Status must be shipped or delivered. Use Cancel to cancel an order." };
  }
  if (b.paymentStatus === "paid" || b.paymentStatus === "unpaid" || b.paymentStatus === "refunded") {
    return { kind: "payment", paymentStatus: b.paymentStatus };
  }
  return { error: "Payment status must be paid, unpaid or refunded." };
}

export interface RestockInput {
  productId: number;
  supplierId: number | null;
  quantity: number;
  size: string | null;
}

/** The restock form's values, or an error message. Whether the size fits the product is checked by the database. */
export function parseRestock(body: unknown): RestockInput | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const productId = Number(b.productId);
  if (!Number.isInteger(productId) || productId < 1) return { error: "Choose a product." };
  const quantity = Number(b.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) return { error: "Quantity must be a whole number more than 0." };
  if (quantity > 10000) return { error: "Quantity can be at most 10,000 at a time." };
  let supplierId: number | null = null;
  if (b.supplierId !== undefined && b.supplierId !== null && b.supplierId !== "") {
    supplierId = Number(b.supplierId);
    if (!Number.isInteger(supplierId) || supplierId < 1) return { error: "Choose a supplier from the list." };
  }
  const size = typeof b.size === "string" && b.size.trim() ? b.size.trim() : null;
  return { productId, supplierId, quantity, size };
}

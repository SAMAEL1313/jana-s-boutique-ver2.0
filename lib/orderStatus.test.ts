import { describe, expect, it } from "vitest";
import {
  canCancel,
  customerPaymentNote,
  forwardBlocked,
  nextStatus,
  parseOrderChange,
  parsePaymentReference,
  parseRestock,
  paymentActions,
} from "@/lib/orderStatus";

describe("nextStatus", () => {
  it("moves forward one step, and not past delivered or out of cancelled", () => {
    expect(nextStatus("pending")).toBe("shipped");
    expect(nextStatus("shipped")).toBe("delivered");
    expect(nextStatus("delivered")).toBeNull();
    expect(nextStatus("cancelled")).toBeNull();
  });
});

describe("forwardBlocked", () => {
  it("blocks shipping until the payment is received", () => {
    expect(forwardBlocked({ status: "pending", paymentStatus: "unpaid" })).toMatch(/payment/);
    expect(forwardBlocked({ status: "pending", paymentStatus: "paid" })).toBeNull();
    expect(forwardBlocked({ status: "shipped", paymentStatus: "paid" })).toBeNull();
  });
});

describe("canCancel", () => {
  it("allows cancelling until the order is delivered", () => {
    expect(canCancel("pending")).toBe(true);
    expect(canCancel("shipped")).toBe(true);
    expect(canCancel("delivered")).toBe(false);
    expect(canCancel("cancelled")).toBe(false);
  });
});

describe("paymentActions", () => {
  it("offers mark as paid, undo while pending, and mark refunded after a paid order is cancelled", () => {
    expect(paymentActions({ status: "pending", paymentStatus: "unpaid" }).map((a) => a.value)).toEqual(["paid"]);
    expect(paymentActions({ status: "pending", paymentStatus: "paid" }).map((a) => a.value)).toEqual(["unpaid"]);
    expect(paymentActions({ status: "cancelled", paymentStatus: "refund_due" }).map((a) => a.value)).toEqual(["refunded"]);
  });

  it("offers nothing once shipped, delivered, refunded, or cancelled unpaid", () => {
    expect(paymentActions({ status: "shipped", paymentStatus: "paid" })).toEqual([]);
    expect(paymentActions({ status: "delivered", paymentStatus: "paid" })).toEqual([]);
    expect(paymentActions({ status: "cancelled", paymentStatus: "refunded" })).toEqual([]);
    expect(paymentActions({ status: "cancelled", paymentStatus: "unpaid" })).toEqual([]);
  });
});

describe("customerPaymentNote", () => {
  it("tells the customer when the payment is still being checked or refunded", () => {
    expect(customerPaymentNote({ status: "pending", paymentStatus: "unpaid" })).toBe("Awaiting payment confirmation");
    expect(customerPaymentNote({ status: "cancelled", paymentStatus: "refund_due" })).toBe("Refund in progress");
    expect(customerPaymentNote({ status: "cancelled", paymentStatus: "refunded" })).toBe("Refunded");
  });

  it("says nothing for a paid order or a cancelled unpaid one", () => {
    expect(customerPaymentNote({ status: "shipped", paymentStatus: "paid" })).toBeNull();
    expect(customerPaymentNote({ status: "cancelled", paymentStatus: "unpaid" })).toBeNull();
  });
});

describe("parsePaymentReference", () => {
  it("accepts 8 to 20 digits and drops spaces", () => {
    expect(parsePaymentReference("1234 567 890 123")).toBe("1234567890123");
    expect(parsePaymentReference("12345678")).toBe("12345678");
    expect(parsePaymentReference("1".repeat(20))).toBe("1".repeat(20));
  });

  it("refuses missing, short, long and non-digit references", () => {
    expect(parsePaymentReference("")).toHaveProperty("error");
    expect(parsePaymentReference(undefined)).toHaveProperty("error");
    expect(parsePaymentReference("1234567")).toHaveProperty("error");
    expect(parsePaymentReference("1".repeat(21))).toHaveProperty("error");
    expect(parsePaymentReference("12345678A")).toHaveProperty("error");
    expect(parsePaymentReference(12345678)).toHaveProperty("error");
  });
});

describe("parseOrderChange", () => {
  it("reads a status or a payment status", () => {
    expect(parseOrderChange({ status: "shipped" })).toEqual({ kind: "status", status: "shipped" });
    expect(parseOrderChange({ paymentStatus: "refunded" })).toEqual({ kind: "payment", paymentStatus: "refunded" });
  });

  it("refuses cancelled (it has its own route), unknown values, both or neither", () => {
    expect(parseOrderChange({ status: "cancelled" })).toHaveProperty("error");
    expect(parseOrderChange({ status: "pending" })).toHaveProperty("error");
    expect(parseOrderChange({ paymentStatus: "refund_due" })).toHaveProperty("error");
    expect(parseOrderChange({ status: "shipped", paymentStatus: "paid" })).toHaveProperty("error");
    expect(parseOrderChange({})).toHaveProperty("error");
    expect(parseOrderChange(null)).toHaveProperty("error");
  });
});

describe("parseRestock", () => {
  it("reads the product, quantity, size and optional supplier", () => {
    expect(parseRestock({ productId: 4, quantity: "3", size: " Medium ", supplierId: "2" })).toEqual({
      productId: 4,
      quantity: 3,
      size: "Medium",
      supplierId: 2,
    });
    expect(parseRestock({ productId: 4, quantity: 1, size: null, supplierId: "" })).toEqual({
      productId: 4,
      quantity: 1,
      size: null,
      supplierId: null,
    });
  });

  it("refuses a missing product, a quantity that isn't a whole number above 0, and a bad supplier", () => {
    expect(parseRestock({ quantity: 1 })).toHaveProperty("error");
    expect(parseRestock({ productId: 4, quantity: 0 })).toHaveProperty("error");
    expect(parseRestock({ productId: 4, quantity: -2 })).toHaveProperty("error");
    expect(parseRestock({ productId: 4, quantity: 1.5 })).toHaveProperty("error");
    expect(parseRestock({ productId: 4, quantity: 10001 })).toHaveProperty("error");
    expect(parseRestock({ productId: 4, quantity: 1, supplierId: "abc" })).toHaveProperty("error");
  });
});

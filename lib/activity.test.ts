import { describe, expect, it } from "vitest";
import { describeActivity, type ActivityEntry } from "@/lib/activity";

const entry = (patch: Partial<ActivityEntry>): ActivityEntry => ({
  id: 1,
  tableName: "products",
  rowId: 7,
  action: "update",
  changes: {},
  createdAt: "2026-12-11T00:00:00Z",
  label: "Rose Blazer",
  ...patch,
});

describe("describeActivity", () => {
  it("describes product changes", () => {
    expect(describeActivity(entry({ action: "insert", changes: { name: "Rose Blazer" } }))).toBe("Added product Rose Blazer");
    expect(describeActivity(entry({ changes: { is_active: [true, false] } }))).toBe("Rose Blazer: hidden from the store");
    expect(describeActivity(entry({ changes: { is_active: [false, true] } }))).toBe("Rose Blazer: shown in the store again");
    expect(describeActivity(entry({ changes: { price: [1890, 1990], reorder_level: [5, 3] } }))).toBe(
      "Rose Blazer: price 1890 → 1990, low-stock level 5 → 3"
    );
    expect(describeActivity(entry({ changes: { overview: ["a", "b"], image_url: [null, "x.png"] } }))).toBe(
      "Rose Blazer: overview edited, photo changed"
    );
  });

  it("falls back to the id when the product is gone", () => {
    expect(describeActivity(entry({ label: null, changes: { price: [1, 2] } }))).toBe("product #7: price 1 → 2");
  });

  it("describes order status and payment changes", () => {
    const order = (changes: ActivityEntry["changes"]) => entry({ tableName: "orders", label: "ORD-1", changes });
    expect(describeActivity(order({ payment_status: ["unpaid", "paid"] }))).toBe("Order ORD-1: marked paid");
    expect(describeActivity(order({ status: ["pending", "shipped"] }))).toBe("Order ORD-1: pending → shipped");
    expect(describeActivity(order({ status: ["shipped", "cancelled"], payment_status: ["paid", "refund_due"] }))).toBe(
      "Order ORD-1: shipped → cancelled, refund due"
    );
  });
});

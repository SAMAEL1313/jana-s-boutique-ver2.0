// Tests for the API routes added for fixes 1, 3 and 4, with auth and Supabase mocked.
// They live in lib/ because every file under pages/ becomes a route in Next.js.
import type { NextApiRequest, NextApiResponse } from "next";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  requireCustomerRow: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/account", () => ({ requireCustomerRow: mocks.requireCustomerRow }));
vi.mock("@/lib/supabase", () => ({
  supabase: { rpc: mocks.rpc, from: mocks.from },
  unwrap: <T>(result: { data: T; error: unknown }) => {
    if (result.error) throw result.error;
    return result.data;
  },
}));

import cartRoute from "@/pages/api/cart";
import cancelRoute from "@/pages/api/admin/orders/[id]/cancel";
import orderRoute from "@/pages/api/admin/orders/[id]/index";
import restockRoute from "@/pages/api/admin/restock";
import suppliersRoute from "@/pages/api/admin/suppliers";

type Res = NextApiResponse & { statusCode: number; body: { success: boolean; message?: string; [key: string]: unknown } };

function call(route: (req: NextApiRequest, res: NextApiResponse) => Promise<unknown>, req: Partial<NextApiRequest>) {
  const state = { statusCode: 200, body: undefined as unknown, headersSent: false };
  const res = Object.assign(state, {
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(body: unknown) {
      state.body = body;
      state.headersSent = true;
      return res;
    },
    setHeader() {
      return res;
    },
  }) as unknown as Res;
  return route({ query: {}, body: {}, ...req } as NextApiRequest, res).then(() => res);
}

/** A Supabase query builder that resolves to `result` however it is chained. */
function query(result: { data: unknown; error: unknown }) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "order", "single", "maybeSingle"]) q[m] = vi.fn(() => q);
  q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return q;
}

const orderRow = {
  id: 7,
  order_number: "ORD-1",
  billing_id: "BILL-1",
  user_id: 3,
  email: "c@example.com",
  first_name: "C",
  last_name: "D",
  address: "A",
  city: "C",
  province: "P",
  zip: "1",
  phone: "1",
  country: "Philippines",
  payment_method: "GCash",
  shipping_cost: 100,
  total_amount: 900,
  purchase_date: "2026-12-10T00:00:00Z",
  status: "shipped",
  status_updated_at: "2026-12-10T01:00:00Z",
  payment_status: "paid",
  paid_at: "2026-12-10T00:30:00Z",
  payment_reference: "1234567890123",
  order_items: [],
};

// The guards send the error themselves and return null, like the real ones.
const signedOut = (_req: unknown, res: NextApiResponse) => {
  res.status(401).json({ success: false, message: "Please sign in." });
  return null;
};
const customer = (_req: unknown, res: NextApiResponse) => {
  res.status(403).json({ success: false, message: "Admin access required." });
  return null;
};
const admin = () => ({ id: 1, isAdmin: true });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.requireAdmin.mockImplementation(admin);
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  mocks.from.mockImplementation(() => query({ data: orderRow, error: null }));
});

describe("PATCH /api/admin/orders/[id]", () => {
  it("refuses visitors who are signed out (401) and customers (403) before touching the database", async () => {
    mocks.requireAdmin.mockImplementation(signedOut);
    expect((await call(orderRoute, { method: "PATCH", query: { id: "7" }, body: { status: "shipped" } })).statusCode).toBe(401);
    mocks.requireAdmin.mockImplementation(customer);
    expect((await call(orderRoute, { method: "PATCH", query: { id: "7" }, body: { status: "shipped" } })).statusCode).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("refuses a bad id or body with 400", async () => {
    expect((await call(orderRoute, { method: "PATCH", query: { id: "x" }, body: { status: "shipped" } })).statusCode).toBe(400);
    expect((await call(orderRoute, { method: "PATCH", query: { id: "7" }, body: { status: "cancelled" } })).statusCode).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("moves the order forward and returns it", async () => {
    const res = await call(orderRoute, { method: "PATCH", query: { id: "7" }, body: { status: "shipped" } });
    expect(mocks.rpc).toHaveBeenCalledWith("admin_set_order_status", { p_order_id: 7, p_status: "shipped" });
    expect(res.statusCode).toBe(200);
    expect(res.body.order).toMatchObject({ id: 7, status: "shipped", paymentStatus: "paid", paymentReference: "1234567890123" });
  });

  it("changes the payment status", async () => {
    await call(orderRoute, { method: "PATCH", query: { id: "7" }, body: { paymentStatus: "paid" } });
    expect(mocks.rpc).toHaveBeenCalledWith("admin_set_payment_status", { p_order_id: 7, p_payment_status: "paid" });
  });

  it("passes on a rule the database refuses (409) and an unknown order (404) with their messages", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "JB409", message: "Mark the payment as received first." } });
    const refused = await call(orderRoute, { method: "PATCH", query: { id: "7" }, body: { status: "shipped" } });
    expect(refused.statusCode).toBe(409);
    expect(refused.body.message).toBe("Mark the payment as received first.");
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "JB404", message: "Order 7 does not exist." } });
    expect((await call(orderRoute, { method: "PATCH", query: { id: "7" }, body: { status: "shipped" } })).statusCode).toBe(404);
  });

  it("turns any other database error into a 500", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000", message: "boom" } });
    expect((await call(orderRoute, { method: "PATCH", query: { id: "7" }, body: { status: "shipped" } })).statusCode).toBe(500);
  });

  it("only accepts PATCH", async () => {
    expect((await call(orderRoute, { method: "DELETE", query: { id: "7" } })).statusCode).toBe(405);
  });
});

describe("POST /api/admin/orders/[id]/cancel", () => {
  it("is admin only", async () => {
    mocks.requireAdmin.mockImplementation(customer);
    expect((await call(cancelRoute, { method: "POST", query: { id: "7" } })).statusCode).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("cancels through admin_cancel_order and returns the order", async () => {
    mocks.from.mockImplementation(() => query({ data: { ...orderRow, status: "cancelled", payment_status: "refund_due" }, error: null }));
    const res = await call(cancelRoute, { method: "POST", query: { id: "7" } });
    expect(mocks.rpc).toHaveBeenCalledWith("admin_cancel_order", { p_order_id: 7 });
    expect(res.body.order).toMatchObject({ status: "cancelled", paymentStatus: "refund_due" });
  });

  it("refuses a delivered order with 409", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "JB409", message: "Delivered orders cannot be cancelled." } });
    const res = await call(cancelRoute, { method: "POST", query: { id: "7" } });
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe("Delivered orders cannot be cancelled.");
  });
});

describe("POST /api/admin/restock", () => {
  it("is admin only", async () => {
    mocks.requireAdmin.mockImplementation(signedOut);
    expect((await call(restockRoute, { method: "POST", body: { productId: 4, quantity: 2 } })).statusCode).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("checks the quantity on the server before calling the database", async () => {
    const res = await call(restockRoute, { method: "POST", body: { productId: 4, quantity: 0 } });
    expect(res.statusCode).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("restocks one size with a supplier and returns the product", async () => {
    mocks.from.mockImplementation(() =>
      query({
        data: { id: 4, name: "Top", category: "tops", subcategory: null, price: 1000, stock: 9, overview: null, styling_tip: null, image_url: null, is_active: true, reorder_level: 5, product_sizes: [] },
        error: null,
      })
    );
    const res = await call(restockRoute, { method: "POST", body: { productId: 4, quantity: 3, size: "Small", supplierId: 2 } });
    expect(mocks.rpc).toHaveBeenCalledWith("admin_restock", { p_product_id: 4, p_supplier_id: 2, p_quantity: 3, p_size: "Small" });
    expect(res.statusCode).toBe(200);
    expect(res.body.product).toMatchObject({ id: 4, stock: 9 });
  });

  it("passes on a missing size as 400", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "JB400", message: "Choose one of this product's sizes." } });
    const res = await call(restockRoute, { method: "POST", body: { productId: 4, quantity: 3 } });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe("Choose one of this product's sizes.");
  });
});

describe("GET /api/admin/suppliers", () => {
  it("is admin only", async () => {
    mocks.requireAdmin.mockImplementation(customer);
    expect((await call(suppliersRoute, { method: "GET" })).statusCode).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("lists the suppliers", async () => {
    mocks.from.mockImplementation(() => query({ data: [{ id: 2, name: "Manila Textiles" }], error: null }));
    const res = await call(suppliersRoute, { method: "GET" });
    expect(res.body.suppliers).toEqual([{ id: 2, name: "Manila Textiles" }]);
  });
});

describe("PATCH /api/cart", () => {
  beforeEach(() => {
    mocks.requireCustomerRow.mockResolvedValue({ id: 3 });
    mocks.from.mockImplementation(() => query({ data: [], error: null }));
  });

  it("needs a signed-in customer", async () => {
    mocks.requireCustomerRow.mockImplementation(signedOut);
    expect((await call(cartRoute, { method: "PATCH", body: { productId: 4, quantity: 1, mode: "add" } })).statusCode).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("sends one line change for this customer and returns the saved bag", async () => {
    const res = await call(cartRoute, { method: "PATCH", body: { productId: 4, size: "Small", quantity: 1, mode: "add" } });
    expect(mocks.rpc).toHaveBeenCalledWith("set_cart_line", {
      p_user_id: 3,
      p_product_id: 4,
      p_size: "Small",
      p_quantity: 1,
      p_mode: "add",
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.items).toEqual([]);
  });

  it("refuses a bad change with 400 and an unavailable size with 409", async () => {
    expect((await call(cartRoute, { method: "PATCH", body: { productId: 4, quantity: 0, mode: "add" } })).statusCode).toBe(400);
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "JB409", message: "Please choose an available size for Top." } });
    const res = await call(cartRoute, { method: "PATCH", body: { productId: 4, size: "XL", quantity: 1, mode: "add" } });
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe("Please choose an available size for Top.");
  });
});

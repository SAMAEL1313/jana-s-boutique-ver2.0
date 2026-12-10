// Tests for the API routes changed on December 11 (hide/show, paging, low stock, email errors),
// with auth and Supabase mocked. They live in lib/ because every file under pages/ becomes a route.
import type { NextApiRequest, NextApiResponse } from "next";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  mailConfigured: vi.fn(),
  sendMail: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireAdmin: mocks.requireAdmin,
  isAdminEmail: () => false,
  createResetToken: () => ({ token: "t", tokenHash: "h" }),
}));
vi.mock("@/lib/rateLimit", () => ({
  checkRateLimits: async () => true,
  clientIp: () => "1.1.1.1",
  limits: { forgotEmail: () => ({}), forgotIp: () => ({}) },
}));
vi.mock("@/lib/mailer", () => ({
  mailConfigured: mocks.mailConfigured,
  sendMail: mocks.sendMail,
  resetPasswordEmail: () => "<p>reset</p>",
}));
vi.mock("@/lib/supabase", () => ({
  supabase: { rpc: mocks.rpc, from: mocks.from },
  unwrap: <T>(result: { data: T; error: unknown }) => {
    if (result.error) throw result.error;
    return result.data;
  },
}));

import forgotRoute from "@/pages/api/auth/forgot-password";
import statsRoute from "@/pages/api/admin/stats";
import ordersRoute from "@/pages/api/orders/index";
import productRoute from "@/pages/api/products/[id]";
import productsRoute from "@/pages/api/products/index";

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
  return route({ query: {}, body: {}, headers: {}, ...req } as NextApiRequest, res).then(() => res);
}

/** A Supabase query builder that records its calls and resolves to `result` however it is chained. */
function query(result: { data: unknown; error: unknown; count?: number }) {
  const q: Record<string, ReturnType<typeof vi.fn> | unknown> = {};
  for (const m of ["select", "eq", "in", "order", "range", "limit", "update", "single", "maybeSingle"]) {
    q[m] = vi.fn(() => q);
  }
  q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return q as Record<string, ReturnType<typeof vi.fn>>;
}

const productRow = {
  id: 4,
  name: "Rose Blazer",
  category: "tops",
  subcategory: null,
  price: 1890,
  stock: 3,
  overview: null,
  styling_tip: null,
  image_url: null,
  is_active: false,
  reorder_level: 5,
  created_at: "",
  updated_at: "",
  product_sizes: [],
};

const signedOut = (_req: unknown, res: NextApiResponse) => {
  res.status(401).json({ success: false, message: "Please sign in." });
  return null;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.requireAdmin.mockImplementation(() => ({ id: 1, isAdmin: true }));
  mocks.mailConfigured.mockReturnValue(true);
});

describe("GET /api/products", () => {
  it("shows the store only active products, without asking for admin", async () => {
    const q = query({ data: [], error: null });
    mocks.from.mockReturnValue(q);
    const res = await call(productsRoute, { method: "GET" });
    expect(res.statusCode).toBe(200);
    expect(q.eq).toHaveBeenCalledWith("is_active", true);
    expect(mocks.requireAdmin).not.toHaveBeenCalled();
  });

  it("lists hidden products too with ?all=1, for the admin only", async () => {
    const q = query({ data: [productRow], error: null });
    mocks.from.mockReturnValue(q);
    const res = await call(productsRoute, { method: "GET", query: { all: "1" } });
    expect(res.statusCode).toBe(200);
    expect(q.eq).not.toHaveBeenCalledWith("is_active", true);
    expect((res.body.products as { isActive: boolean }[])[0].isActive).toBe(false);

    mocks.requireAdmin.mockImplementation(signedOut);
    expect((await call(productsRoute, { method: "GET", query: { all: "1" } })).statusCode).toBe(401);
  });
});

describe("PATCH /api/products/[id]", () => {
  it("is admin only", async () => {
    mocks.requireAdmin.mockImplementation(signedOut);
    const res = await call(productRoute, { method: "PATCH", query: { id: "4" }, body: { isActive: false } });
    expect(res.statusCode).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("refuses a bad id or body with 400", async () => {
    expect((await call(productRoute, { method: "PATCH", query: { id: "x" }, body: { isActive: false } })).statusCode).toBe(400);
    expect((await call(productRoute, { method: "PATCH", query: { id: "4" }, body: { isActive: "no" } })).statusCode).toBe(400);
  });

  it("hides a product and returns it", async () => {
    const update = query({ data: [{ id: 4 }], error: null });
    const read = query({ data: productRow, error: null });
    mocks.from.mockReturnValueOnce(update).mockReturnValueOnce(read);
    const res = await call(productRoute, { method: "PATCH", query: { id: "4" }, body: { isActive: false } });
    expect(res.statusCode).toBe(200);
    expect(update.update).toHaveBeenCalledWith({ is_active: false });
    expect((res.body.product as { isActive: boolean }).isActive).toBe(false);
  });

  it("answers 404 for an unknown product", async () => {
    mocks.from.mockReturnValue(query({ data: [], error: null }));
    expect((await call(productRoute, { method: "PATCH", query: { id: "99" }, body: { isActive: true } })).statusCode).toBe(404);
  });

  it("no longer deletes products", async () => {
    expect((await call(productRoute, { method: "DELETE", query: { id: "4" } })).statusCode).toBe(405);
  });
});

describe("GET /api/orders", () => {
  it("returns one page and the total when ?page= is given", async () => {
    const q = query({ data: [], error: null, count: 45 });
    mocks.from.mockReturnValue(q);
    const res = await call(ordersRoute, { method: "GET", query: { page: "2", pageSize: "20" } });
    expect(q.range).toHaveBeenCalledWith(20, 39);
    expect(res.body).toMatchObject({ success: true, total: 45, page: 2, pageSize: 20 });
  });

  it("returns every order without ?page=", async () => {
    const q = query({ data: [], error: null, count: 0 });
    mocks.from.mockReturnValue(q);
    await call(ordersRoute, { method: "GET" });
    expect(q.range).not.toHaveBeenCalled();
  });
});

describe("GET /api/admin/stats", () => {
  it("includes the low-stock list", async () => {
    const stats = query({ data: { total_products: 17, total_orders: 17, total_earnings: 36130 }, error: null });
    mocks.rpc.mockImplementation((name: string) =>
      name === "admin_stats"
        ? stats
        : Promise.resolve({
            data: [{ product_id: 4, name: "Rose Blazer", size: "Small", stock: 1, reorder_level: 5 }],
            error: null,
          })
    );
    const res = await call(statsRoute, { method: "GET" });
    expect(res.body).toMatchObject({
      totalOrders: 17,
      totalEarnings: 36130,
      lowStock: [{ productId: 4, name: "Rose Blazer", size: "Small", stock: 1, reorderLevel: 5 }],
    });
  });
});

describe("POST /api/auth/forgot-password", () => {
  it("says email is down, for every address, when Gmail isn't set up", async () => {
    mocks.mailConfigured.mockReturnValue(false);
    const res = await call(forgotRoute, { method: "POST", body: { email: "anyone@example.com" } });
    expect(res.statusCode).toBe(503);
    expect(res.body.message).toMatch(/couldn't send the reset email/);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("logs a failed send and says so instead of a generic error", async () => {
    mocks.from.mockReturnValue(query({ data: { id: 3, email: "c@example.com" }, error: null }));
    mocks.sendMail.mockRejectedValue(new Error("Invalid login: 535 Username and Password not accepted"));
    const res = await call(forgotRoute, { method: "POST", body: { email: "c@example.com" } });
    expect(res.statusCode).toBe(503);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("user 3"), expect.any(Error));
  });

  it("still answers the same way when the email is sent", async () => {
    mocks.from.mockReturnValue(query({ data: { id: 3, email: "c@example.com" }, error: null }));
    mocks.sendMail.mockResolvedValue({});
    const res = await call(forgotRoute, { method: "POST", body: { email: "c@example.com" } });
    expect(res.statusCode).toBe(200);
    expect(res.body.message).toBe("If that email is registered, a reset link has been sent.");
  });
});

import { requireCustomerRow } from "@/lib/account";
import { apiHandler, sendDbRuleError, str } from "@/lib/api";
import { parseCartChange } from "@/lib/cart";
import { serializeProduct, sizeDetails } from "@/lib/products";
import { supabase, unwrap } from "@/lib/supabase";
import type { CartItem } from "@/types";

/** The user's saved bag, with current product details and prices. */
async function loadCart(userId: number): Promise<CartItem[]> {
  const rows = unwrap(
    await supabase
      .from("cart_items")
      .select("quantity, size, products(*, product_sizes(*))")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
  );
  return rows.flatMap((row) => {
    if (!row.products) return [];
    const product = serializeProduct(row.products);
    const size = row.size || null;
    // Each line is priced and stocked by its size.
    return [{ ...product, ...sizeDetails(product, size), quantity: row.quantity, size }];
  });
}

export default apiHandler({
  async GET(req, res) {
    const user = await requireCustomerRow(req, res);
    if (!user) return;
    return res.status(200).json({ success: true, items: await loadCart(user.id) });
  },

  /**
   * Changes one line of the bag and leaves the others alone, so two open tabs don't
   * overwrite each other: { productId, size, quantity, mode }. "add" adds `quantity`
   * to what's saved; "set" makes the line exactly `quantity` (0 removes it).
   * The quantity is capped at the stock. Returns the whole bag as saved.
   */
  async PATCH(req, res) {
    const user = await requireCustomerRow(req, res);
    if (!user) return;

    const change = parseCartChange(req.body);
    if ("error" in change) {
      return res.status(400).json({ success: false, message: change.error });
    }

    const { error } = await supabase.rpc("set_cart_line", {
      p_user_id: user.id,
      p_product_id: change.productId,
      p_size: change.size,
      p_quantity: change.quantity,
      p_mode: change.mode,
    });
    if (error) {
      if (sendDbRuleError(res, error)) return;
      throw error;
    }
    return res.status(200).json({ success: true, items: await loadCart(user.id) });
  },

  /** Replaces the whole bag: { items: [{ productId, quantity, size }] }. Kept for pages loaded before PATCH existed. */
  async PUT(req, res) {
    const user = await requireCustomerRow(req, res);
    if (!user) return;

    const raw: unknown = req.body?.items;
    if (!Array.isArray(raw) || raw.length > 100) {
      return res.status(400).json({ success: false, message: "Invalid bag." });
    }
    const items = raw.map((i: Record<string, unknown>) => ({
      product_id: Number(i?.productId),
      quantity: Number(i?.quantity),
      size: str(i?.size),
    }));
    if (items.some((i) => !Number.isInteger(i.product_id) || !Number.isInteger(i.quantity) || i.quantity < 1)) {
      return res.status(400).json({ success: false, message: "Invalid bag." });
    }

    unwrap(await supabase.rpc("set_cart", { p_user_id: user.id, p_items: items }));
    return res.status(200).json({ success: true, items: await loadCart(user.id) });
  },
});

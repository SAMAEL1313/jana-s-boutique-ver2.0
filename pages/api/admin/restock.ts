import { apiHandler, sendDbRuleError } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { parseRestock } from "@/lib/orderStatus";
import { PRODUCT_WITH_SIZES, serializeProduct } from "@/lib/products";
import { supabase, unwrap } from "@/lib/supabase";

/**
 * Adds stock through restock_product and logs it in stock_movements:
 * { productId, quantity, size (for a product with sizes), supplierId (optional) }.
 * Returns the product with its new stock.
 */
export default apiHandler({
  async POST(req, res) {
    if (!(await requireAdmin(req, res))) return;

    const input = parseRestock(req.body);
    if ("error" in input) {
      return res.status(400).json({ success: false, message: input.error });
    }

    const { error } = await supabase.rpc("admin_restock", {
      p_product_id: input.productId,
      p_supplier_id: input.supplierId,
      p_quantity: input.quantity,
      p_size: input.size,
    });
    if (error) {
      if (sendDbRuleError(res, error)) return;
      throw error;
    }

    const product = unwrap(
      await supabase.from("products").select(PRODUCT_WITH_SIZES).eq("id", input.productId).single()
    );
    return res.status(200).json({ success: true, product: serializeProduct(product) });
  },
});

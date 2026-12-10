import { apiHandler, sendDbRuleError } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { ORDER_WITH_ITEMS, serializeOrder } from "@/lib/orders";
import { supabase, unwrap } from "@/lib/supabase";

/**
 * Cancels an order through cancel_order. The database puts the stock back, and a paid
 * order's payment becomes "refund due". Delivered and cancelled orders are refused (409).
 */
export default apiHandler({
  async POST(req, res) {
    if (!(await requireAdmin(req, res))) return;

    const id = Number(req.query.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: "Invalid order id." });
    }

    const { error } = await supabase.rpc("admin_cancel_order", { p_order_id: id });
    if (error) {
      if (sendDbRuleError(res, error)) return;
      throw error;
    }

    const order = unwrap(await supabase.from("orders").select(ORDER_WITH_ITEMS).eq("id", id).single());
    return res.status(200).json({ success: true, order: serializeOrder(order) });
  },
});

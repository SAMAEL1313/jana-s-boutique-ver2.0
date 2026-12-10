import { apiHandler, sendDbRuleError } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { ORDER_WITH_ITEMS, serializeOrder } from "@/lib/orders";
import { parseOrderChange } from "@/lib/orderStatus";
import { supabase, unwrap } from "@/lib/supabase";

/**
 * Moves an order forward or changes its payment: { status: "shipped" | "delivered" }
 * or { paymentStatus: "paid" | "unpaid" | "refunded" }. The database triggers decide
 * whether the change is allowed now (see supabase/migrations). Returns the updated order.
 */
export default apiHandler({
  async PATCH(req, res) {
    if (!(await requireAdmin(req, res))) return;

    const id = Number(req.query.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: "Invalid order id." });
    }
    const change = parseOrderChange(req.body);
    if ("error" in change) {
      return res.status(400).json({ success: false, message: change.error });
    }

    const { error } =
      change.kind === "status"
        ? await supabase.rpc("admin_set_order_status", { p_order_id: id, p_status: change.status })
        : await supabase.rpc("admin_set_payment_status", { p_order_id: id, p_payment_status: change.paymentStatus });
    if (error) {
      if (sendDbRuleError(res, error)) return;
      throw error;
    }

    const order = unwrap(await supabase.from("orders").select(ORDER_WITH_ITEMS).eq("id", id).single());
    return res.status(200).json({ success: true, order: serializeOrder(order) });
  },
});

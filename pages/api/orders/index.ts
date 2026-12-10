import { apiHandler } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { ORDER_WITH_ITEMS, serializeOrder } from "@/lib/orders";
import { parsePage } from "@/lib/paging";
import { supabase, unwrap } from "@/lib/supabase";

export default apiHandler({
  // Newest first. With ?page= (and optional ?pageSize=) one page is returned with the total count.
  async GET(req, res) {
    if (!(await requireAdmin(req, res))) return;

    let query = supabase
      .from("orders")
      .select(ORDER_WITH_ITEMS, { count: "exact" })
      .order("purchase_date", { ascending: false });
    const paged = req.query.page !== undefined;
    const { page, pageSize, from, to } = parsePage(req.query);
    if (paged) query = query.range(from, to);
    const result = await query;
    const orders = unwrap(result);

    return res.status(200).json({
      success: true,
      orders: orders.map(serializeOrder),
      total: result.count ?? orders.length,
      ...(paged && { page, pageSize }),
    });
  },
});

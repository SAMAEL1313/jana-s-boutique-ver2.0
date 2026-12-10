import { apiHandler } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { supabase, unwrap } from "@/lib/supabase";

export default apiHandler({
  async GET(req, res) {
    if (!(await requireAdmin(req, res))) return;

    const stats = unwrap(await supabase.rpc("admin_stats").single());
    const lowStock = unwrap(await supabase.rpc("admin_low_stock"));

    return res.status(200).json({
      success: true,
      totalProducts: Number(stats.total_products),
      totalOrders: Number(stats.total_orders),
      totalEarnings: Number(stats.total_earnings),
      lowStock: lowStock.map((r) => ({
        productId: r.product_id,
        name: r.name,
        size: r.size,
        stock: r.stock,
        reorderLevel: r.reorder_level,
      })),
    });
  },
});

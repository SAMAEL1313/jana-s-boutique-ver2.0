import { apiHandler } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import type { ActivityEntry } from "@/lib/activity";
import { supabase, unwrap } from "@/lib/supabase";

const LIMIT = 100;

/** The latest admin changes from audit_log, newest first, with product names and order numbers. */
export default apiHandler({
  async GET(req, res) {
    if (!(await requireAdmin(req, res))) return;

    const rows = unwrap(
      await supabase.from("audit_log").select("*").order("created_at", { ascending: false }).limit(LIMIT)
    );
    const ids = (table: string) => [...new Set(rows.filter((r) => r.table_name === table).map((r) => r.row_id))];
    const productIds = ids("products");
    const orderIds = ids("orders");
    const products = productIds.length
      ? unwrap(await supabase.from("products").select("id, name").in("id", productIds))
      : [];
    const orders = orderIds.length
      ? unwrap(await supabase.from("orders").select("id, order_number").in("id", orderIds))
      : [];
    const names = new Map<string, string>([
      ...products.map((p) => [`products:${p.id}`, p.name] as [string, string]),
      ...orders.map((o) => [`orders:${o.id}`, o.order_number] as [string, string]),
    ]);

    const entries: ActivityEntry[] = rows.map((r) => ({
      id: r.id,
      tableName: r.table_name,
      rowId: r.row_id,
      action: r.action,
      changes: r.changes,
      createdAt: r.created_at,
      label: names.get(`${r.table_name}:${r.row_id}`) ?? null,
    }));
    return res.status(200).json({ success: true, entries });
  },
});

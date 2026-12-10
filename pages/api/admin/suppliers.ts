import { apiHandler } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { supabase, unwrap } from "@/lib/supabase";

/** Suppliers for the restock form. There is no supplier screen; suppliers are added in SQL. */
export default apiHandler({
  async GET(req, res) {
    if (!(await requireAdmin(req, res))) return;
    const suppliers = unwrap(await supabase.from("suppliers").select("id, name").order("name"));
    return res.status(200).json({ success: true, suppliers });
  },
});

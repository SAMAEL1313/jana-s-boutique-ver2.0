import { apiHandler, str } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { uploadProductImage } from "@/lib/productImages";
import { parseProductInput } from "@/lib/productInput";
import { PRODUCT_WITH_SIZES, serializeProduct } from "@/lib/products";
import { supabase, unwrap } from "@/lib/supabase";

export const config = { api: { bodyParser: { sizeLimit: "8mb" } } };

export default apiHandler({
  async GET(req, res) {
    const category = str(req.query.category).toLowerCase();
    const subcategory = str(req.query.subcategory).toLowerCase();
    // ?all=1 (admin only) includes hidden products; the store only shows active ones.
    const all = req.query.all === "1";
    if (all && !(await requireAdmin(req, res))) return;

    let query = supabase.from("products").select(PRODUCT_WITH_SIZES);
    if (!all) query = query.eq("is_active", true);
    if (category) query = query.eq("category", category);
    if (subcategory) query = query.eq("subcategory", subcategory);
    const rows = unwrap(await query.order("id", { ascending: true }));

    return res.status(200).json({ success: true, products: rows.map(serializeProduct) });
  },

  async POST(req, res) {
    if (!(await requireAdmin(req, res))) return;

    const input = parseProductInput(req.body);
    if (typeof input === "string") {
      return res.status(400).json({ success: false, message: input });
    }

    // Saved with stock 0; set_product_sizes then sets it and logs the opening stock in stock_movements.
    const { id } = unwrap(await supabase.from("products").insert({ ...input.data, stock: 0 }).select("id").single());
    try {
      unwrap(await supabase.rpc("set_product_sizes", { p_product_id: id, p_sizes: input.sizes, p_stock: input.data.stock ?? 0 }));
      if (input.image) {
        const imageUrl = await uploadProductImage(id, input.image);
        unwrap(await supabase.from("products").update({ image_url: imageUrl }).eq("id", id));
      }
    } catch (err) {
      // Don't leave a half-created product behind if saving its sizes or photo fails.
      await supabase.from("products").delete().eq("id", id);
      throw err;
    }
    const product = unwrap(await supabase.from("products").select(PRODUCT_WITH_SIZES).eq("id", id).single());

    return res.status(201).json({ success: true, product: serializeProduct(product) });
  },
});

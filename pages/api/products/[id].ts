import { apiHandler } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { removeProductImages, uploadProductImage } from "@/lib/productImages";
import { parseProductInput } from "@/lib/productInput";
import { PRODUCT_WITH_SIZES, serializeProduct } from "@/lib/products";
import { supabase, unwrap } from "@/lib/supabase";

export const config = { api: { bodyParser: { sizeLimit: "8mb" } } };

function parseId(value: unknown) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export default apiHandler({
  async PUT(req, res) {
    if (!(await requireAdmin(req, res))) return;
    const id = parseId(req.query.id);
    if (!id) return res.status(400).json({ success: false, message: "Invalid product id." });

    const input = parseProductInput(req.body);
    if (typeof input === "string") {
      return res.status(400).json({ success: false, message: input });
    }
    if (!unwrap(await supabase.from("products").select("id").eq("id", id).maybeSingle())) {
      return res.status(404).json({ success: false, message: "Product not found." });
    }

    if (input.image) {
      input.data.image_url = await uploadProductImage(id, input.image);
    }
    // Sizes first: if they're refused, nothing has changed yet.
    unwrap(await supabase.rpc("set_product_sizes", { p_product_id: id, p_sizes: input.sizes, p_stock: input.data.stock ?? 0 }));
    unwrap(await supabase.from("products").update(input.data).eq("id", id));
    const product = unwrap(await supabase.from("products").select(PRODUCT_WITH_SIZES).eq("id", id).single());

    // Clean up photos that are no longer used (replaced, or image URL changed).
    await removeProductImages(id, product.image_url).catch((err) =>
      console.error(`Failed to clean up images for product ${id}:`, err)
    );

    return res.status(200).json({ success: true, product: serializeProduct(product) });
  },

  // Hide or show a product. Products are never deleted, so order and stock history keep their link.
  async PATCH(req, res) {
    if (!(await requireAdmin(req, res))) return;
    const id = parseId(req.query.id);
    if (!id) return res.status(400).json({ success: false, message: "Invalid product id." });
    const isActive = (req.body ?? {}).isActive;
    if (typeof isActive !== "boolean") {
      return res.status(400).json({ success: false, message: "isActive must be true or false." });
    }

    const updated = unwrap(await supabase.from("products").update({ is_active: isActive }).eq("id", id).select("id"));
    if (!updated.length) return res.status(404).json({ success: false, message: "Product not found." });
    const product = unwrap(await supabase.from("products").select(PRODUCT_WITH_SIZES).eq("id", id).single());

    return res.status(200).json({ success: true, product: serializeProduct(product) });
  },
});

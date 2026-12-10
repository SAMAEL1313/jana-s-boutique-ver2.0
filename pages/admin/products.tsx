import { useEffect, useState } from "react";
import { AiOutlineClose, AiOutlineEdit, AiOutlineEye, AiOutlineEyeInvisible, AiOutlinePlus } from "react-icons/ai";
import AdminLayout from "@/components/AdminLayout";
import Dialog from "@/components/Dialog";
import Field from "@/components/Field";
import ProductPhoto from "@/components/ProductPhoto";
import RestockModal from "@/components/RestockModal";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/fetcher";
import { CATEGORIES, folderLabel, parseSizes, usualSizes, type SizeRow } from "@/lib/products";
import type { Category, Product } from "@/types";

interface FormState {
  id?: number;
  name: string;
  price: string;
  overview: string;
  sizes: SizeRow[];
  stylingTip: string;
  category: Category | "";
  subcategory: string | null;
  stock: string;
  /** Low-stock level; empty means the default of 5 */
  reorderLevel: string;
  imageUrl: string | null;
  /** New image as a data URL, if one was chosen */
  image: string | null;
}

const emptyForm: FormState = {
  name: "",
  price: "",
  overview: "",
  sizes: [],
  stylingTip: "",
  category: "",
  subcategory: null,
  stock: "",
  reorderLevel: "5",
  imageUrl: null,
  image: null,
};

const toForm = (p: Product): FormState => ({
  id: p.id,
  name: p.name,
  price: String(p.price),
  overview: p.overview ?? "",
  sizes: p.sizes.map((s) => ({ size: s.size, price: s.price === null ? "" : String(s.price), stock: String(s.stock) })),
  stylingTip: p.stylingTip ?? "",
  category: p.category,
  subcategory: p.subcategory,
  stock: String(p.stock),
  reorderLevel: String(p.reorderLevel),
  imageUrl: p.imageUrl,
  image: null,
});

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const PAGE_SIZE = 20;

const th = "px-4 py-3 text-left font-display text-sm font-semibold text-muted";
const iconButton =
  "flex cursor-pointer items-center justify-center rounded-sm border border-line p-2 text-ink transition-colors hover:border-gold hover:text-gold focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none";

export default function AdminProducts() {
  const { currentUser } = useAuth();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  /** Shown on the page after a save, restock, hide or show. */
  const [notice, setNotice] = useState("");
  /** Shown in the product window when something goes wrong. */
  const [formError, setFormError] = useState("");
  /** The product being restocked. */
  const [restocking, setRestocking] = useState<Product | null>(null);
  const [page, setPage] = useState(0);

  // A failed reload after a save keeps the list already shown; the error only replaces "Loading".
  const loadProducts = async () => {
    // all=1: hidden products are listed too, so they can be shown again.
    const data = await api<{ products: Product[] }>("/api/products?all=1");
    if (data.success) setProducts(data.products);
    else console.error("Error fetching products:", data.message);
    setFailed(!data.success);
  };

  useEffect(() => {
    if (currentUser?.isAdmin) loadProducts();
  }, [currentUser]);

  // Disable page scrolling while the modal is open
  useEffect(() => {
    document.body.style.overflow = form || restocking ? "hidden" : "auto";
    return () => {
      document.body.style.overflow = "auto";
    };
  }, [form, restocking]);

  const update = (patch: Partial<FormState>) => setForm((prev) => (prev ? { ...prev, ...patch } : prev));

  const openForm = (next: FormState) => {
    setNotice("");
    setFormError("");
    setForm(next);
  };

  const handleImage = async (file: File | undefined) => {
    setFormError("");
    if (!file) return update({ image: null });
    if (file.size > 5 * 1024 * 1024) return setFormError("Image must be 5 MB or smaller.");
    update({ image: await readAsDataUrl(file) });
  };

  const save = async () => {
    if (!form) return;
    // Cleared first so a repeated server error is removed and announced again (the await lets it re-render).
    setFormError("");
    const sizes = parseSizes(form.sizes);
    if (typeof sizes === "string") return setFormError(sizes);
    setSaving(true);
    const isEdit = form.id !== undefined;
    const data = await api(isEdit ? `/api/products/${form.id}` : "/api/products", {
      method: isEdit ? "PUT" : "POST",
      body: {
        name: form.name,
        price: form.price, // the server refuses an empty price
        overview: form.overview,
        sizes, // [] when there are no sizes: the single stock below is used instead
        stylingTip: form.stylingTip,
        category: form.category,
        subcategory: form.subcategory,
        stock: form.stock === "" ? 0 : Number(form.stock),
        reorderLevel: form.reorderLevel,
        imageUrl: form.imageUrl,
        image: form.image,
      },
    });
    setSaving(false);

    if (data.success) {
      setNotice(isEdit ? "Product updated." : "Product added.");
      setForm(null);
      loadProducts();
    } else {
      setFormError(`${isEdit ? "Update" : "Add"} failed: ${data.message}`);
    }
  };

  // Hidden products leave the store but keep their order and stock history. Showing one again undoes it.
  const setActive = async (product: Product, isActive: boolean) => {
    setNotice("");
    setSaving(true);
    const data = await api<{ product: Product }>(`/api/products/${product.id}`, { method: "PATCH", body: { isActive } });
    setSaving(false);
    if (data.success) {
      setProducts((prev) => prev && prev.map((p) => (p.id === product.id ? data.product : p)));
      setNotice(isActive ? `${product.name} is back in the store.` : `${product.name} is hidden from the store.`);
    } else {
      setNotice(`${isActive ? "Show" : "Hide"} failed: ${data.message}`);
    }
  };

  const term = searchTerm.toLowerCase();
  const filteredProducts = (products ?? []).filter(
    (p) =>
      p.name.toLowerCase().includes(term) ||
      p.overview?.toLowerCase().includes(term) ||
      p.folder.toLowerCase().includes(term)
  );
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageProducts = filteredProducts.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  return (
    <AdminLayout title="Products">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <p className="text-muted">{products ? `${products.length} products in the catalogue` : ""}</p>
          {/* Always rendered so screen readers announce the message when it appears. */}
          <p role="status" className="text-sm text-moss">
            {notice}
          </p>
        </div>
        <button
          onClick={() => openForm(emptyForm)}
          className="btn"
        >
          Add Product
        </button>
      </div>

      <div className="mb-4 flex justify-end">
        <input
          type="text"
          aria-label="Search products"
          placeholder="Search products..."
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setPage(0);
          }}
          className="input-field max-w-xs"
        />
      </div>

      <div className="card overflow-x-auto">
        <table className="min-w-full divide-y divide-line">
          <thead className="bg-surface-2">
            <tr>
              {["ID", "Name", "Price", "Overview", "Category", "Stock", "Product", "Action"].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-surface text-ink">
            {!products ? (
              <tr>
                <td colSpan={8} className={`px-4 py-4 text-center ${failed ? "text-accent" : "text-muted italic"}`}>
                  {failed ? (
                    <span role="alert">We couldn&apos;t load the products. Please refresh the page.</span>
                  ) : (
                    "Loading products..."
                  )}
                </td>
              </tr>
            ) : filteredProducts.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-4 text-center text-muted">
                  No products found.
                </td>
              </tr>
            ) : (
              pageProducts.map((product) => (
                <tr key={product.id} className={`hover:bg-surface-2 ${product.isActive ? "" : "text-muted"}`}>
                  <td className="px-4 py-3">{product.id}</td>
                  <td className="px-4 py-3">
                    {product.name}
                    {!product.isActive && (
                      <span className="ml-2 rounded-sm border border-line px-1.5 py-0.5 text-xs whitespace-nowrap">Hidden</span>
                    )}
                  </td>
                  <td className="px-4 py-3">₱{product.price.toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <div className="line-clamp-2 max-w-xs">{product.overview}</div>
                  </td>
                  <td className="px-4 py-3">{product.folder}</td>
                  <td className={`px-4 py-3 ${product.isActive && product.stock < product.reorderLevel ? "font-semibold text-accent" : ""}`}>
                    {product.stock}
                  </td>
                  <td className="px-4 py-3">
                    <div className="relative h-12 w-12">
                      <ProductPhoto src={product.imageUrl} alt={product.name} fill sizes="48px" className="object-cover" />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        className={iconButton}
                        onClick={() => openForm(toForm(product))}
                        title="Edit product"
                        aria-label={`Edit ${product.name}`}
                      >
                        <AiOutlineEdit size={18} />
                      </button>
                      <button
                        className={iconButton}
                        onClick={() => {
                          setNotice("");
                          setRestocking(product);
                        }}
                        title="Restock"
                        aria-label={`Restock ${product.name}`}
                      >
                        <AiOutlinePlus size={18} />
                      </button>
                      <button
                        className={iconButton}
                        onClick={() => setActive(product, !product.isActive)}
                        disabled={saving}
                        title={product.isActive ? "Hide from the store" : "Show in the store"}
                        aria-label={product.isActive ? `Hide ${product.name} from the store` : `Show ${product.name} in the store`}
                      >
                        {product.isActive ? <AiOutlineEyeInvisible size={18} /> : <AiOutlineEye size={18} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <nav aria-label="Product pages" className="mt-4 flex items-center justify-end gap-3 text-sm">
          <button className="btn-outline !px-3 !py-2" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 0}>
            Previous
          </button>
          <span className="text-muted">
            Page {currentPage + 1} of {pageCount}
          </span>
          <button className="btn-outline !px-3 !py-2" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount - 1}>
            Next
          </button>
        </nav>
      )}

      {form && (
        <ProductModal
          form={form}
          saving={saving}
          error={formError}
          onChange={update}
          onImage={handleImage}
          onCancel={() => setForm(null)}
          onSave={save}
        />
      )}

      {restocking && (
        <RestockModal
          product={restocking}
          onCancel={() => setRestocking(null)}
          onDone={(updated, message) => {
            setProducts((prev) => prev && prev.map((p) => (p.id === updated.id ? updated : p)));
            setRestocking(null);
            setNotice(message);
          }}
        />
      )}
    </AdminLayout>
  );
}

interface ModalProps {
  form: FormState;
  saving: boolean;
  /** Problem to show above the buttons; empty for none. */
  error: string;
  onChange: (patch: Partial<FormState>) => void;
  onImage: (file: File | undefined) => void;
  onCancel: () => void;
  onSave: () => void;
}

function ProductModal({ form, saving, error, onChange, onImage, onCancel, onSave }: ModalProps) {
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [expanded, setExpanded] = useState<Category | null>(null);
  const isEdit = form.id !== undefined;

  const pick = (category: Category, subcategory: string | null) => {
    onChange({ category, subcategory });
    setCategoryOpen(false);
    setExpanded(null);
  };

  const previewSrc = form.image ?? form.imageUrl;

  const usual = form.category ? usualSizes({ category: form.category, subcategory: form.subcategory }) : [];
  const totalStock = form.sizes.reduce((sum, row) => sum + (Number(row.stock) || 0), 0);

  const setSize = (index: number, patch: Partial<SizeRow>) =>
    onChange({ sizes: form.sizes.map((row, i) => (i === index ? { ...row, ...patch } : row)) });

  return (
    // Escape closes the category list if it is open; otherwise it discards the form, like Cancel.
    <Dialog label={isEdit ? "Edit product" : "Add product"} onClose={() => (categoryOpen ? setCategoryOpen(false) : onCancel())}>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
        {/* The close button sits outside the scrolling panel, so it stays in the corner however far down you scroll. */}
        <div className="relative">
          <button
            onClick={onCancel}
            disabled={saving}
            className="absolute top-3 right-5 z-10 cursor-pointer p-2.5 text-muted transition-colors hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Close without saving"
            title="Close without saving"
          >
            <AiOutlineClose size={22} />
          </button>
        <div className="card custom-scrollbar flex max-h-[90vh] w-[26rem] max-w-[calc(100vw-2rem)] flex-col gap-4 overflow-y-auto p-7 text-ink shadow-2xl">
          <h2 className="mb-1 pr-8 font-display text-3xl font-medium">{isEdit ? "Edit Product" : "Add Product"}</h2>

          <Field label="Product name" value={form.name} onChange={(e) => onChange({ name: e.target.value })} />
          <Field label="Price (₱)" type="number" min="0" value={form.price} onChange={(e) => onChange({ price: e.target.value })} />
          <Field label="Overview" value={form.overview} onChange={(e) => onChange({ overview: e.target.value })} />

          {/* Sizes: rows instead of typing JSON. Checked by parseSizes() on save. */}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm text-muted">Sizes (optional)</legend>
            <p className="text-xs text-muted">
              Each size has its own stock. Price is optional: leave it empty to use the price above. With no sizes, the single Stock field is used.
            </p>
            {form.sizes.map((row, i) => (
              <div key={i} className="flex flex-wrap gap-2">
                <input
                  className="input-field min-w-0"
                  aria-label={`Size ${i + 1}`}
                  placeholder="Size, e.g. 50ml"
                  value={row.size}
                  onChange={(e) => setSize(i, { size: e.target.value })}
                />
                <input
                  className="input-field min-w-0"
                  aria-label={`Price for size ${i + 1} (₱)`}
                  placeholder="Price (empty = product price)"
                  type="number"
                  min="0"
                  value={row.price}
                  onChange={(e) => setSize(i, { price: e.target.value })}
                />
                <input
                  className="input-field min-w-0"
                  aria-label={`Size ${i + 1} stock`}
                  placeholder="Stock"
                  type="number"
                  min="0"
                  step="1"
                  value={row.stock}
                  onChange={(e) => setSize(i, { stock: e.target.value })}
                />
                <button
                  type="button"
                  className="btn-outline shrink-0 !px-3"
                  aria-label={`Remove size ${i + 1}`}
                  onClick={() => onChange({ sizes: form.sizes.filter((_, j) => j !== i) })}
                >
                  <AiOutlineClose size={16} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn-outline self-start !px-3 !py-2 !text-xs"
              onClick={() => onChange({ sizes: [...form.sizes, { size: "", price: "", stock: "" }] })}
            >
              Add size
            </button>
            {form.sizes.length === 0 && usual.length > 0 && (
              <button
                type="button"
                className="btn-outline self-start !px-3 !py-2 !text-xs"
                onClick={() => onChange({ sizes: usual.map((size) => ({ size, price: "", stock: "" })) })}
              >
                Add usual sizes
              </button>
            )}
          </fieldset>

          <Field label="Styling tip" value={form.stylingTip} onChange={(e) => onChange({ stylingTip: e.target.value })} />

          {/* Category picker with nested subcategories */}
          <div className="relative">
            <p id="category-label" className="mb-1.5 text-sm text-muted">Category</p>
            <button
              type="button"
              id="category-button"
              aria-labelledby="category-label category-button"
              className="input-field cursor-pointer text-left"
              onClick={() => setCategoryOpen(!categoryOpen)}
            >
              {form.category ? folderLabel(form.category, form.subcategory) : "Select Category"}
            </button>

            {categoryOpen && (
              <div className="card absolute z-50 mt-1 flex w-full flex-col shadow-lg">
                {(Object.keys(CATEGORIES) as Category[]).map((cat) =>
                  CATEGORIES[cat].length === 0 ? (
                    <button key={cat} className="px-3 py-2 text-left transition hover:bg-surface-2" onClick={() => pick(cat, null)}>
                      {folderLabel(cat, null)}
                    </button>
                  ) : (
                    <div key={cat}>
                      <button
                        className="flex w-full items-center justify-between px-3 py-2 text-left transition hover:bg-surface-2"
                        onClick={() => setExpanded(expanded === cat ? null : cat)}
                      >
                        {folderLabel(cat, null)}
                        <span>{expanded === cat ? "▲" : "▼"}</span>
                      </button>
                      {expanded === cat && (
                        <div className="ml-4 flex flex-col border-l border-line">
                          {CATEGORIES[cat].map((sub) => (
                            <button key={sub} className="px-3 py-2 text-left capitalize transition hover:bg-surface-2" onClick={() => pick(cat, sub)}>
                              {sub}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          {/* Image */}
          {previewSrc && (
            <div className="relative -mb-2 h-24 w-24 shrink-0">
              <ProductPhoto src={previewSrc} alt="Preview" fill sizes="96px" className="object-cover" unoptimized />
            </div>
          )}
          <Field
            label="Photo (PNG, JPEG, WEBP or GIF, up to 5 MB)"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => onImage(e.target.files?.[0])}
          />

          {form.sizes.length === 0 ? (
            <Field label="Stock" type="number" min="0" step="1" value={form.stock} onChange={(e) => onChange({ stock: e.target.value })} />
          ) : (
            <p className="text-sm text-muted">Total stock: {totalStock} (sum of sizes)</p>
          )}
          <Field
            label="Low-stock alert below (units)"
            type="number"
            min="0"
            step="1"
            value={form.reorderLevel}
            onChange={(e) => onChange({ reorderLevel: e.target.value })}
          />

          {error && (
            <p role="alert" className="rounded-md border border-l-4 border-accent bg-accent/10 px-3 py-2 text-sm font-semibold text-accent">
              {error}
            </p>
          )}

          <div className="mt-2 flex flex-wrap justify-between gap-2">
            <button className="btn-outline" onClick={onCancel} disabled={saving}>
              Cancel
            </button>
            <button className="btn" onClick={onSave} disabled={saving}>
              {saving ? "Saving..." : isEdit ? "Save" : "Add"}
            </button>
          </div>
        </div>
        </div>
      </div>
    </Dialog>
  );
}

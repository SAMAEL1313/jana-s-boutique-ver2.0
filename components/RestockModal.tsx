import { useEffect, useState, type FormEvent } from "react";
import Dialog from "@/components/Dialog";
import Field from "@/components/Field";
import { api } from "@/lib/fetcher";
import type { Product, SupplierDTO } from "@/types";

interface Props {
  product: Product;
  onDone: (product: Product, message: string) => void;
  onCancel: () => void;
}

/** Adds stock to one product (one size, for a product with sizes) and logs it, with an optional supplier. */
export default function RestockModal({ product, onDone, onCancel }: Props) {
  const hasSizes = product.sizes.length > 0;
  const [size, setSize] = useState(hasSizes ? product.sizes[0].size : "");
  const [quantity, setQuantity] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [suppliers, setSuppliers] = useState<SupplierDTO[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ suppliers: SupplierDTO[] }>("/api/admin/suppliers").then((data) => {
      // Without the list the form still works: the supplier is optional.
      setSuppliers(data.success ? data.suppliers : []);
    });
  }, []);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const amount = Number(quantity);
    if (!Number.isInteger(amount) || amount < 1) return setError("Enter a whole number more than 0.");
    setSaving(true);
    const data = await api<{ product: Product }>("/api/admin/restock", {
      body: { productId: product.id, size: hasSizes ? size : null, quantity: amount, supplierId: supplierId || null },
    });
    setSaving(false);
    if (!data.success) return setError(data.message);
    onDone(data.product, `Added ${amount} to ${product.name}${hasSizes ? ` (${size})` : ""}.`);
  };

  const current = hasSizes ? product.sizes.find((s) => s.size === size)?.stock : product.stock;

  return (
    <Dialog label={`Restock ${product.name}`} onClose={() => !saving && onCancel()}>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
        <form onSubmit={save} noValidate className="card flex w-[26rem] max-w-full flex-col gap-4 p-7 text-ink shadow-2xl">
          <div>
            <h2 className="font-display text-3xl font-medium">Restock</h2>
            <p className="mt-1 text-muted">{product.name}</p>
          </div>

          {hasSizes && (
            <label className="flex flex-col gap-1.5">
              <span className="text-sm text-muted">Size</span>
              <select value={size} onChange={(e) => setSize(e.target.value)} className="input-field cursor-pointer">
                {product.sizes.map((s) => (
                  <option key={s.size} value={s.size}>
                    {s.size} ({s.stock} in stock)
                  </option>
                ))}
              </select>
            </label>
          )}

          <Field
            label="Quantity to add"
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
          <p className="-mt-2 text-sm text-muted">
            Now {current ?? 0} in stock
            {Number(quantity) > 0 && Number.isInteger(Number(quantity)) ? `, ${(current ?? 0) + Number(quantity)} after this` : ""}.
          </p>

          <label className="flex flex-col gap-1.5">
            <span className="text-sm text-muted">Supplier (optional)</span>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              disabled={!suppliers}
              className="input-field cursor-pointer disabled:cursor-wait"
            >
              <option value="">{suppliers ? "No supplier" : "Loading suppliers..."}</option>
              {suppliers?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <div className="mt-2 flex flex-wrap justify-between gap-2">
            <button type="button" className="btn-outline" onClick={onCancel} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? "Saving..." : "Add stock"}
            </button>
          </div>
          {/* Below the buttons, so the message doesn't move them. Always rendered so it is announced. */}
          <p role="alert" className="text-sm text-accent empty:hidden">
            {error}
          </p>
        </form>
      </div>
    </Dialog>
  );
}

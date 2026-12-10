import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { X } from "lucide-react";
import Dialog from "@/components/Dialog";
import ProductPhoto from "@/components/ProductPhoto";
import QuantityStepper from "@/components/QuantityStepper";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { sameLine } from "@/lib/cart";
import { signInPath } from "@/lib/nextPath";
import { productListPath, sizeDetails, sizeLabel } from "@/lib/products";
import type { Product } from "@/types";

interface Props {
  product: Product;
  onClose: () => void;
}

export default function QuickViewModal({ product, onClose }: Props) {
  const router = useRouter();
  const { addToCart, cartItems, loading: bagLoading, failed: bagFailed } = useCart();
  const { currentUser } = useAuth();

  const isPerfume = product.category === "perfumes";
  // Signing in from here comes back to this product, opened again.
  const productPath = `${productListPath(product)}?productId=${product.id}`;

  // Start on the first size that is in stock.
  const [size, setSize] = useState<string | null>(
    () => (product.sizes.find((s) => s.stock > 0) ?? product.sizes[0])?.size ?? null
  );
  const [quantity, setQuantity] = useState(1);
  const [show, setShow] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  // Price and stock of the chosen size (or of the product, when it has no sizes).
  const { price: displayedPrice, stock } = sizeDetails(product, size);
  const outOfStock = stock <= 0;
  const inBag = cartItems.find((item) => sameLine(item, { id: product.id, size }))?.quantity ?? 0;
  // How many more of this size fit in the bag.
  const room = stock - inBag;
  // Adding before the saved bag is here could overwrite it.
  const bagReady = !bagLoading && !bagFailed;

  useEffect(() => {
    setShow(true);
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const handleClose = () => {
    setShow(false);
    setTimeout(onClose, 300);
  };

  // Price and stock passed are the chosen size's. "set" is Buy Now: the bag gets exactly this quantity.
  const add = (mode: "add" | "set") => addToCart({ ...product, price: displayedPrice, stock }, quantity, size, mode);

  const handleAddToBag = () => {
    if (!add("add")) return;
    // Confirm the add, then close so the updated bag count is visible.
    setJustAdded(true);
    setTimeout(handleClose, 900);
  };

  const handleBuyNow = () => {
    if (add("set")) router.push("/checkout");
  };

  return (
    <Dialog label={product.name} onClose={handleClose}>
      <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
        <div
          onClick={handleClose}
          className={`absolute inset-0 bg-black/60 transition-opacity duration-300 ${show ? "opacity-100" : "opacity-0"}`}
        />

        <div
          // Phones: one column and the whole card scrolls. md and up: side by side, only the description scrolls.
          className={`card relative flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-y-auto text-ink shadow-2xl transition-[opacity,transform] duration-300 md:h-[620px] md:flex-row md:overflow-hidden ${show ? "scale-100 opacity-100" : "scale-95 opacity-0"}`}
        >
          <button
            // p-2.5 around the 24px icon = a 44px tap target; the circle background only shows on phones.
            className="absolute top-1.5 right-1.5 z-10 cursor-pointer rounded-full bg-paper/80 p-2.5 text-muted transition-colors hover:text-accent md:bg-transparent"
            onClick={handleClose}
            aria-label="Close"
          >
            <X size={24} />
          </button>

          {/* Image */}
          <div className="relative h-72 shrink-0 bg-surface-2 md:h-auto md:w-1/2">
            <ProductPhoto
              src={product.imageUrl}
              alt={product.name}
              fill
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </div>

          {/* Info */}
          <div className="flex flex-col p-6 md:w-1/2 md:overflow-y-auto md:p-8">
            <p className="eyebrow mb-2">{product.folder}</p>
            <h2 className="font-display text-3xl leading-tight font-medium md:text-4xl">{product.name}</h2>
            <p className="mt-2 font-display text-2xl text-accent">₱{displayedPrice.toLocaleString()}</p>
            <div className="my-5 h-px w-16 bg-gold" />

            {product.sizes.length > 0 && (
              <div className="mb-5">
                <p className="mb-2 text-sm text-muted">
                  {sizeLabel(product)}: <span className="text-ink">{size}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map((s) => (
                    <button
                      key={s.size}
                      onClick={() => {
                        setSize(s.size);
                        setQuantity((q) => Math.max(1, Math.min(q, s.stock)));
                      }}
                      disabled={s.stock <= 0}
                      aria-pressed={size === s.size}
                      aria-label={s.stock <= 0 ? `${s.size} (sold out)` : undefined}
                      className={`min-h-10 cursor-pointer rounded-sm border px-3 py-1 text-sm transition-colors disabled:cursor-not-allowed disabled:line-through disabled:opacity-50 ${
                        size === s.size ? "border-forest bg-forest text-forest-ink" : "border-line hover:border-gold"
                      }`}
                    >
                      {s.size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity */}
            <div className="mb-5 flex items-center gap-4">
              <span className="text-sm text-muted">Quantity</span>
              <QuantityStepper quantity={quantity} max={stock} onChange={setQuantity} />
              <span className={`text-sm ${stock <= 3 ? "text-accent" : "text-muted"}`}>
                {outOfStock ? "Out of stock" : `${stock} left`}
                {inBag > 0 && ` · ${inBag} in your bag`}
              </span>
            </div>

            {/* Description */}
            {/* md:min-h-24: on short screens (landscape phones) the column scrolls instead of squeezing this to 0px. */}
            <div className="custom-scrollbar mb-6 min-h-0 flex-1 space-y-4 overflow-y-auto pr-3 leading-relaxed md:min-h-24">
              {product.overview && <p>{product.overview}</p>}
              {isPerfume && product.sizes.some((s) => s.price !== null) && (
                <ul className="space-y-1">
                  {product.sizes.map((s) => (
                    <li key={s.size} className="flex justify-between border-b border-dotted border-line pb-1">
                      <span className="text-muted">{s.size}</span>
                      <span>₱{(s.price ?? product.price).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
              {product.stylingTip && (
                <p className="border-l-2 border-gold pl-4 italic">
                  <span className="eyebrow mr-2 not-italic">{isPerfume ? "Recommended" : "Styling tip"}</span>
                  {product.stylingTip}
                </p>
              )}
            </div>

            {!currentUser ? (
              <div>
                <button className="btn w-full" onClick={() => router.push(signInPath(productPath))} disabled={outOfStock}>
                  {outOfStock ? "Out of Stock" : "Sign in to Shop"}
                </button>
                <p className="mt-2 text-center text-sm text-muted">
                  You can browse freely — sign in or{" "}
                  <button
                    onClick={() => router.push(signInPath(productPath, "register"))}
                    className="cursor-pointer text-accent underline-offset-4 hover:underline"
                  >
                    create an account
                  </button>{" "}
                  to add items to your bag and order.
                </p>
              </div>
            ) : (
              !currentUser.isAdmin && (
              <div>
                <div className="flex gap-3">
                  <button
                    className="btn flex-1"
                    onClick={handleAddToBag}
                    disabled={outOfStock || justAdded || room <= 0 || !bagReady}
                  >
                    {outOfStock
                      ? "Out of Stock"
                      : justAdded
                        ? "Added to Bag ✓"
                        : room <= 0
                          ? "All in your bag"
                          : quantity > room
                            ? `Add ${room} to Bag`
                            : "Add to Bag"}
                  </button>
                  <button className="btn-outline flex-1" onClick={handleBuyNow} disabled={outOfStock || !bagReady}>
                    Buy Now
                  </button>
                </div>
                {bagFailed && (
                  <p className="mt-2 text-center text-sm text-accent" role="alert">
                    We couldn&apos;t load your bag. Open your bag to try again.
                  </p>
                )}
              </div>
              )
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

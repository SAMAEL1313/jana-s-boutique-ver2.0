import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { X } from "lucide-react";
import ProductPhoto from "@/components/ProductPhoto";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import type { Product } from "@/types";

interface SizeConfig {
  options: string[];
  defaultSize: string | null;
  label: string;
}

/** Size choices per product type. Products with per-size prices use those sizes instead. */
function sizeConfig(product: Product): SizeConfig {
  if (product.features) {
    const options = Object.keys(product.features);
    return { options, defaultSize: options[0] ?? null, label: "Size" };
  }

  switch (product.subcategory ?? product.category) {
    case "flats":
    case "heels":
    case "sandals":
      return { options: ["36", "37", "38", "39", "40", "41"], defaultSize: "39", label: "Size" };
    case "perfumes":
      return { options: ["30ml", "50ml", "75ml", "100ml"], defaultSize: "50ml", label: "Size" };
    case "necklace":
      return {
        options: ["14 inches", "16 inches", "18 inches", "20 inches", "24 inches"],
        defaultSize: "16 inches",
        label: "Length",
      };
    case "bracelets":
      return {
        options: ["Small (6–6.5 inches)", "Medium (6.5–7 inches)", "Large (7–7.5 inches)"],
        defaultSize: "Medium (6.5–7 inches)",
        label: "Wrist Size",
      };
    case "rings":
      return { options: ["5", "5.5", "6", "6.5", "7", "7.5", "8", "8.5"], defaultSize: "6", label: "Ring Size" };
    case "tops":
    case "bottoms":
    case "capes":
    case "cloaks":
    case "robes":
    case "dresses":
      return { options: ["Small", "Medium", "Large"], defaultSize: "Medium", label: "Size" };
    default:
      // earrings, handbags
      return { options: [], defaultSize: null, label: "Size" };
  }
}

interface Props {
  product: Product;
  onClose: () => void;
}

export default function QuickViewModal({ product, onClose }: Props) {
  const router = useRouter();
  const { addToCart } = useCart();
  const { currentUser } = useAuth();

  const sizes = sizeConfig(product);
  const isPerfume = product.category === "perfumes";
  const outOfStock = product.stock <= 0;

  const [size, setSize] = useState<string | null>(sizes.defaultSize);
  const [quantity, setQuantity] = useState(1);
  const [show, setShow] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const displayedPrice = (size ? product.features?.[size] : undefined) ?? product.price;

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

  const add = (qty: number) => {
    if (outOfStock) {
      alert("Sorry, this product is out of stock.");
      return false;
    }
    if (!addToCart({ ...product, price: displayedPrice }, Math.min(qty, product.stock), size)) {
      router.push("/auth?form=login");
      return false;
    }
    return true;
  };

  const handleAddToBag = () => {
    if (!add(quantity)) return;
    // Confirm the add, then close so the updated bag count is visible.
    setJustAdded(true);
    setTimeout(handleClose, 900);
  };

  const handleBuyNow = () => {
    if (add(quantity)) router.push("/checkout");
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
      <div
        onClick={handleClose}
        className={`absolute inset-0 bg-black/60 transition-opacity duration-300 ${show ? "opacity-100" : "opacity-0"}`}
      />

      <div
        // Phones: one column and the whole card scrolls. md and up: side by side, only the description scrolls.
        className={`card relative flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-y-auto text-ink shadow-2xl transition-all duration-300 md:h-[620px] md:flex-row md:overflow-hidden ${show ? "scale-100 opacity-100" : "scale-95 opacity-0"}`}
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

          {sizes.options.length > 0 && (
            <div className="mb-5">
              <p className="mb-2 text-sm text-muted">
                {sizes.label}: <span className="text-ink">{size}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {sizes.options.map((s) => (
                  <button
                    key={s}
                    onClick={() => setSize(s)}
                    className={`min-h-10 cursor-pointer rounded-sm border px-3 py-1 text-sm transition-colors ${
                      size === s ? "border-forest bg-forest text-forest-ink" : "border-line hover:border-gold"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity */}
          <div className="mb-5 flex items-center gap-4">
            <span className="text-sm text-muted">Quantity</span>
            <div className="flex items-center rounded-sm border border-line">
              <button
                className="h-10 w-10 cursor-pointer transition-colors hover:text-gold"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
              >
                −
              </button>
              <span className="flex h-10 min-w-10 items-center justify-center border-x border-line px-3">{quantity}</span>
              <button
                className="h-10 w-10 cursor-pointer transition-colors hover:text-gold disabled:opacity-40"
                onClick={() => setQuantity((q) => Math.min(q + 1, product.stock))}
                disabled={outOfStock}
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>
            <span className={`text-sm ${product.stock <= 3 ? "text-accent" : "text-muted"}`}>
              {outOfStock ? "Out of stock" : `${product.stock} left`}
            </span>
          </div>

          {/* Description */}
          {/* md:min-h-24: on short screens (landscape phones) the column scrolls instead of squeezing this to 0px. */}
          <div className="custom-scrollbar mb-6 min-h-0 flex-1 space-y-4 overflow-y-auto pr-3 leading-relaxed md:min-h-24">
            {product.overview && <p>{product.overview}</p>}
            {isPerfume && product.features && (
              <ul className="space-y-1">
                {Object.entries(product.features).map(([key, value]) => (
                  <li key={key} className="flex justify-between border-b border-dotted border-line pb-1">
                    <span className="text-muted">{key}</span>
                    <span>₱{value.toLocaleString()}</span>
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
              <button className="btn w-full" onClick={() => router.push("/auth?form=login")}>
                Sign in to Shop
              </button>
              <p className="mt-2 text-center text-sm text-muted">
                You can browse freely — sign in or{" "}
                <button
                  onClick={() => router.push("/auth")}
                  className="cursor-pointer text-accent underline-offset-4 hover:underline"
                >
                  create an account
                </button>{" "}
                to add items to your bag and order.
              </p>
            </div>
          ) : (
            !currentUser.isAdmin && (
            <div className="flex gap-3">
              <button className="btn flex-1" onClick={handleAddToBag} disabled={outOfStock || justAdded}>
                {outOfStock ? "Out of Stock" : justAdded ? "Added to Bag ✓" : "Add to Bag"}
              </button>
              <button className="btn-outline flex-1" onClick={handleBuyNow} disabled={outOfStock}>
                Buy Now
              </button>
            </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

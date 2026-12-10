import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/router";
import { AiOutlineClose, AiOutlineHome } from "react-icons/ai";
import Dialog from "@/components/Dialog";
import Field from "@/components/Field";
import ProductPhoto from "@/components/ProductPhoto";
import ThemeToggle from "@/components/ThemeToggle";
import Wordmark from "@/components/Wordmark";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import AccountMenu from "@/components/AccountMenu";
import { stockWarning } from "@/lib/cart";
import { api } from "@/lib/fetcher";
import { signInPath } from "@/lib/nextPath";
import { parsePaymentReference } from "@/lib/orderStatus";
import { SHIPPING_COST } from "@/lib/products";
import type { OrderDTO } from "@/types";

const paymentOptions = [{ name: "GCash", logo: "/images/GCASH.png" }];

const emptyInfo = {
  firstName: "",
  lastName: "",
  address: "",
  city: "",
  province: "",
  zip: "",
  phone: "",
  country: "Philippines",
};
type ShippingInfo = typeof emptyInfo;

// Older versions kept the address in localStorage under this key; it now lives on the account.
const legacySavedInfoKey = (email: string) => `savedCheckoutInfo_${email}`;

export default function Checkout() {
  const router = useRouter();
  const { cartItems, clearCart, refreshStock, removeFromCart } = useCart();
  const { currentUser, loading: authLoading } = useAuth();

  const [info, setInfo] = useState<ShippingInfo>(emptyInfo);
  const [selectedPayment, setSelectedPayment] = useState("GCash");
  const [saveAddress, setSaveAddress] = useState(false);
  const [alert, setAlert] = useState("");
  const [showGcashModal, setShowGcashModal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentReference, setPaymentReference] = useState("");
  /** Shown in the GCash window, below the button. */
  const [referenceError, setReferenceError] = useState("");

  const setField = (field: keyof ShippingInfo) => (e: ChangeEvent<HTMLInputElement>) =>
    setInfo((prev) => ({ ...prev, [field]: e.target.value }));

  // Guests can browse but must sign in to order.
  useEffect(() => {
    if (!authLoading && !currentUser) router.replace(signInPath("/checkout"));
  }, [authLoading, currentUser, router]);

  // Pre-fill the address saved on the account; offer to save one if there isn't any.
  useEffect(() => {
    if (!currentUser || currentUser.isAdmin) return;
    try {
      localStorage.removeItem(legacySavedInfoKey(currentUser.email));
    } catch {
      // ignore
    }
    api<{ shippingAddress: ShippingInfo | null }>("/api/account").then((data) => {
      if (!data.success) return;
      if (data.shippingAddress) setInfo(data.shippingAddress);
      setSaveAddress(!data.shippingAddress);
    });
  }, [currentUser]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Someone else may have bought since the bag loaded: check against current stock.
  useEffect(() => {
    refreshStock();
  }, [refreshStock]);

  // Disable scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = showGcashModal ? "hidden" : "auto";
    return () => {
      document.body.style.overflow = "auto";
    };
  }, [showGcashModal]);

  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shippingCost = cartItems.length > 0 ? SHIPPING_COST : 0;
  const total = subtotal + shippingCost;

  const handlePayNow = (e: FormEvent) => {
    e.preventDefault();
    // Empty fields are caught by `required`, which points at the field; this catches the ones with only spaces.
    const { country: _, ...required } = info;
    if (Object.values(required).some((v) => !v.trim())) return setAlert("Please fill in all required fields!");
    if (cartItems.length === 0) return setAlert("Your cart is empty!");
    // Buy Now comes here without passing the bag, so check before showing where to send money.
    const tooMany = cartItems.find((item) => stockWarning(item));
    if (tooMany) return setAlert(`Please fix this in your bag first. ${tooMany.name}: ${stockWarning(tooMany)}`);
    if (!authLoading && !currentUser) return setAlert("You must be logged in to place an order.");
    setAlert("");
    setShowGcashModal(true);
  };

  const processOrder = async () => {
    if (!currentUser) return setAlert("You must be logged in to place an order.");
    const reference = parsePaymentReference(paymentReference);
    if (typeof reference !== "string") return setReferenceError(reference.error);
    setReferenceError("");

    setIsProcessing(true);
    const data = await api<{ order: OrderDTO }>("/api/checkout", {
      body: {
        ...info,
        saveAddress,
        paymentMethod: selectedPayment,
        paymentReference: reference,
        items: cartItems.map((item) => ({ productId: item.id, quantity: item.quantity, size: item.size })),
      },
    });
    setIsProcessing(false);

    if (!data.success) {
      setShowGcashModal(false);
      return setAlert(`Error: ${data.message}`);
    }

    clearCart();
    router.push(`/thankyou?order=${encodeURIComponent(data.order.orderNumber)}`);
  };

  return (
    <div className="min-h-screen bg-paper text-ink">
      {/* Header */}
      <header className="fixed top-0 left-0 z-50 w-full border-b border-line bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" aria-label="Back to the shop" className="flex w-36 items-center gap-3 text-muted transition-colors hover:text-gold">
            <AiOutlineHome size={22} />
            <span className="font-display text-sm tracking-[0.2em] uppercase">Shop</span>
          </Link>
          <Wordmark size="sm" />
          <div className="flex w-36 items-center justify-end gap-5">
            <ThemeToggle />
            {/* No bag item here: the bag is the order summary on this page. */}
            <AccountMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pt-36 pb-20">
        <p className="eyebrow">Checkout</p>
        <h1 className="mt-2 mb-10 font-display text-5xl font-medium">Shipping &amp; Payment</h1>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.3fr_1fr]">
          {/* Form */}
          <form onSubmit={handlePayNow} className="card space-y-4 p-8">
            <Field label="Country" value={info.country} readOnly />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" value={info.firstName} onChange={setField("firstName")} autoComplete="shipping given-name" required />
              <Field label="Last name" value={info.lastName} onChange={setField("lastName")} autoComplete="shipping family-name" required />
            </div>
            <Field label="Address" value={info.address} onChange={setField("address")} autoComplete="shipping street-address" required />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="City" value={info.city} onChange={setField("city")} autoComplete="shipping address-level2" required />
              <Field label="Province" value={info.province} onChange={setField("province")} autoComplete="shipping address-level1" required />
              <Field
                label="ZIP / Postal"
                inputMode="numeric"
                value={info.zip}
                onChange={setField("zip")}
                autoComplete="shipping postal-code"
                required
              />
            </div>
            <Field label="Phone" type="tel" value={info.phone} onChange={setField("phone")} autoComplete="shipping tel" required />

            {/* Payment */}
            <div className="space-y-4 border-t border-line pt-6">
              <div>
                <h2 className="font-display text-2xl font-medium">Payment Method</h2>
                <p className="text-sm text-muted">All transactions are secure and encrypted.</p>
              </div>

              <div className="flex flex-wrap gap-3">
                {paymentOptions.map((option) => {
                  const selected = selectedPayment === option.name;
                  return (
                    <button
                      key={option.name}
                      type="button"
                      onClick={() => setSelectedPayment(option.name)}
                      className={`flex cursor-pointer items-center gap-3 rounded-sm border px-4 py-2 transition-colors ${
                        selected ? "border-gold bg-surface-2" : "border-line hover:border-gold"
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded-full border ${selected ? "border-forest bg-forest" : "border-line"}`}
                      >
                        {selected && <span className="h-1.5 w-1.5 rounded-full bg-forest-ink" />}
                      </span>
                      <span className="relative h-8 w-20 overflow-hidden rounded-sm">
                        <Image src={option.logo} alt={option.name} fill sizes="80px" className="object-contain" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-muted">
                <input
                  type="checkbox"
                  checked={saveAddress}
                  onChange={(e) => setSaveAddress(e.target.checked)}
                  className="accent-[var(--forest)]"
                />
                <span className="text-sm">Save this address to my account for next time</span>
              </label>

              <button type="submit" disabled={isProcessing} className="btn w-full py-3.5">
                {isProcessing ? "Processing..." : "Pay Now"} <span aria-hidden>→</span>
              </button>

              {/* Under Pay Now, not at the top of the form: on a phone the top is off-screen when you tap the button,
                  and below it the message doesn't push the button away from your finger. */}
              {alert && (
                <div role="alert" className="rounded-sm border border-accent/40 bg-accent/10 p-3 text-accent">
                  {alert}
                </div>
              )}
            </div>
          </form>

          {/* Order summary */}
          <aside className="card h-fit p-8">
            <h2 className="mb-6 font-display text-2xl font-medium">Your Order</h2>
            <div className="space-y-4">
              {cartItems.length === 0 && <p className="text-muted italic">Your bag is empty.</p>}
              {cartItems.map((item) => (
                <div key={`${item.id}_${item.size}`} className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="relative h-16 w-14 flex-shrink-0 bg-surface-2">
                      <ProductPhoto src={item.imageUrl} alt={item.name} fill sizes="56px" className="object-cover" />
                    </div>
                    <div>
                      <p className="font-display text-lg leading-tight font-semibold">{item.name}</p>
                      <p className="text-sm text-muted">
                        {item.size ? `${item.size} · ` : ""}Qty {item.quantity}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="whitespace-nowrap">₱{(item.price * item.quantity).toLocaleString()}</span>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item)}
                      disabled={isProcessing}
                      aria-label={`Remove ${item.name}${item.size ? ` (${item.size})` : ""} from your order`}
                      title="Remove"
                      className="cursor-pointer rounded-sm p-1.5 text-muted transition-colors hover:text-accent focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <AiOutlineClose size={16} />
                    </button>
                  </div>
                </div>
              ))}

              <div className="space-y-2 border-t border-line pt-4">
                <div className="flex justify-between text-muted">
                  <span>Shipping</span>
                  <span>₱{shippingCost.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-display text-2xl font-semibold">
                  <span>Total</span>
                  <span>₱{total.toLocaleString()}</span>
                </div>
              </div>

              {/* Leaving checkout keeps the bag; single items are removed from the bag itself. */}
              <Link href="/" className="btn-outline w-full">
                Continue shopping
              </Link>
            </div>
          </aside>
        </div>
      </main>

      {/* GCash modal */}
      {showGcashModal && (
        // Escape is ignored while the order is being placed.
        <Dialog label="Pay with GCash" onClose={() => !isProcessing && setShowGcashModal(false)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="card w-full max-w-sm overflow-hidden shadow-2xl">
              <div className="border-b border-line bg-surface-2 p-5 text-center">
                <h2 className="font-display text-2xl font-medium">Pay with GCash</h2>
                <span className="text-sm text-muted">Jana&apos;s Boutique | janas.work.ph</span>
              </div>

              <form
                className="space-y-4 p-6 text-center"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  processOrder();
                }}
              >
                <p className="text-sm text-muted">Send your payment to the following GCash number:</p>
                <p className="font-display text-2xl tracking-wider">0948-892-9764</p>
                <p className="text-lg">
                  Amount: <span className="font-semibold text-accent">₱{total.toLocaleString()}</span>
                </p>
                <div className="text-left">
                  <Field
                    label="GCash reference no."
                    value={paymentReference}
                    onChange={(e) => {
                      setPaymentReference(e.target.value);
                      setReferenceError("");
                    }}
                    inputMode="numeric"
                    autoComplete="off"
                    required
                    aria-invalid={referenceError ? true : undefined}
                    aria-describedby="reference-help"
                  />
                  <p id="reference-help" className="mt-1.5 text-sm text-muted">
                    It&apos;s on your GCash receipt. We check it before we ship your order.
                  </p>
                </div>
                <button type="submit" disabled={isProcessing} className="btn w-full">
                  {isProcessing ? "Placing your order..." : "Place order"}
                </button>
                {/* Below the button, so the message doesn't move it. Always rendered so it is announced. */}
                <p role="alert" className="text-sm text-accent empty:hidden">
                  {referenceError}
                </p>
                <button type="button" onClick={() => setShowGcashModal(false)} className="btn-outline w-full">
                  Cancel
                </button>
              </form>

              <div className="flex justify-center border-t border-line p-4">
                <Image src="/images/GCASH.png" alt="GCash Logo" width={96} height={40} className="h-auto w-24" />
              </div>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/router";

export default function ThankYou() {
  const router = useRouter();
  const order = typeof router.query.order === "string" ? router.query.order : "";

  // Checkout sends the order number. Without one there's nothing to confirm (the page was opened directly).
  useEffect(() => {
    if (router.isReady && !order) router.replace("/");
  }, [router, order]);

  if (!order) return null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-6 text-ink">
      <div className="card max-w-xl px-10 py-14 text-center">
        <p className="eyebrow">Order Placed</p>
        <h1 className="mt-4 font-display text-5xl font-medium italic">Thank you</h1>
        <div className="mx-auto my-6 h-px w-16 bg-gold" />
        <p className="text-lg">Your order is placed. We&apos;ll check your GCash payment, then ship it.</p>
        <p className="mt-2 font-display text-2xl tracking-wider">{order}</p>
        <p className="mt-4 text-lg text-muted">
          A receipt with your items and total is on its way to your email. You can also find this order any time in
          My orders.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/profile" className="btn">
            View my orders
          </Link>
          <Link href="/" className="btn-outline">
            Back to the shop
          </Link>
        </div>
      </div>
    </div>
  );
}

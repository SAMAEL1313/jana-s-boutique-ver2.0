import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import AccountSettings from "@/components/AccountSettings";
import Navbar from "@/components/Navbar";
import ProductPhoto from "@/components/ProductPhoto";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/fetcher";
import { signInPath } from "@/lib/nextPath";
import { customerPaymentNote, ORDER_STATUS_LABEL } from "@/lib/orderStatus";
import type { OrderDTO } from "@/types";

export default function Profile() {
  const router = useRouter();
  const { currentUser, loading } = useAuth();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersFailed, setOrdersFailed] = useState(false);
  const tab = router.query.tab === "account" ? "account" : "orders";
  const showTab = (next: "orders" | "account") =>
    router.replace({ pathname: "/profile", query: next === "account" ? { tab: next } : {} }, undefined, { shallow: true });

  useEffect(() => {
    if (loading) return;
    if (!currentUser) {
      router.replace(signInPath(router.asPath));
      return;
    }
    api<{ orders: OrderDTO[] }>("/api/orders/mine").then((data) => {
      if (data.success) setOrders(data.orders);
      setOrdersFailed(!data.success);
      setOrdersLoading(false);
    });
  }, [currentUser, loading, router]);

  if (!currentUser) return null;

  return (
    <div className="min-h-screen bg-paper text-ink">
      <Navbar />

      <main className="mx-auto w-full max-w-4xl px-6 pt-48 pb-20">
        <p className="eyebrow">My account</p>
        <h1 className="mt-2 mb-6 font-display text-5xl font-medium">
          {tab === "account" ? "Account Settings" : "Order History"}
        </h1>
        <nav aria-label="Profile" className="mb-10 flex gap-6 font-display text-sm font-semibold tracking-[0.2em]">
          {(["orders", "account"] as const).map((t) => (
            <button
              key={t}
              onClick={() => showTab(t)}
              aria-current={tab === t ? "page" : undefined}
              className={`link-underline cursor-pointer py-3 uppercase transition-colors after:bottom-2 hover:text-gold ${tab === t ? "text-ink after:w-full" : "text-muted"}`}
            >
              {t === "orders" ? "Orders" : "Account"}
            </button>
          ))}
        </nav>

        {tab === "account" ? (
          <AccountSettings key={currentUser.id} user={currentUser} />
        ) : ordersLoading ? (
          <p className="text-muted italic">Loading orders...</p>
        ) : ordersFailed && orders.length === 0 ? (
          <p role="alert" className="text-accent">
            We couldn&apos;t load your orders. Please refresh the page.
          </p>
        ) : orders.length === 0 ? (
          <div className="card flex h-64 flex-col items-center justify-center gap-4 text-center">
            <p className="font-display text-2xl italic">No orders yet</p>
            <p className="text-muted">Go to the store to place an order.</p>
            <Link href="/" className="btn-outline">
              Browse the collection
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map((order) => (
              <article key={order.id} className="card p-6">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold">{order.orderNumber}</h2>
                    <p className="text-sm text-muted">
                      {new Date(order.createdAt).toLocaleString()} · {order.paymentMethod}
                    </p>
                  </div>
                  <div className="flex flex-col gap-0.5 sm:items-end sm:text-right">
                    <p className={`font-display text-lg font-semibold ${order.status === "cancelled" ? "text-muted" : "text-moss"}`}>
                      {ORDER_STATUS_LABEL[order.status]}
                    </p>
                    {customerPaymentNote(order) && (
                      <p className={`text-sm ${order.paymentStatus === "unpaid" ? "text-accent" : "text-muted"}`}>
                        {customerPaymentNote(order)}
                      </p>
                    )}
                  </div>
                </div>

                {order.items.map((item) => (
                  <div key={item.id} className="mb-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="relative h-16 w-14 flex-shrink-0 bg-surface-2">
                        <ProductPhoto src={item.imageUrl} alt={item.name} fill sizes="56px" className="object-cover" />
                      </div>
                      <div>
                        <p className="font-display text-lg leading-tight font-semibold">{item.name}</p>
                        <p className="text-sm text-muted">
                          {item.size ? `${item.size} · ` : ""}
                          {item.quantity} × ₱{item.unitPrice.toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <span>₱{(item.unitPrice * item.quantity).toLocaleString()}</span>
                  </div>
                ))}

                <div className="mt-4 space-y-1 border-t border-line pt-3">
                  <div className="flex justify-between text-sm text-muted">
                    <span>Shipping</span>
                    <span>₱{order.shippingCost.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between font-display text-xl font-semibold">
                    <span>Total</span>
                    <span>₱{order.totalAmount.toLocaleString()}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

import { useEffect, useState } from "react";
import Link from "next/link";
import AdminLayout from "@/components/AdminLayout";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/fetcher";

interface LowStockItem {
  productId: number;
  name: string;
  size: string | null;
  stock: number;
  reorderLevel: number;
}

interface Stats {
  totalProducts: number;
  totalOrders: number;
  totalEarnings: number;
  /** Active products and sizes below their low-stock level, lowest first. */
  lowStock: LowStockItem[];
}

export default function AdminDashboard() {
  const { currentUser } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!currentUser?.isAdmin) return;
    api<Stats>("/api/admin/stats").then((data) => {
      if (data.success) setStats(data);
      else {
        console.error("Error fetching stats:", data.message);
        setFailed(true);
      }
    });
  }, [currentUser]);

  const cards = stats && [
    { label: "Items Sold", value: stats.totalProducts.toLocaleString() },
    { label: "Total Orders", value: stats.totalOrders.toLocaleString() },
    { label: "Total Earnings", value: `₱${stats.totalEarnings.toLocaleString()}` },
  ];

  return (
    <AdminLayout title="Dashboard Overview">

      {failed ? (
        <p role="alert" className="text-accent">We couldn&apos;t load the numbers. Please refresh the page.</p>
      ) : !cards ? (
        <p className="text-muted italic">Loading the numbers...</p>
      ) : (
        <div className="mb-12 grid grid-cols-1 gap-8 md:grid-cols-3">
          {cards.map((card) => (
            <div key={card.label} className="card p-8">
              <p className="eyebrow">{card.label}</p>
              <p className="mt-4 font-display text-5xl font-medium text-ink">{card.value}</p>
            </div>
          ))}
        </div>
      )}

      {stats && (
        <section aria-labelledby="low-stock-heading" className="card p-6 md:p-8">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="low-stock-heading" className="font-display text-2xl font-medium">
              Low stock
            </h2>
            <Link href="/admin/products" className="text-sm text-muted underline-offset-4 hover:text-gold hover:underline">
              Restock in Products
            </Link>
          </div>
          {stats.lowStock.length === 0 ? (
            <p className="text-muted">Nothing is below its low-stock level.</p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.lowStock.map((item) => (
                <li key={`${item.productId}-${item.size ?? ""}`} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                  <span>
                    {item.name}
                    {item.size && <span className="text-muted"> · {item.size}</span>}
                  </span>
                  <span className={item.stock === 0 ? "font-semibold text-accent" : "text-ink"}>
                    {item.stock === 0 ? "Sold out" : `${item.stock} left`}
                    <span className="text-muted"> (alert below {item.reorderLevel})</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </AdminLayout>
  );
}

import { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/fetcher";

interface Stats {
  totalProducts: number;
  totalOrders: number;
  totalEarnings: number;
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
    </AdminLayout>
  );
}

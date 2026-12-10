import { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { useAuth } from "@/context/AuthContext";
import { describeActivity, type ActivityEntry } from "@/lib/activity";
import { api } from "@/lib/fetcher";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });

/** History of admin changes to products and orders (the audit_log table). */
export default function AdminActivity() {
  const { currentUser } = useAuth();
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!currentUser?.isAdmin) return;
    api<{ entries: ActivityEntry[] }>("/api/admin/activity").then((data) => {
      if (data.success) setEntries(data.entries);
      else {
        console.error("Error fetching activity:", data.message);
        setFailed(true);
      }
    });
  }, [currentUser]);

  return (
    <AdminLayout title="Activity">
      <p className="mb-6 text-muted">The latest 100 changes to products, order status and payments.</p>
      {failed ? (
        <p role="alert" className="text-accent">We couldn&apos;t load the activity. Please refresh the page.</p>
      ) : !entries ? (
        <p className="text-muted italic">Loading activity...</p>
      ) : entries.length === 0 ? (
        <p className="text-muted italic">No changes yet.</p>
      ) : (
        <ol className="card divide-y divide-line">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
              <span>{describeActivity(entry)}</span>
              <time dateTime={entry.createdAt} className="shrink-0 text-sm text-muted">
                {when(entry.createdAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </AdminLayout>
  );
}

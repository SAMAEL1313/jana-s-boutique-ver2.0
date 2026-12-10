import { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import Dialog from "@/components/Dialog";
import ProductPhoto from "@/components/ProductPhoto";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/fetcher";
import { DEFAULT_PAGE_SIZE, pageCount } from "@/lib/paging";
import {
  canCancel,
  forwardBlocked,
  nextStatus,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  paymentActions,
} from "@/lib/orderStatus";
import type { OrderDTO, OrderStatus, PaymentStatus } from "@/types";

const th = "px-4 py-3 text-left font-display text-sm font-semibold text-muted";
const td = "px-4 py-3 align-top";
// Order numbers (ORD-<time>-<n>), amounts and dates stay on one line.
const tdOneLine = `${td} whitespace-nowrap`;

const statusTone: Record<OrderStatus, string> = {
  pending: "border-gold text-gold",
  shipped: "border-forest text-moss",
  delivered: "border-forest bg-forest text-forest-ink",
  cancelled: "border-line text-muted line-through",
};

const paymentTone: Record<PaymentStatus, string> = {
  unpaid: "border-accent text-accent",
  paid: "border-forest text-moss",
  refund_due: "border-accent bg-accent text-accent-ink",
  refunded: "border-line text-muted",
};

function Badge({ tone, children }: { tone: string; children: string }) {
  return <span className={`inline-block rounded-sm border px-2 py-0.5 text-sm whitespace-nowrap ${tone}`}>{children}</span>;
}

const smallButton =
  "cursor-pointer rounded-sm border border-line px-3 py-1.5 text-sm whitespace-nowrap transition-colors hover:border-gold hover:text-gold focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

export default function AdminOrders() {
  const { currentUser } = useAuth();
  const [orders, setOrders] = useState<OrderDTO[] | null>(null);
  const [failed, setFailed] = useState(false);
  /** The order whose change is being saved. */
  const [busyId, setBusyId] = useState<number | null>(null);
  /** A refused change, shown in that order's row below its buttons. */
  const [rowError, setRowError] = useState<{ id: number; message: string } | null>(null);
  const [cancelling, setCancelling] = useState<OrderDTO | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    if (!currentUser?.isAdmin) return;
    setOrders(null);
    api<{ orders: OrderDTO[]; total: number }>(`/api/orders?page=${page}&pageSize=${DEFAULT_PAGE_SIZE}`).then((data) => {
      if (data.success) {
        setOrders(data.orders);
        setTotal(data.total);
      } else {
        console.error("Error fetching orders:", data.message);
        setFailed(true);
      }
    });
  }, [currentUser, page]);
  const pages = pageCount(total, DEFAULT_PAGE_SIZE);

  /** Sends one change and puts the order the server returns in its row. */
  const change = async (id: number, url: string, method: string, body?: object) => {
    setRowError(null);
    setBusyId(id);
    const data = await api<{ order: OrderDTO }>(url, { method, body });
    setBusyId(null);
    if (data.success) {
      setOrders((prev) => prev && prev.map((o) => (o.id === id ? data.order : o)));
      return true;
    }
    setRowError({ id, message: data.message });
    return false;
  };

  const confirmCancel = async () => {
    if (!cancelling) return;
    const id = cancelling.id;
    await change(id, `/api/admin/orders/${id}/cancel`, "POST");
    setCancelling(null);
  };

  return (
    <AdminLayout title="Orders">
      {/* relative: keeps the screen-reader labels inside the scrolling box, so the page itself never scrolls sideways. */}
      <div className="card relative overflow-x-auto">
        <table className="min-w-full divide-y divide-line">
          <thead className="bg-surface-2">
            <tr>
              {["Order", "Customer", "Items", "Payment", "Status"].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-line bg-surface text-ink">
            {failed ? (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-center text-accent">
                  <span role="alert">We couldn&apos;t load the orders. Please refresh the page.</span>
                </td>
              </tr>
            ) : !orders ? (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-center text-muted italic">
                  Loading orders...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-center text-muted">
                  No orders found.
                </td>
              </tr>
            ) : (
              orders.map((order) => {
                const next = nextStatus(order.status);
                const blocked = forwardBlocked(order);
                const busy = busyId === order.id;
                return (
                  <tr key={order.id} className="hover:bg-surface-2">
                    <td className={tdOneLine}>
                      <p className="font-medium">{order.orderNumber}</p>
                      <p className="text-sm text-muted">{new Date(order.createdAt).toLocaleString()}</p>
                      <p className="mt-2">₱{order.totalAmount.toLocaleString()}</p>
                      <p className="text-sm text-muted">incl. ₱{order.shippingCost.toLocaleString()} shipping</p>
                    </td>
                    <td className={`${td} min-w-44`}>
                      <p>
                        {order.firstName} {order.lastName}
                      </p>
                      <p className="text-sm text-muted">{order.email}</p>
                      <p className="text-sm text-muted">{order.phone}</p>
                      <p className="text-sm text-muted">
                        {order.address}, {order.city}, {order.province}, {order.zip}
                      </p>
                    </td>
                    <td className={`${td} min-w-44`}>
                      <div className="flex flex-col gap-1">
                        {order.items.map((item) => (
                          <div key={item.id} className="flex items-center gap-2">
                            <div className="relative h-10 w-10 flex-shrink-0">
                              <ProductPhoto src={item.imageUrl} alt={item.name} fill sizes="40px" className="rounded-sm object-cover" />
                            </div>
                            <span className="text-sm">
                              {item.name}
                              {item.size ? ` (${item.size})` : ""} x{item.quantity}
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className={td}>
                      <div className="flex flex-col items-start gap-1.5">
                        <Badge tone={paymentTone[order.paymentStatus]}>{PAYMENT_STATUS_LABEL[order.paymentStatus]}</Badge>
                        <p className="text-sm text-muted">
                          {order.paymentMethod}
                          {order.paymentReference ? ` · Ref. ${order.paymentReference}` : ""}
                        </p>
                        {paymentActions(order).map((action) => (
                          <button
                            key={action.value}
                            type="button"
                            disabled={busy}
                            className={smallButton}
                            onClick={() =>
                              change(order.id, `/api/admin/orders/${order.id}`, "PATCH", { paymentStatus: action.value })
                            }
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className={td}>
                      <div className="flex flex-col items-start gap-1.5">
                        {next ? (
                          <label className="flex flex-col gap-1">
                            <span className="sr-only">Status of order {order.orderNumber}</span>
                            {/* Only the current status and the next one: orders move forward one step at a time. */}
                            <select
                              value={order.status}
                              disabled={busy}
                              onChange={(e) =>
                                change(order.id, `/api/admin/orders/${order.id}`, "PATCH", { status: e.target.value })
                              }
                              className="input-field w-auto cursor-pointer py-1.5 text-sm disabled:cursor-not-allowed"
                            >
                              <option value={order.status}>{ORDER_STATUS_LABEL[order.status]}</option>
                              <option value={next} disabled={!!blocked}>
                                {ORDER_STATUS_LABEL[next]}
                              </option>
                            </select>
                          </label>
                        ) : (
                          <Badge tone={statusTone[order.status]}>{ORDER_STATUS_LABEL[order.status]}</Badge>
                        )}
                        {next && blocked && <p className="max-w-48 text-sm text-muted">{blocked}</p>}
                        {order.statusUpdatedAt && (
                          <p className="max-w-48 text-sm text-muted">
                            since {new Date(order.statusUpdatedAt).toLocaleString()}
                          </p>
                        )}
                        {canCancel(order.status) && (
                          <button
                            type="button"
                            disabled={busy}
                            className={`${smallButton} hover:border-accent hover:text-accent`}
                            onClick={() => {
                              setRowError(null);
                              setCancelling(order);
                            }}
                          >
                            Cancel order
                          </button>
                        )}
                        {rowError?.id === order.id && (
                          <p role="alert" className="max-w-56 text-sm text-accent">
                            {rowError.message}
                          </p>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <nav aria-label="Order pages" className="mt-4 flex items-center justify-end gap-3 text-sm">
          <button className={smallButton} onClick={() => setPage(page - 1)} disabled={page === 1 || !orders}>
            Previous
          </button>
          <span className="text-muted">
            Page {page} of {pages} · {total} orders
          </span>
          <button className={smallButton} onClick={() => setPage(page + 1)} disabled={page >= pages || !orders}>
            Next
          </button>
        </nav>
      )}

      {cancelling && (
        <Dialog label={`Cancel order ${cancelling.orderNumber}`} onClose={() => busyId === null && setCancelling(null)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="card w-full max-w-md p-7 shadow-2xl">
              <h2 className="font-display text-2xl font-medium">Cancel order {cancelling.orderNumber}?</h2>
              <p className="mt-3 text-muted">
                The items go back to stock. A cancelled order can&apos;t be reopened.
                {cancelling.paymentStatus === "paid" && " The payment will be marked as refund due."}
              </p>
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button type="button" className="btn-outline" disabled={busyId !== null} onClick={() => setCancelling(null)}>
                  Keep order
                </button>
                <button
                  type="button"
                  className="btn !bg-accent !text-accent-ink hover:!bg-accent-hover"
                  disabled={busyId !== null}
                  onClick={confirmCancel}
                >
                  {busyId !== null ? "Cancelling..." : "Cancel order"}
                </button>
              </div>
            </div>
          </div>
        </Dialog>
      )}
    </AdminLayout>
  );
}

"use client";

import { useEffect, useState } from "react";
import { ChevronDown, RefreshCw, Trash2 } from "lucide-react";

type OrderStatus = "NEW" | "PREPARING" | "SERVED" | "CANCELLED";

type AdminOrder = {
  id: string;
  number: number;
  locationType: "TABLE" | "ROOM";
  locationNumber: string;
  waiterName: string;
  note: string | null;
  status: OrderStatus;
  createdAt: string;
  items: {
    id: string;
    name: string;
    categoryName: string;
    quantity: number;
    unitPrice: number;
    unitPriceUsd: number | null;
  }[];
};

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  NEW: "New",
  PREPARING: "Preparing",
  SERVED: "Served",
  CANCELLED: "Cancelled",
};

const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  NEW: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  PREPARING: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  SERVED: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  CANCELLED: "border-rose-400/30 bg-rose-400/10 text-rose-200",
};

const ORDER_DATE_FORMAT = new Intl.DateTimeFormat("en-ET", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Addis_Ababa",
});

function formatCurrency(amount: number, currency: "ETB" | "USD") {
  return new Intl.NumberFormat(currency === "ETB" ? "en-ET" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function getOrderTotal(order: AdminOrder) {
  let totalEtb = 0;
  let totalUsd = 0;
  let hasUsdItems = false;

  for (const item of order.items) {
    if (item.unitPrice > 0) {
      totalEtb += item.unitPrice * item.quantity;
    } else if (item.unitPriceUsd !== null) {
      totalUsd += item.unitPriceUsd * item.quantity;
      hasUsdItems = true;
    }
  }

  const totals: string[] = [];
  if (totalEtb > 0) totals.push(formatCurrency(totalEtb, "ETB"));
  if (hasUsdItems) totals.push(formatCurrency(totalUsd, "USD"));
  return totals.length > 0 ? totals.join(" + ") : formatCurrency(0, "ETB");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export default function AdminOrders() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [expandedWaiter, setExpandedWaiter] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const waiterNames = Array.from(new Set(orders.map((order) => order.waiterName)))
    .sort((left, right) => left.localeCompare(right));

  useEffect(() => {
    let mounted = true;
    let requestInProgress = false;

    const loadOrders = async () => {
      if (requestInProgress) return;
      requestInProgress = true;

      try {
        const response = await fetch("/api/admin/orders", { cache: "no-store" });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = isRecord(result) && typeof result.error === "string"
            ? result.error
            : "Could not load orders.";
          throw new Error(message);
        }
        if (!isRecord(result) || !Array.isArray(result.orders)) {
          throw new Error("The orders response is invalid.");
        }

        if (mounted) {
          setOrders(result.orders as AdminOrder[]);
          setError("");
        }
      } catch (loadError) {
        if (mounted) {
          setError(loadError instanceof Error ? loadError.message : "Could not load orders.");
        }
      } finally {
        requestInProgress = false;
        if (mounted) setLoading(false);
      }
    };

    const refreshVisible = () => {
      if (document.visibilityState === "visible") void loadOrders();
    };

    void loadOrders();
    const timer = window.setInterval(refreshVisible, 5000);
    document.addEventListener("visibilitychange", refreshVisible);

    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, []);

  return (
    <section className="space-y-4 border-t border-white/10 pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Orders by waiter</h2>
          <p className="text-xs text-stone-400">
            {orders.length} recent {orders.length === 1 ? "order" : "orders"} · Updates every 5 seconds
          </p>
        </div>
        <RefreshCw className={`h-4 w-4 text-stone-400 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
      </div>

      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {deleteError && <p role="alert" className="text-sm text-rose-300">{deleteError}</p>}

      {loading ? (
        <p role="status" className="text-sm text-stone-400">Loading orders...</p>
      ) : orders.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-stone-950 p-5 text-sm text-stone-400">
          No waiter orders yet.
        </p>
      ) : (
        <div className="space-y-3">
          {waiterNames.map((waiterName, index) => {
            const waiterOrders = orders.filter((order) => order.waiterName === waiterName);
            const isExpanded = expandedWaiter === waiterName;
            const ordersId = `waiter-orders-${index}`;

            const deleteOrder = async (order: AdminOrder) => {
    if (deletingOrderId !== null || !window.confirm("Delete order #" + order.number + "? This cannot be undone.")) return;

    setDeletingOrderId(order.id);
    setDeleteError("");
    try {
      const response = await fetch("/api/admin/orders", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: order.id }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = isRecord(result) && typeof result.error === "string"
          ? result.error
          : "Could not delete order.";
        throw new Error(message);
      }

      setOrders((current) => current.filter((currentOrder) => currentOrder.id !== order.id));
    } catch (deleteError) {
      setDeleteError(deleteError instanceof Error ? deleteError.message : "Could not delete order.");
    } finally {
      setDeletingOrderId(null);
    }
  };

  return (
              <section key={waiterName} className="overflow-hidden rounded-xl border border-white/10 bg-stone-950">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={ordersId}
                  onClick={() => setExpandedWaiter(isExpanded ? null : waiterName)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition hover:bg-white/5"
                >
                  <span>
                    <span className="block font-semibold text-white">{waiterName}</span>
                    <span className="mt-1 block text-xs text-stone-400">
                      {waiterOrders.length} {waiterOrders.length === 1 ? "order" : "orders"}
                    </span>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-5 w-5 shrink-0 text-stone-400 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                  />
                </button>

                {isExpanded && (
                  <div id={ordersId} className="grid gap-4 border-t border-white/10 p-4 lg:grid-cols-2">
                    {waiterOrders.map((order) => (
                      <article key={order.id} className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="font-bold">Order #{order.number}</h3>
                            <time className="text-xs text-stone-500" dateTime={order.createdAt}>
                              {ORDER_DATE_FORMAT.format(new Date(order.createdAt))}
                            </time>
                          </div>
                          <span className={`rounded-full border px-2.5 py-1 text-xs ${ORDER_STATUS_STYLES[order.status]}`}>
                            {ORDER_STATUS_LABELS[order.status]}
                          </span>
                        </div>

                        <dl className="border-y border-white/10 py-3 text-sm">
                          <div>
                            <dt className="text-xs text-stone-500">Table / room</dt>
                            <dd className="font-semibold">
                              {order.locationType === "TABLE" ? "Table" : "Room"} {order.locationNumber}
                            </dd>
                          </div>
                        </dl>

                        <ul className="space-y-2 text-sm">
                          {order.items.map((item) => (
                            <li key={item.id} className="flex justify-between gap-3">
                              <span>
                                <span className="text-amber-300">{item.quantity}×</span> {item.name}
                                <small className="ml-2 text-stone-500">{item.categoryName}</small>
                              </span>
                              <span className="whitespace-nowrap text-stone-300">
                                {item.unitPrice > 0
                                  ? formatCurrency(item.unitPrice * item.quantity, "ETB")
                                  : item.unitPriceUsd !== null
                                    ? formatCurrency(item.unitPriceUsd * item.quantity, "USD")
                                    : "—"}
                              </span>
                            </li>
                          ))}
                        </ul>

                        {order.note && (
                          <p className="border-t border-white/10 pt-3 text-sm text-stone-300">
                            <span className="text-stone-500">Note:</span> {order.note}
                          </p>
                        )}

                        <p className="text-right text-sm font-bold text-amber-300">
                          Total: {getOrderTotal(order)} <button type="button" aria-label={"Delete order #" + order.number} disabled={deletingOrderId !== null} onClick={() => void deleteOrder(order)} className="ml-3 inline-flex items-center gap-1 rounded-lg border border-rose-400/40 px-2.5 py-1.5 text-xs text-rose-300 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />{deletingOrderId === order.id ? "Deleting..." : "Delete order"}</button>
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}

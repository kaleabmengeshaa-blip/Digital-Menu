"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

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
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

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
          <h2 className="text-2xl font-bold">Waiter orders</h2>
          <p className="text-xs text-stone-400">
            {orders.length} recent {orders.length === 1 ? "order" : "orders"} · Updates every 5 seconds
          </p>
        </div>
        <RefreshCw className={`h-4 w-4 text-stone-400 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
      </div>

      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}

      {loading ? (
        <p role="status" className="text-sm text-stone-400">Loading orders...</p>
      ) : orders.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-stone-950 p-5 text-sm text-stone-400">
          No waiter orders yet.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {orders.map((order) => (
            <article key={order.id} className="space-y-3 rounded-xl border border-white/10 bg-stone-950 p-4">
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

              <dl className="grid grid-cols-2 gap-3 border-y border-white/10 py-3 text-sm">
                <div>
                  <dt className="text-xs text-stone-500">Table / room</dt>
                  <dd className="font-semibold">
                    {order.locationType === "TABLE" ? "Table" : "Room"} {order.locationNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-stone-500">Taken by</dt>
                  <dd className="font-semibold">{order.waiterName}</dd>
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
                Total: {getOrderTotal(order)}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

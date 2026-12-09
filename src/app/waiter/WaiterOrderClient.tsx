'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, Check, Loader2, Minus, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react';
import { createWaiterOrder } from './actions';

type MenuDish = {
  id: string;
  name: string;
  description: string;
  priceEtb: number;
  priceUsd: number | null;
  isAvailable: boolean;
};

type MenuCategory = {
  id: string;
  name: string;
  items: MenuDish[];
};

type OrderStatus = 'NEW' | 'PREPARING' | 'SERVED' | 'CANCELLED';
type LocationType = 'TABLE' | 'ROOM';

type OrderItem = {
  id: string;
  name: string;
  categoryName: string;
  quantity: number;
  unitPrice: number;
  unitPriceUsd: number | null;
};

type RecentOrder = {
  id: string;
  number: number;
  locationType: LocationType;
  locationNumber: string;
  waiterName: string;
  note: string | null;
  status: OrderStatus;
  createdAt: string;
  items: OrderItem[];
};

type WaiterOrderClientProps = {
  categories: MenuCategory[];
  initialOrders: RecentOrder[];
};

type PricedQuantity = {
  quantity: number;
  priceEtb: number;
  priceUsd: number | null;
};

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  NEW: 'New',
  PREPARING: 'Preparing',
  SERVED: 'Served',
  CANCELLED: 'Cancelled',
};

const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  NEW: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  PREPARING: 'border-sky-400/30 bg-sky-400/10 text-sky-200',
  SERVED: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  CANCELLED: 'border-rose-400/30 bg-rose-400/10 text-rose-200',
};

const ADDIS_ABABA_DATE_FORMAT = new Intl.DateTimeFormat('en-ET', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Addis_Ababa',
});

function formatCurrency(amount: number, currency: 'ETB' | 'USD') {
  return new Intl.NumberFormat(currency === 'ETB' ? 'en-ET' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function getDishPrice(dish: Pick<MenuDish, 'priceEtb' | 'priceUsd'>) {
  if (dish.priceEtb > 0) return formatCurrency(dish.priceEtb, 'ETB');
  if (dish.priceUsd !== null) return formatCurrency(dish.priceUsd, 'USD');
  return 'Price unavailable';
}

function formatTotal(items: PricedQuantity[]) {
  let totalEtb = 0;
  let totalUsd = 0;
  let hasUsdItems = false;

  for (const item of items) {
    if (item.priceEtb > 0) {
      totalEtb += item.priceEtb * item.quantity;
    } else if (item.priceUsd !== null) {
      totalUsd += item.priceUsd * item.quantity;
      hasUsdItems = true;
    }
  }

  const totals: string[] = [];
  if (totalEtb > 0) totals.push(formatCurrency(totalEtb, 'ETB'));
  if (hasUsdItems) totals.push(formatCurrency(totalUsd, 'USD'));
  return totals.length > 0 ? totals.join(' + ') : formatCurrency(0, 'ETB');
}

function formatDate(value: string) {
  return ADDIS_ABABA_DATE_FORMAT.format(new Date(value));
}

function getOrderLocation(order: Pick<RecentOrder, 'locationType' | 'locationNumber'>) {
  return `${order.locationType === 'TABLE' ? 'Table' : 'Room'} ${order.locationNumber}`;
}

export default function WaiterOrderClient({
  categories,
  initialOrders,
}: WaiterOrderClientProps) {
  const [activeCategory, setActiveCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [locationType, setLocationType] = useState<LocationType>('TABLE');
  const [locationNumber, setLocationNumber] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [recentOrders, setRecentOrders] = useState(initialOrders);
  const orderPanelRef = useRef<HTMLDivElement>(null);

  const normalizedSearch = search.trim().toLowerCase();
  const visibleCategories = useMemo(
    () =>
      categories
        .filter((category) => activeCategory === 'all' || category.id === activeCategory)
        .map((category) => ({
          ...category,
          items: category.items.filter(
            (item) =>
              !normalizedSearch ||
              item.name.toLowerCase().includes(normalizedSearch) ||
              item.description.toLowerCase().includes(normalizedSearch)
          ),
        }))
        .filter((category) => category.items.length > 0),
    [activeCategory, categories, normalizedSearch]
  );

  const selectedDishes = useMemo(
    () =>
      categories.flatMap((category) =>
        category.items
          .filter((item) => (quantities[item.id] ?? 0) > 0)
          .map((item) => ({ ...item, categoryName: category.name, quantity: quantities[item.id] }))
      ),
    [categories, quantities]
  );

  const itemCount = selectedDishes.reduce((total, item) => total + item.quantity, 0);
  const orderTotal = formatTotal(
    selectedDishes.map((item) => ({
      quantity: item.quantity,
      priceEtb: item.priceEtb,
      priceUsd: item.priceUsd,
    }))
  );

  function changeQuantity(menuItemId: string, delta: number) {
    setQuantities((current) => {
      const nextQuantity = (current[menuItemId] ?? 0) + delta;
      if (nextQuantity <= 0) {
        const next = { ...current };
        delete next[menuItemId];
        return next;
      }
      if (nextQuantity > 99) return current;
      return { ...current, [menuItemId]: nextQuantity };
    });
  }

  function removeDish(menuItemId: string) {
    setQuantities((current) => {
      const next = { ...current };
      delete next[menuItemId];
      return next;
    });
  }

  async function saveOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || selectedDishes.length === 0 || !locationNumber.trim()) return;

    setIsSaving(true);
    setMessage(null);
    try {
      const result = await createWaiterOrder({
        locationType,
        locationNumber: locationNumber.trim(),
        note,
        items: selectedDishes.map((item) => ({
          menuItemId: item.id,
          quantity: item.quantity,
        })),
      });

      if (!result.ok) {
        setMessage({ type: 'error', text: result.message });
        return;
      }

      setRecentOrders((current) =>
        [result.order, ...current.filter((order) => order.id !== result.order.id)].slice(0, 15)
      );
      setQuantities({});
      setLocationNumber('');
      setNote('');
      setMessage({ type: 'success', text: result.message });
    } catch {
      setMessage({ type: 'error', text: 'Could not save the order. Please try again.' });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mt-6 pb-28 lg:pb-8">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-label="Menu" className="min-w-0">
          <div className="flex flex-col gap-4">
            <label className="relative block">
              <span className="sr-only">Search dishes</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search dishes..."
                className="w-full rounded-xl border border-white/10 bg-[#14171c] py-3 pl-10 pr-4 text-sm text-stone-100 outline-none transition placeholder:text-stone-500 focus:border-amber-400/60"
              />
            </label>

            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                aria-pressed={activeCategory === 'all'}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
                  activeCategory === 'all'
                    ? 'border-amber-400 bg-amber-400 text-stone-950'
                    : 'border-white/10 bg-white/[0.03] text-stone-300 hover:border-amber-400/40'
                }`}
              >
                All
              </button>
              {categories.map((category) => (
                <button
                  type="button"
                  key={category.id}
                  onClick={() => setActiveCategory(category.id)}
                  aria-pressed={activeCategory === category.id}
                  className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
                    activeCategory === category.id
                      ? 'border-amber-400 bg-amber-400 text-stone-950'
                      : 'border-white/10 bg-white/[0.03] text-stone-300 hover:border-amber-400/40'
                  }`}
                >
                  {category.name}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 space-y-8">
            {visibleCategories.map((category) => (
              <section key={category.id} aria-labelledby={`category-${category.id}`}>
                <h2
                  id={`category-${category.id}`}
                  className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-amber-300"
                >
                  {category.name}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {category.items.map((dish) => {
                    const quantity = quantities[dish.id] ?? 0;
                    return (
                      <article
                        key={dish.id}
                        className="flex min-h-36 flex-col justify-between rounded-2xl border border-white/10 bg-[#14171c] p-4"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="font-semibold text-white">{dish.name}</h3>
                            {!dish.isAvailable && (
                              <span className="shrink-0 rounded-full border border-rose-400/30 bg-rose-400/10 px-2.5 py-1 text-[11px] font-semibold text-rose-200">
                                Sold out
                              </span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-stone-400">
                            {dish.description}
                          </p>
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-amber-200">{getDishPrice(dish)}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label={`Decrease ${dish.name} quantity`}
                              disabled={!dish.isAvailable || quantity === 0}
                              onClick={() => changeQuantity(dish.id, -1)}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-stone-200 transition hover:border-amber-400/40 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="min-w-5 text-center text-sm font-semibold text-white">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase ${dish.name} quantity`}
                              disabled={!dish.isAvailable || quantity >= 99}
                              onClick={() => changeQuantity(dish.id, 1)}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-400/10 text-amber-200 transition hover:bg-amber-400/20 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}

            {visibleCategories.length === 0 && (
              <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-stone-500">
                No dishes match your search.
              </p>
            )}
          </div>
        </section>

        <div
          ref={orderPanelRef}
          id="order-panel"
          className="scroll-mt-6"
        >
          <section className="rounded-2xl border border-white/10 bg-[#14171c] p-5 lg:sticky lg:top-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Current order</p>
                <h2 className="mt-1 text-lg font-bold text-white">Order details</h2>
              </div>
              <ShoppingBag className="h-5 w-5 text-amber-300" />
            </div>

            <form onSubmit={saveOrder} className="mt-5 space-y-5">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-400">
                  Location
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(['TABLE', 'ROOM'] as const).map((type) => (
                    <button
                      type="button"
                      key={type}
                      aria-pressed={locationType === type}
                      onClick={() => setLocationType(type)}
                      className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
                        locationType === type
                          ? 'border-amber-400 bg-amber-400/10 text-amber-200'
                          : 'border-white/10 text-stone-300 hover:border-white/20'
                      }`}
                    >
                      {type === 'TABLE' ? 'Table' : 'Room'}
                    </button>
                  ))}
                </div>
                <label className="mt-3 block">
                  <span className="mb-1.5 block text-sm text-stone-300">
                    {locationType === 'TABLE' ? 'Table number' : 'Room number'}
                  </span>
                  <input
                    required
                    type="text"
                    value={locationNumber}
                    onChange={(event) => setLocationNumber(event.target.value)}
                    maxLength={20}
                    pattern="[A-Za-z0-9 -]+"
                    title="Use letters, numbers, spaces, or dashes."
                    placeholder={locationType === 'TABLE' ? 'e.g. 12A' : 'e.g. 204'}
                    className="w-full rounded-lg border border-white/10 bg-[#0d0f12] px-3 py-2.5 text-sm text-white outline-none placeholder:text-stone-600 focus:border-amber-400/60"
                  />
                </label>
              </div>

              <div className="max-h-[34vh] space-y-3 overflow-y-auto pr-1">
                {selectedDishes.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-stone-500">
                    Choose dishes from the menu to start an order.
                  </p>
                ) : (
                  selectedDishes.map((dish) => {
                    const lineTotal = dish.priceEtb > 0
                      ? formatCurrency(dish.priceEtb * dish.quantity, 'ETB')
                      : dish.priceUsd !== null
                        ? formatCurrency(dish.priceUsd * dish.quantity, 'USD')
                        : 'Price unavailable';
                    return (
                      <div key={dish.id} className="rounded-xl border border-white/8 bg-black/10 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-white">{dish.name}</p>
                            <p className="mt-0.5 text-xs text-stone-500">{dish.categoryName}</p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove ${dish.name} from order`}
                            onClick={() => removeDish(dish.id)}
                            className="rounded p-1 text-stone-500 transition hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label={`Decrease ${dish.name} quantity`}
                              onClick={() => changeQuantity(dish.id, -1)}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-stone-300 hover:border-amber-400/40"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-4 text-center text-sm text-white">{dish.quantity}</span>
                            <button
                              type="button"
                              aria-label={`Increase ${dish.name} quantity`}
                              disabled={dish.quantity >= 99}
                              onClick={() => changeQuantity(dish.id, 1)}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-stone-300 hover:border-amber-400/40 disabled:opacity-40"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <span className="text-xs font-medium text-amber-100">{lineTotal}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <label className="block">
                <span className="mb-1.5 block text-sm text-stone-300">Note (optional)</span>
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={500}
                  rows={2}
                  placeholder="For example: no onions"
                  className="w-full resize-y rounded-lg border border-white/10 bg-[#0d0f12] px-3 py-2.5 text-sm text-white outline-none placeholder:text-stone-600 focus:border-amber-400/60"
                />
              </label>

              <div className="flex items-center justify-between border-t border-white/10 pt-4">
                <div>
                  <p className="text-xs text-stone-500">{itemCount} item{itemCount === 1 ? '' : 's'}</p>
                  <p className="mt-0.5 text-sm font-semibold text-white">Total</p>
                </div>
                <p className="text-right text-sm font-bold text-amber-200">{orderTotal}</p>
              </div>

              {message && (
                <p
                  role={message.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-lg px-3 py-2 text-sm ${
                    message.type === 'success'
                      ? 'bg-emerald-400/10 text-emerald-200'
                      : 'bg-rose-400/10 text-rose-200'
                  }`}
                >
                  {message.type === 'success' && <Check className="mr-1 inline h-4 w-4" />}
                  {message.text}
                </p>
              )}

              <button
                type="submit"
                disabled={isSaving || selectedDishes.length === 0 || !locationNumber.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-stone-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                {isSaving ? 'Saving order...' : 'Save order'}
              </button>
            </form>
          </section>
        </div>
      </div>

      <section className="mt-12" aria-labelledby="recent-orders-heading">
        <div className="flex items-end justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Service history</p>
            <h2 id="recent-orders-heading" className="mt-1 text-xl font-bold text-white">Recent orders</h2>
          </div>
          <span className="text-xs text-stone-500">Latest 15</span>
        </div>

        {recentOrders.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-stone-500">
            No orders yet.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {recentOrders.map((order) => (
              <article key={order.id} className="rounded-2xl border border-white/10 bg-[#14171c] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-white">Order #{order.number}</h3>
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${ORDER_STATUS_STYLES[order.status]}`}>
                        {ORDER_STATUS_LABELS[order.status]}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-amber-200">{getOrderLocation(order)}</p>
                  </div>
                  <div className="text-right text-xs text-stone-500">
                    <p>{formatDate(order.createdAt)}</p>
                    <p className="mt-1">Waiter: {order.waiterName}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm text-stone-300">
                  {order.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')}
                </p>
                {order.note && (
                  <p className="mt-2 text-sm text-stone-500">
                    <span className="font-medium text-stone-400">Note:</span> {order.note}
                  </p>
                )}
                <div className="mt-3 border-t border-white/8 pt-3 text-right text-sm font-semibold text-amber-200">
                  Total: {formatTotal(order.items.map((item) => ({
                    quantity: item.quantity,
                    priceEtb: item.unitPrice,
                    priceUsd: item.unitPriceUsd,
                  })))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#0d0f12]/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-stone-400">{itemCount} item{itemCount === 1 ? '' : 's'}</p>
            <p className="truncate text-sm font-bold text-amber-200">{orderTotal}</p>
          </div>
          <button
            type="button"
            disabled={selectedDishes.length === 0}
            onClick={() => orderPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold text-stone-950 disabled:cursor-not-allowed disabled:opacity-45"
          >
            View order
            <ArrowDown className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

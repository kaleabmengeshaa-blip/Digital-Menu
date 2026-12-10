import { redirect } from 'next/navigation';
import { ConciergeBell, LogOut } from 'lucide-react';
import { getWaiterPortalIdentity } from '@/lib/waiter-auth';
import { DEFAULT_HOTEL_SLUG, prisma } from '@/lib/prisma';
import { logoutWaiter } from './login/actions';
import WaiterOrderClient from './WaiterOrderClient';

export const dynamic = 'force-dynamic';

export default async function WaiterPage() {
  const identity = await getWaiterPortalIdentity();
  if (!identity) redirect('/waiter/login');

  const hotel = await prisma.hotel.findUnique({
    where: { slug: DEFAULT_HOTEL_SLUG },
    select: {
      categories: {
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          name: true,
          items: {
            orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
            select: {
              id: true,
              name: true,
              description: true,
              price: true,
              priceUsd: true,
              isAvailable: true,
            },
          },
        },
      },
      orders: {
        orderBy: [{ createdAt: 'desc' }, { number: 'desc' }],
        take: 15,
        select: {
          id: true,
          number: true,
          locationType: true,
          locationNumber: true,
          waiterName: true,
          note: true,
          status: true,
          createdAt: true,
          items: {
            select: {
              id: true,
              name: true,
              categoryName: true,
              quantity: true,
              unitPrice: true,
              unitPriceUsd: true,
            },
          },
        },
      },
    },
  });

  if (!hotel) {
    throw new Error('The configured restaurant could not be found.');
  }

  const categories = hotel.categories
    .filter((category) => category.items.length > 0)
    .map((category) => ({
      id: category.id,
      name: category.name,
      items: category.items.map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        priceEtb: Number(item.price),
        priceUsd: item.priceUsd === null ? null : Number(item.priceUsd),
        isAvailable: item.isAvailable,
      })),
    }));

  const recentOrders = hotel.orders.map((order) => ({
    id: order.id,
    number: order.number,
    locationType: order.locationType,
    locationNumber: order.locationNumber,
    waiterName: order.waiterName,
    note: order.note,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      name: item.name,
      categoryName: item.categoryName,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      unitPriceUsd: item.unitPriceUsd === null ? null : Number(item.unitPriceUsd),
    })),
  }));

  return (
    <main className="min-h-screen bg-[#0d0f12] px-4 py-6 text-stone-100">
      <div className="mx-auto max-w-7xl">
        <header className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300">
              <ConciergeBell className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
                {identity.role === 'admin' ? 'Admin Portal' : 'Staff Portal'}
              </p>
              <h1 className="text-lg font-bold text-white">Orders</h1>
            </div>
          </div>
          {identity.role === 'admin' && (
            <a
              href="/admin"
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm text-stone-300 transition hover:bg-white/5 hover:text-white"
            >
              Return to admin
            </a>
          )}
          <form action={logoutWaiter} hidden={identity.role === 'admin'}>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm text-stone-300 transition hover:bg-white/5 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </form>
        </header>

        <p className="mt-5 text-sm text-stone-400">Signed in as {identity.name}.</p>
        <WaiterOrderClient categories={categories} initialOrders={recentOrders} />
      </div>
    </main>
  );
}

import { redirect } from 'next/navigation';
import { getWaiterSession } from '@/lib/waiter-auth';
import { logoutWaiter } from './login/actions';

export const dynamic = 'force-dynamic';

export default async function WaiterPage() {
  const session = await getWaiterSession();
  if (!session) redirect('/waiter/login');

  return (
    <main className="min-h-screen bg-[#0d0f12] px-4 py-8 text-stone-100 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <h1 className="text-3xl font-bold text-white">Orders</h1>
            <p className="mt-2 text-sm text-stone-400">Signed in as {session.name}</p>
          </div>
          <form action={logoutWaiter}>
            <button
              type="submit"
              className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-stone-200 transition hover:bg-white/10"
            >
              Sign out
            </button>
          </form>
        </header>

        <section className="rounded-2xl border border-white/10 bg-stone-950 p-8 text-center shadow-xl sm:p-12">
          <h2 className="text-lg font-semibold text-white">Guest orders will appear here.</h2>
        </section>
      </div>
    </main>
  );
}

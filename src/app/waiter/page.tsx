import { redirect } from 'next/navigation';
import { ConciergeBell, LogOut } from 'lucide-react';
import { getWaiterSession } from '@/lib/waiter-auth';
import { logoutWaiter } from './login/actions';

export const dynamic = 'force-dynamic';

export default async function WaiterPage() {
  const session = await getWaiterSession();
  if (!session) redirect('/waiter/login');

  return (
    <main className="min-h-screen bg-[#0d0f12] px-4 py-6 text-stone-100">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300">
              <ConciergeBell className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-400">Staff Portal</p>
              <h1 className="text-lg font-bold text-white">Orders</h1>
            </div>
          </div>
          <form action={logoutWaiter}>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm text-stone-300 transition hover:bg-white/5 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </form>
        </header>

        <p className="mt-6 text-sm text-stone-400">Signed in as {session.name}.</p>
        <section className="mt-4 rounded-2xl border border-dashed border-white/15 p-10 text-center text-sm text-stone-500">
          Guest orders will appear here.
        </section>
      </div>
    </main>
  );
}

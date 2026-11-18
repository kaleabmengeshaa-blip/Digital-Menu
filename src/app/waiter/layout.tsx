import { notFound } from 'next/navigation';
import { isWaiterEnabled } from '@/lib/features';

export const dynamic = 'force-dynamic';

// Every page under /waiter is a 404 unless the client bought the waiter module.
export default function WaiterLayout({ children }: { children: React.ReactNode }) {
  if (!isWaiterEnabled()) notFound();
  return children;
}

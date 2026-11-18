import { notFound } from "next/navigation";
import { isWaiterEnabled } from "@/lib/features";

export const dynamic = "force-dynamic";

export default function WaiterLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (!isWaiterEnabled()) notFound();
  return children;
}

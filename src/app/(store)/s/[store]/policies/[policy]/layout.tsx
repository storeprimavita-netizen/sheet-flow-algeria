import { notFound } from "next/navigation";
import { getStorePolicy } from "@/lib/store/directory";

/** Resolve missing policies before Next's metadata/page streaming boundaries. */
export default async function StorePolicyLayout({ children, params }: {
  children: React.ReactNode; params: Promise<{ store: string; policy: string }>;
}) {
  const { store, policy } = await params;
  if (!(await getStorePolicy(store, policy))) notFound();
  return children;
}

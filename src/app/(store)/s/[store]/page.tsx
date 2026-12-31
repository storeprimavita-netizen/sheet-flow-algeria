import { StoreDirectory } from "@/components/store/directory";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getStoreDirectory } from "@/lib/store/directory";
import StoreLoading from "./[slug]/loading";
export default async function StoreHome({
  params,
}: {
  params: Promise<{ store: string }>;
}) {
  const { store } = await params;
  // Resolve existence before streaming so a missing store retains HTTP404.
  const directory = await getStoreDirectory(store, 1);
  if (!directory) notFound();
  return <Suspense fallback={<StoreLoading />}>
    <StoreDirectory slug={store} page={1} directory={directory} />
  </Suspense>;
}

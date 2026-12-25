import { notFound } from "next/navigation";
import { StoreDirectory } from "@/components/store/directory";
export default async function StoreCollection({
  params,
  searchParams,
}: {
  params: Promise<{ store: string }>;
  searchParams: Promise<{ page?: string | string[]; q?: string | string[] }>;
}) {
  const [{ store }, { page = "1", q = "" }] = await Promise.all([
    params,
    searchParams,
  ]);
  if (
    typeof q !== "string" ||
    q.length > 80 ||
    typeof page !== "string" ||
    !/^\d{1,5}$/.test(page) ||
    Number(page) < 1 ||
    Number(page) > 10000
  )
    notFound();
  return <StoreDirectory slug={store} page={Number(page)} q={q.trim()} />;
}

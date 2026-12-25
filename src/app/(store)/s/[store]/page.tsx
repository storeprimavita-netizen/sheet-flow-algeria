import { StoreDirectory } from "@/components/store/directory";
export default async function StoreHome({
  params,
}: {
  params: Promise<{ store: string }>;
}) {
  const { store } = await params;
  return <StoreDirectory slug={store} page={1} />;
}

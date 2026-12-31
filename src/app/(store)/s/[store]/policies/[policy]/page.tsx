import { notFound } from "next/navigation";
import { getStorePolicy } from "@/lib/store/directory";
import { StoreShell } from "@/components/store/chrome";
import { BlockView } from "@/components/store/product-view";
import { getPublicClarity } from "@/lib/store/clarity";
import { st } from "@/components/store/t";
import { PublicClarity } from "@/components/store/public-clarity";
import { Suspense } from "react";
import StoreLoading from "../../[slug]/loading";

type Props = { params: Promise<{ store: string; policy: string }> };
export async function generateMetadata({ params }: Props) {
  const { store, policy } = await params;
  const dto = await getStorePolicy(store, policy);
  return dto
    ? { title: dto.seo.title || dto.title, description: dto.seo.description }
    : { robots: { index: false, follow: false } };
}
export default async function StorePolicy({ params }: Props) {
  const { store, policy } = await params;
  const dto = await getStorePolicy(store, policy);
  if (!dto) notFound();
  let clarity = false;
  try { clarity = !!(await getPublicClarity(store)); } catch { /* Policy content remains available without analytics. */ }
  return (
    <Suspense fallback={<StoreLoading />}>
      <StoreShell store={dto.store} home={"/s/" + store}>
        <article className="store-blocks">
          <h1 className="store-title">{dto.title}</h1>
          {dto.blocks.map((b, i) => (
            <BlockView block={b} key={i} />
          ))}
          {clarity && <p>{st("clarityPolicy")}</p>}
        </article>
        <PublicClarity store={store} />
      </StoreShell>
    </Suspense>
  );
}

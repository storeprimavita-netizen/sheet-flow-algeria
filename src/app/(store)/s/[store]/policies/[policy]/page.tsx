import { notFound } from "next/navigation";
import { getStorePolicy } from "@/lib/store/directory";
import { StoreShell } from "@/components/store/chrome";
import { BlockView } from "@/components/store/product-view";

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
  return (
    <StoreShell store={dto.store} home={"/s/" + store}>
      <article className="store-blocks">
        <h1 className="store-title">{dto.title}</h1>
        {dto.blocks.map((b, i) => (
          <BlockView block={b} key={i} />
        ))}
      </article>
    </StoreShell>
  );
}

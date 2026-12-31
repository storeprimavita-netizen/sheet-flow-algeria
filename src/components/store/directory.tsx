import Link from "next/link";
import { notFound } from "next/navigation";
import { getStoreDirectory } from "@/lib/store/directory";
import { formatCurrency } from "@/lib/format";
import { StoreShell } from "./chrome";
import { StorePhoto } from "./photo";
import { st } from "./t";
import { PublicClarity } from "./public-clarity";

export async function StoreDirectory({
  slug,
  page,
  q = "",
  directory: initial,
}: {
  slug: string;
  page: number;
  q?: string;
  directory?: NonNullable<Awaited<ReturnType<typeof getStoreDirectory>>>;
}) {
  const directory = initial ?? await getStoreDirectory(slug, page, q);
  if (!directory) notFound();
  const { store, cards, policies, hasMore } = directory;
  const home = "/s/" + slug,
    collection = home + "/collections/all";
  return (
    <StoreShell store={store} home={home}>
      <section className="store-related">
        <h1 className="store-title">{st("collectionTitle")}</h1>
        <form
          data-clarity-mask="true"
          role="search"
          action={collection}
          method="get"
          className="store-fields"
        >
          <label className="store-field">
            <span className="store-label">{st("collectionSearch")}</span>
            <input
              className="store-input"
              type="search"
              name="q"
              maxLength={80}
              defaultValue={q}
            />
          </label>
          <button type="submit" className="store-btn">
            {st("collectionSearch")}
          </button>
          {q && <Link href={collection}>{st("collectionClear")}</Link>}
        </form>
        {cards.length ? (
          <ul className="store-grid">
            {cards.map((card) => (
              <li key={card.slug}>
                <Link className="store-card" href={home + "/" + card.slug}>
                  {card.image ? (
                    <StorePhoto
                      className="store-photo"
                      src={card.image}
                      alt=""
                      width={400}
                      height={500}
                      loading="lazy"
                    />
                  ) : (
                    <div className="store-photo-empty" aria-hidden="true" />
                  )}
                  <span>{card.title}</span>
                  <span className="store-price">
                    {formatCurrency(card.price, st("currency"))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>{st(q ? "collectionNoMatches" : "collectionEmpty")}</p>
        )}
        {(page > 1 || hasMore) && (
          <nav className="store-crumbs">
            {page > 1 && (
              <Link
                href={
                  collection +
                  "?" +
                  new URLSearchParams({ page: String(page - 1), q })
                }
              >
                {st("collectionPrevious")}
              </Link>
            )}{" "}
            {hasMore && (
              <Link
                href={
                  collection +
                  "?" +
                  new URLSearchParams({ page: String(page + 1), q })
                }
              >
                {st("collectionNext")}
              </Link>
            )}
          </nav>
        )}
      </section>
      {policies.length > 0 && (
        <section className="store-blocks">
          <h2>{st("storeInformation")}</h2>
          <ul>
            {policies.map((p) => (
              <li key={p.slug}>
                <Link href={home + "/policies/" + p.slug}>{p.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <PublicClarity store={slug} />
    </StoreShell>
  );
}

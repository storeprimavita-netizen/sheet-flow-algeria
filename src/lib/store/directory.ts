import "server-only";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { blocksSchema, seoSchema } from "./blocks";
import { loadEffectivePrice } from "./product-pricing";
import { instagramLink, publicSettingsSchema, waLink } from "./settings";
import { isHttps, slugSchema, storeSlugSchema, stripEmoji } from "./url";

export function validDirectorySearch(value: string) {
  return value.length <= 80 && /^[\p{L}\p{M}\p{N} .-]*$/u.test(value);
}
type Db = SupabaseClient<Database>;
const PAGE_SIZE = 12;
async function liveStore(db: Db, slug: string) {
  if (!storeSlugSchema.safeParse(slug).success) return null;
  const result = await db
    .from("stores")
    .select("id,workspace_id,name,slug,theme,settings")
    .eq("slug", slug)
    .eq("status", "live")
    .maybeSingle();
  if (result.error) throw new Error("Store lookup failed");
  if (!result.data) return null;
  const { id, workspace_id, name, theme, settings: raw } = result.data;
  const parsed = publicSettingsSchema.safeParse(raw);
  const s = parsed.success ? parsed.data : {};
  return {
    id,
    workspace_id,
    public: {
      slug,
      name,
      theme,
      settings: {
        phone: s.phone,
        whatsappUrl: s.whatsapp ? waLink(s.whatsapp) : undefined,
        instagramUrl: s.instagram ? instagramLink(s.instagram) : undefined,
        announcement: s.announcement,
        slogan: s.slogan,
      },
    },
  };
}
export async function loadStoreDirectory(
  db: Db,
  slug: string,
  index: number,
  query = "",
) {
  if (!Number.isInteger(index) || index < 1 || index > 10000) return null;
  const store = await liveStore(db, slug);
  if (!store) return null;
  const start = (index - 1) * PAGE_SIZE;
  let products = db
    .from("store_pages")
    .select(
      "slug,title,product:products!inner(id,name,sale_price,compare_at_price,pricing_mode,images,stock)",
    )
    .eq("store_id", store.id)
    .eq("workspace_id", store.workspace_id)
    .eq("status", "published")
    .eq("kind", "product")
    .eq("product.workspace_id", store.workspace_id)
    .eq("product.is_active", true)
    .not("product.sale_price", "is", null)
    .order("slug")
    .range(start, start + PAGE_SIZE);
  if (query) {
    if (!validDirectorySearch(query)) return null;
    products = products.ilike("title", "%" + query + "%");
  }
  const [pages, policies] = await Promise.all([
    products,
    db
      .from("store_pages")
      .select("slug,title")
      .eq("store_id", store.id)
      .eq("workspace_id", store.workspace_id)
      .eq("status", "published")
      .eq("kind", "content")
      .order("slug"),
  ]);
  if (pages.error || policies.error)
    throw new Error("Store directory unavailable");
  if (index > 1 && !pages.data.length) return null;
  const cards = await Promise.all(
    pages.data.slice(0, PAGE_SIZE).map(async (page) => {
      const p = page.product;
      const { unit } = await loadEffectivePrice(db, p);
      if (unit === null) return null;
      return {
        slug: page.slug,
        title: stripEmoji(p.name) || page.title,
        price: unit,
        image: p.images.find(isHttps) ?? null,
      };
    }),
  );
  return {
    store: store.public,
    cards: cards.filter((card) => card !== null),
    policies: policies.data,
    hasMore: pages.data.length > PAGE_SIZE,
  };
}
export async function loadStorePolicy(db: Db, slug: string, policy: string) {
  if (!slugSchema.safeParse(policy).success) return null;
  const store = await liveStore(db, slug);
  if (!store) return null;
  const result = await db
    .from("store_pages")
    .select("title,blocks,seo")
    .eq("workspace_id", store.workspace_id)
    .eq("store_id", store.id)
    .eq("kind", "content")
    .eq("status", "published")
    .eq("slug", policy)
    .maybeSingle();
  if (result.error) throw new Error("Store policy unavailable");
  if (!result.data) return null;
  const blocks = blocksSchema.safeParse(result.data.blocks),
    seo = seoSchema.safeParse(result.data.seo);
  if (!blocks.success || !blocks.data.length) return null;
  return {
    store: store.public,
    title: result.data.title,
    blocks: blocks.data,
    seo: seo.success ? seo.data : {},
  };
}
export async function getStoreDirectory(
  slug: string,
  index: number,
  query = "",
) {
  if (!storeSlugSchema.safeParse(slug).success) return null;
  if (query)
    return validDirectorySearch(query)
      ? loadStoreDirectory(await createAdminClient(), slug, index, query)
      : null;
  return unstable_cache(
    async () => loadStoreDirectory(await createAdminClient(), slug, index),
    ["store-directory", slug, String(index)],
    { tags: ["store-public"], revalidate: 120 },
  )();
}
export async function getStorePolicy(slug: string, policy: string) {
  if (
    !storeSlugSchema.safeParse(slug).success ||
    !slugSchema.safeParse(policy).success
  )
    return null;
  return unstable_cache(
    async () => loadStorePolicy(await createAdminClient(), slug, policy),
    ["store-policy", slug, policy],
    { tags: ["store-public"], revalidate: 120 },
  )();
}

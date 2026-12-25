import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { CrumbRecord } from "@/components/breadcrumbs";
import { ButtonLink } from "@/components/button-link";
import { PageHeader } from "@/components/page-header";
import { blocksSchema, seoSchema } from "@/lib/store/blocks";
import { isProductPublishable } from "@/lib/store/product-pricing";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

import { PageEditor } from "../../_components/page-editor";
import { getStore, requireStoreAdmin } from "../../_lib/data";

export default async function StorePageEditor({ params }: { params: Promise<{ id: string }> }) {
  const { workspaceId } = await requireStoreAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const t = await getTranslations("store.admin");
  const supabase = await createClient();
  const [store, { data: page, error: pageError }] = await Promise.all([
    getStore(),
    supabase.from("store_pages").select("id, title, slug, status, product_id, store_id, kind, blocks, seo").eq("id", id).maybeSingle(),
  ]);
  if (pageError) throw new Error(pageError.message);
  if (!page || !store || page.store_id !== store.id) notFound();

  const [{ data: products, error: productsError }, { data: used, error: usedError }, productOk] = await Promise.all([
    supabase.from("products").select("id, name").order("name"),
    supabase.from("store_pages").select("product_id").eq("store_id", store.id).neq("id", id),
    page.product_id ? isProductPublishable(supabase, workspaceId, page.product_id) : false,
  ]);
  if (productsError || usedError) throw new Error((productsError ?? usedError)!.message);
  const taken = new Set((used ?? []).map((u) => u.product_id));
  const linked = (products ?? []).find((p) => p.id === page.product_id);
  const blocks = blocksSchema.safeParse(page.blocks);
  const seo = seoSchema.safeParse(page.seo);

  return (
    <div className="space-y-6">
      <div>
        <CrumbRecord label={page.title} />
        <PageHeader title={t("editor.title")} subtitle={t("editor.purpose")}>
          {linked ? (
            <ButtonLink href={`/app/catalog/products/${linked.id}/selling`} variant="outline">
              {t("editor.formsOffers")}
            </ButtonLink>
          ) : null}
        </PageHeader>
      </div>
      <PageEditor
        key={`${page.id}-${page.slug}-${page.status}`}
        page={{
          id: page.id,
          title: page.title,
          slug: page.slug,
          status: page.status,
          productId: page.product_id,
          content: page.kind==="content",
          productOk,
          blocks: blocks.success ? blocks.data : [],
          seo: seo.success ? seo.data : {},
        }}
        store={{ slug: store.slug, status: store.status }}
        products={(products ?? []).filter((p) => !taken.has(p.id)).map((p) => ({ id: p.id, name: p.name }))}
      />
    </div>
  );
}

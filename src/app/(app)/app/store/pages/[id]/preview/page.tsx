import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { OrderForm } from "@/components/store/order-form";
import { orderFormStrings } from "@/components/store/order-form-strings";
import { WILAYAS } from "@/lib/store/wilayas";
import { PreviewFrame } from "./preview-frame";
import { blocksSchema } from "@/lib/store/blocks";
import { BlockView, ProductView } from "@/components/store/product-view";
import { ButtonLink } from "@/components/button-link";
import { CrumbRecord } from "@/components/breadcrumbs";
import { assembleProductPage } from "@/lib/store/data";
import { createClient } from "@/lib/supabase/server";
import "@/components/store/store.css";

import { requireStoreAdmin } from "../../../_lib/data";

// Draft preview: admin layout, session client, RLS decides. Never cached, never reachable from /s.
export const dynamic = "force-dynamic";

export default async function StorePagePreview({ params }: { params: Promise<{ id: string }> }) {
  await requireStoreAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const t = await getTranslations("store.admin");
  const supabase = await createClient();

  const { data: page, error: pageError } = await supabase.from("store_pages").select("id, store_id, product_id, kind, slug, title, blocks, seo").eq("id", id).maybeSingle();
  if (pageError) throw new Error(`store preview page: ${pageError.message}`);
  if (page?.kind==="content") {
    const blocks=blocksSchema.safeParse(page.blocks);
    return <PreviewFrame><article className="store-root store-blocks" lang="ar" dir="rtl"><h1>{page.title}</h1>{blocks.success&&blocks.data.map((b,i)=><BlockView key={i} block={b}/>)}</article></PreviewFrame>;
  }
  if (!page || !page.product_id) notFound();
  const [{ data: store, error: storeError }, { data: product, error: productError }] = await Promise.all([
    supabase.from("stores").select("id, workspace_id, slug, name, theme, settings").eq("id", page.store_id).maybeSingle(),
    supabase.from("products").select("id, name, sale_price, compare_at_price, pricing_mode, images, stock").eq("id", page.product_id).maybeSingle(),
  ]);
  if (storeError || productError) throw new Error(`store preview: ${(storeError ?? productError)?.message}`);
  if (!store || !product) notFound();
  const dto = await assembleProductPage(supabase, store, page, product);
  const form = (
    <OrderForm
      action={`/s/${dto.store.slug}/${dto.page.slug}/order`}
      strings={orderFormStrings()}
      variants={dto.variants}
      basePrice={dto.product.price}
      offers={dto.offers}
      bump={dto.bump}
      fields={dto.form.fields}
      deliveryMethods={dto.form.deliveryMethods}
      wilayas={WILAYAS}
      pricingMode={dto.product.pricingMode}
      stickyCta
    />
  );

  return (
    <div className="space-y-4">
      <div>
        <CrumbRecord label={page.title} href={`/app/store/pages/${id}`} tail={t("editor.preview")} />
        <p className="text-sm text-muted-foreground">{t("editor.previewHint")}</p>
      </div>
      <ButtonLink href={`/app/store/pages/${id}`} variant="outline" size="sm">
        {t("editor.title")}
      </ButtonLink>
      <PreviewFrame>
        <div className="store-root overflow-hidden rounded-xl border border-border" dir="rtl" lang="ar">
          <ProductView dto={dto} orderSlot={form} />
        </div>
      </PreviewFrame>
    </div>
  );
}

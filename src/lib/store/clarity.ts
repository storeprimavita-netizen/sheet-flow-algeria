import "server-only";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { storeSlugSchema } from "./url";

/** Published store lookup is the only service-role boundary; return no internal identifiers. */
export async function loadPublicClarity(db: SupabaseClient<Database>, slug: string) {
  if (!storeSlugSchema.safeParse(slug).success) return null;
  const store = await db.from("stores").select("id,workspace_id")
    .eq("slug", slug).eq("status", "live").maybeSingle();
  if (store.error) throw new Error("Store analytics unavailable");
  if (!store.data) return null;
  const config = await db.from("store_analytics_configs").select("clarity_project_id")
    .eq("store_id", store.data.id).eq("workspace_id", store.data.workspace_id).maybeSingle();
  if (config.error) throw new Error("Store analytics unavailable");
  return config.data?.clarity_project_id ?? null;
}

export async function getPublicClarity(slug: string) {
  return unstable_cache(async () => loadPublicClarity(await createAdminClient(), slug),
    ["store-clarity", slug], { tags: ["store-public"], revalidate: 120 })();
}

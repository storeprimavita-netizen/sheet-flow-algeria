"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdminProfile } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { invalidateStorePublic } from "@/lib/store/invalidate";

export async function updateClarity(storeId: string, expected: string | null, _previous: string, form: FormData) {
  const { workspaceId } = await requireAdminProfile();
  const input = z.object({ storeId: z.uuid(), expected: z.iso.datetime({ offset: true }).nullable(),
    project: z.union([z.literal(""), z.string().regex(/^[a-z0-9]{5,32}$/)]) })
    .safeParse({ storeId, expected, project: form.get("project") });
  if (!input.success) return "invalid";
  const db = await createClient();
  const store = await db.from("stores").select("id").eq("workspace_id", workspaceId).eq("id", storeId).maybeSingle();
  if (store.error || !store.data) return "unavailable";
  const row = { store_id: storeId, workspace_id: workspaceId, clarity_project_id: input.data.project || null };
  const result = expected === null
    ? await db.from("store_analytics_configs").insert(row).select("store_id")
    : await db.from("store_analytics_configs").update({ clarity_project_id: row.clarity_project_id })
      .eq("store_id", storeId).eq("workspace_id", workspaceId).eq("updated_at", expected).select("store_id");
  if (result.error?.code === "23505" || (!result.error && !result.data?.length)) return "conflict";
  if (result.error) return "unavailable";
  invalidateStorePublic();
  revalidatePath("/app/store/tracking");
  return "saved";
}

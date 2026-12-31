"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getProfile } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";

const request = z.object({ id: z.uuid(), updatedAt: z.iso.datetime({ offset: true }) }).strict();

export async function queueEventRetry(input: unknown): Promise<{ ok: boolean }> {
  const profile = await getProfile();
  if (profile?.role !== "admin") return { ok: false };
  const parsed = request.safeParse(input);
  if (!parsed.success) return { ok: false };
  const db = await createClient();
  const result = await db.rpc("retry_meta_event", {
    p_event: parsed.data.id,
    p_expected: parsed.data.updatedAt,
  });
  if (result.error || !result.data) return { ok: false };
  revalidatePath("/app/store/tracking/events");
  return { ok: true };
}

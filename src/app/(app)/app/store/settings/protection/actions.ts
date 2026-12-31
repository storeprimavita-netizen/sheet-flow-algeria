"use server";
import { isIP } from "node:net";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";

const seconds = z.number().int().min(60).max(2147483647).nullable();
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings"), store: z.uuid(), enabled: z.boolean(), limit: z.number().int().min(1).max(1000),
    window: z.number().int().min(1).max(10080), seconds, expected: z.iso.datetime({ offset: true }).nullable() }).strict(),
  z.object({ action: z.literal("block"), store: z.uuid(), ip: z.string().trim().max(64).refine(value => isIP(value) !== 0),
    seconds, reason: z.string().trim().min(1).max(300).refine(value => !/[\u0000-\u001f\u007f]/.test(value)) }).strict(),
  z.object({ action: z.literal("unblock"), store: z.uuid(), id: z.uuid() }).strict(),
]);
export async function protectionAction(raw: unknown): Promise<"saved" | "invalid" | "unavailable" | "conflict"> {
  const { workspaceId } = await requireAdminProfile();
  const parsed = input.safeParse(raw);
  if (!parsed.success) return "invalid";
  const data = parsed.data;
  const db = await createClient();
  const store = await db.from("stores").select("id").eq("workspace_id", workspaceId).eq("id", data.store).maybeSingle();
  if (store.error || !store.data) return "invalid";
  if (data.action === "unblock") {
    const block = await db.from("store_ip_blocks").select("id").eq("workspace_id", workspaceId).eq("store_id", data.store).eq("id", data.id).maybeSingle();
    if (block.error || !block.data) return "invalid";
    const result = await db.rpc("unblock_store_ip", { p_store: data.store, p_block: data.id });
    if (result.error) return "unavailable";
    if (!result.data) return "conflict";
  } else if (data.action === "settings") {
    // The generated RPC argument types omit SQL nullability. Keep explicit NULL
    // for indefinite duration and first-save CAS; omission has different semantics.
    const result = await db.rpc("save_store_protection", { p_store: data.store, p_enabled: data.enabled,
      p_distinct_phone_limit: data.limit, p_window_minutes: data.window, p_block_seconds: data.seconds as number, p_expected: data.expected as string });
    if (result.error) return "unavailable";
    if (!result.data) return "conflict";
  } else {
    const result = await db.rpc("block_store_ip", { p_store: data.store, p_ip: data.ip, p_reason: data.reason,
      p_expires_at: (data.seconds === null ? null : new Date(Date.now() + data.seconds * 1000).toISOString()) as string });
    if (result.error || !result.data) return "unavailable";
  }
  revalidatePath("/app/store/settings/protection");
  revalidatePath("/app/store/checkouts");
  return "saved";
}

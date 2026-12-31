"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getProfile } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { callbackInstant } from "./_lib/callback";

export type CallbackResult = "" | "saved" | "invalid" | "unavailable";
const input = z.discriminatedUnion("operation", [
  z.object({ orderId: z.uuid(), operation: z.literal("clear") }).strict(),
  z.object({ orderId: z.uuid(), operation: z.literal("schedule"), date: z.string().max(10), time: z.string().max(5) }).strict(),
]);

export async function setCallback(raw: unknown): Promise<CallbackResult> {
  const profile = await getProfile();
  if (!profile || !["admin", "confirmation_agent"].includes(profile.role)) return "unavailable";
  const parsed = input.safeParse(raw);
  if (!parsed.success) return "invalid";
  const value = parsed.data.operation === "clear" ? null : callbackInstant(parsed.data.date, parsed.data.time);
  if (parsed.data.operation === "schedule" && (!value || Date.parse(value) <= Date.now())) return "invalid";
  const db = await createClient();
  // The row-locked RPC repeats membership, queue visibility and shipment checks.
  try {
    const result = await db.rpc("set_order_callback", { p_order_id: parsed.data.orderId, p_callback_at: value! });
    if (result.error) return "unavailable";
  } catch { return "unavailable"; }
  revalidatePath("/app/sell/confirmation");
  revalidatePath(`/app/sell/orders/${parsed.data.orderId}`);
  return "saved";
}

export async function saveCallbackForm(orderId: string, _previous: CallbackResult, form: FormData): Promise<CallbackResult> {
  const operation = form.get("operation");
  return setCallback(operation === "clear" ? { orderId, operation } : {
    orderId, operation, date: form.get("date"), time: form.get("time"),
  });
}

export type Attempt = { id: number; createdAt: string; status: string; actor: "system" | "unknown" | "member"; name: string | null };
export type AttemptResult = { ok: true; rows: Attempt[]; more: boolean } | { ok: false };

export async function getAttempts(orderId: unknown): Promise<AttemptResult> {
  const profile = await getProfile();
  if (!profile || !["admin", "confirmation_agent"].includes(profile.role) || !z.uuid().safeParse(orderId).success) return { ok: false };
  const id = orderId as string;
  const db = await createClient();
  const visible = await db.from("orders").select("id").eq("id", id).eq("workspace_id", profile.workspaceId).maybeSingle();
  if (visible.error || !visible.data) return { ok: false };
  const history = await db.from("order_status_history").select("id,created_at,to_status,actor")
    .eq("order_id", id).eq("stage", "confirmation").not("from_status", "is", null)
    .in("to_status", ["no_answer", "closed_phone"])
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(51);
  if (history.error) return { ok: false };
  const slice = history.data.slice(0, 50).reverse();
  const actors = [...new Set(slice.flatMap(row => row.actor ? [row.actor] : []))];
  const names = actors.length ? await db.from("profiles").select("user_id,display_name")
    .eq("workspace_id", profile.workspaceId).in("user_id", actors) : { data: [], error: null };
  if (names.error) return { ok: false };
  const byId = new Map(names.data!.map(row => [row.user_id, row.display_name]));
  return { ok: true, more: history.data.length > 50, rows: slice.map(row => ({
    id: row.id, createdAt: row.created_at, status: row.to_status,
    actor: !row.actor ? "system" : byId.get(row.actor) ? "member" : "unknown",
    name: row.actor ? byId.get(row.actor) ?? null : null,
  })) };
}

import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireStoreAdmin } from "../../_lib/data";
import { publicSettingsSchema } from "@/lib/store/settings";

const filters = z.object({ store: z.uuid().optional(), page: z.string().regex(/^[1-9][0-9]{0,3}$/).default("1") });
export async function getProtectionData(input: Record<string, string | string[] | undefined>) {
  const { workspaceId } = await requireStoreAdmin();
  const parsed = filters.safeParse(input);
  if (!parsed.success) notFound();
  const db = await createClient();
  const stores = await db.from("stores").select("id,name,settings").eq("workspace_id", workspaceId).order("created_at").order("id");
  if (stores.error) throw Error("Protection stores unavailable");
  const store = parsed.data.store ? stores.data.find(item => item.id === parsed.data.store) : stores.data[0];
  if (parsed.data.store && !store) notFound();
  const page = Number(parsed.data.page);
  if (!store) return { store: null, stores: stores.data, settings: null, rows: [], page, hasMore: false, contactReady: false };
  const contact = z.object({ whatsapp: publicSettingsSchema.shape.whatsapp }).safeParse(store.settings);
  const contactReady = contact.success && Boolean(contact.data.whatsapp);
  const [settings, history] = await Promise.all([
    db.from("store_protection_settings").select("enabled,distinct_phone_limit,window_minutes,block_seconds,updated_at")
      .eq("workspace_id", workspaceId).eq("store_id", store.id).maybeSingle(),
    db.from("store_ip_blocks").select("id,ip,blocked_at,expires_at,released_at,reason,source,blocked_by,stopped_attempts,updated_at")
      .eq("workspace_id", workspaceId).eq("store_id", store.id)
      .order("updated_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * 50, page * 50),
  ]);
  if (settings.error || history.error) throw Error("Protection settings unavailable");
  const rows = history.data.slice(0, 50);
  const actors = [...new Set(rows.flatMap(row => row.blocked_by ? [row.blocked_by] : []))];
  const profiles = actors.length ? await db.from("profiles").select("user_id,display_name").eq("workspace_id", workspaceId).in("user_id", actors) : { data: [], error: null };
  if (profiles.error) throw Error("Protection history unavailable");
  const names = new Map(profiles.data.map(profile => [profile.user_id, profile.display_name]));
  const now = Date.now();
  return { store, stores: stores.data, settings: settings.data, page, hasMore: history.data.length > 50, contactReady,
    rows: rows.map(row => ({ ...row, actorName: row.blocked_by ? names.get(row.blocked_by) ?? null : null,
      state: row.expires_at && Date.parse(row.expires_at) <= now && (!row.released_at || row.released_at === row.expires_at)
        ? "expired" as const : row.released_at ? "released" as const : "active" as const })) };
}

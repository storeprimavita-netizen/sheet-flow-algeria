import "server-only";
import { z } from "zod";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TRACKING_STATUS } from "@/lib/statuses";
import { requireStoreAdmin } from "../../_lib/data";

const filters = z.object({
  page: z.string().regex(/^[1-9][0-9]{0,3}$/).default("1"),
  store: z.uuid().optional(),
  status: z.string().refine(value => Object.hasOwn(TRACKING_STATUS, value)).optional(),
});

export async function getEventDiagnostics(input: Record<string, string | string[] | undefined>) {
  const { workspaceId } = await requireStoreAdmin();
  const parsed = filters.safeParse(input);
  if (!parsed.success) notFound();
  const selected = parsed.data;
  const page = Number(selected.page);
  const db = await createClient();
  const stores = await db.from("stores").select("id,name")
    .eq("workspace_id", workspaceId).order("name").order("id");
  if (stores.error) throw new Error("Tracking stores unavailable");
  if (selected.store && !stores.data.some(store => store.id === selected.store)) notFound();
  let query = db.from("tracking_events")
    .select("id,store_id,order_id,event_id,event_name,event_time,status,attempts,next_attempt_at,updated_at,sent_at,match_signals")
    .eq("workspace_id", workspaceId)
    .order("event_time", { ascending: false }).order("id", { ascending: false });
  if (selected.store) query = query.eq("store_id", selected.store);
  if (selected.status) query = query.eq("status", selected.status);
  const result = await query.range((page - 1) * 50, page * 50);
  if (result.error) throw new Error("Tracking events unavailable");
  const rows = result.data.slice(0, 50);
  const history = rows.length ? await db.from("tracking_event_deliveries")
    .select("event_id,attempt,outcome,started_at,finished_at")
    .eq("workspace_id", workspaceId).in("event_id", rows.map(row => row.id))
    .order("attempt").limit(500) : { data: [], error: null };
  if (history.error) throw new Error("Tracking history unavailable");
  return { rows, history: history.data, hasMore: result.data.length > 50, stores: stores.data,
    selected, page };
}

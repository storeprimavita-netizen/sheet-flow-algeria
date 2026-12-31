import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireStoreAdmin } from "../_lib/data";

const filters = z.object({
  store: z.uuid().optional(),
  status: z.enum(["open", "converted", "contacted"]).optional(),
  page: z.string().regex(/^[1-9][0-9]{0,3}$/).default("1"),
});
const buyer = z.object({ name: z.string(), phone: z.string(), wilaya: z.number(),
  commune: z.string().optional(), address: z.string().optional(), delivery: z.string().optional() });
const quote = z.object({ merchandise: z.number(), deliveryFee: z.number(), total: z.number(),
  lines: z.array(z.object({ label: z.string(), quantity: z.number() })) });

export async function getCheckoutSessions(input: Record<string, string | string[] | undefined>) {
  const { workspaceId } = await requireStoreAdmin();
  const parsed = filters.safeParse(input);
  if (!parsed.success) notFound();
  const db = await createClient();
  const stores = await db.from("stores").select("id,name").eq("workspace_id", workspaceId).order("created_at").order("id");
  if (stores.error) throw Error("Checkout stores unavailable");
  const store = parsed.data.store ? stores.data.find(item => item.id === parsed.data.store) : stores.data[0];
  if (parsed.data.store && !store) notFound();
  const page = Number(parsed.data.page);
  if (!store) return { store: null, stores: stores.data, rows: [], page, hasMore: false, status: parsed.data.status };
  let query = db.from("checkout_sessions")
    .select("id,page_slug,buyer,quote,ip,block_id,reason,status,converted_order_id,converted_at,created_at,updated_at")
    .eq("workspace_id", workspaceId).eq("store_id", store.id)
    .order("created_at", { ascending: false }).order("id", { ascending: false });
  if (parsed.data.status) query = query.eq("status", parsed.data.status);
  const result = await query.range((page - 1) * 50, page * 50);
  if (result.error) throw Error("Checkout history unavailable");
  const rows = result.data.slice(0, 50).map(row => {
    const customer = buyer.safeParse(row.buyer), selection = quote.safeParse(row.quote);
    if (!customer.success || !selection.success) throw Error("Checkout snapshot unavailable");
    return { ...row, buyer: customer.data, quote: selection.data };
  });
  return { store, stores: stores.data, rows, page, hasMore: result.data.length > 50, status: parsed.data.status };
}

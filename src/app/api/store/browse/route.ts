import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import { browsingEventId } from "@/lib/meta-events";
import { enqueueMetaEvent, publicDatasetId } from "@/lib/integrations/meta-outbox";
import { getPublicProductPage } from "@/lib/store/data";
import { storeSlugSchema, slugSchema } from "@/lib/store/url";
import { createAdminClient } from "@/lib/supabase/admin";

const fields = z.object({
  store: storeSlugSchema, page: slugSchema, session: z.uuid(), consent: z.literal("yes"),
  name: z.enum(["ViewContent", "InitiateCheckout"]),
}).strict();

export async function POST(request: Request) {
  const empty = (status: number) => new Response(null, {status});
  if (process.env.VERCEL_ENV !== "production" || process.env.VERCEL !== "1") return empty(204);
  const custom=request.headers.get("x-mnw-domain-host");
  if(custom && request.headers.get("host")?.toLowerCase()!==custom)return empty(403);
  const origin = custom ? "https://"+custom : process.env.APP_URL;
  if (!origin || !origin.startsWith("https://") || request.headers.get("origin") !== origin) return empty(403);
  const meta = request.headers.get("x-store-event");
  if (!meta || meta.length > 500) return empty(400);
  let input: unknown;
  try { input = JSON.parse(meta); } catch { return empty(400); }
  const parsed = fields.safeParse(input);
  if (!parsed.success) return empty(400);
  const {store,page,name,session} = parsed.data;
  if(request.headers.has("x-mnw-domain-store") && request.headers.get("x-mnw-domain-store")!==store)return empty(403);
  const ip = request.headers.get("x-vercel-forwarded-for") ?? "";
  const ua = request.headers.get("user-agent");
  if (!isIP(ip) || !ua || ua.length > 1024 || request.headers.get("sec-gpc") === "1") return empty(204);
  try {
    const db = await createAdminClient();
    const {data: scope,error} = await db.from("stores").select("id,workspace_id")
      .eq("slug",store).eq("status","live").maybeSingle();
    if (error) return empty(503);
    if (!scope) return empty(204);
    const datasetId = await publicDatasetId(db,scope.workspace_id, scope.id);
    if (!datasetId) return empty(204);
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) return empty(503);
    const bucket = createHmac("sha256",secret).update(`meta-browse:${scope.id}:${ip}`).digest("hex");
    const slot = await db.rpc("reserve_tracking_browse_slot",{p_workspace:scope.workspace_id,p_store:scope.id,p_bucket:bucket});
    if (slot.error) return empty(503);
    if (!slot.data) return empty(429);
    if (!await getPublicProductPage(store,page)) return empty(204);
    const eventId = browsingEventId(session,name,page);
    const result = await enqueueMetaEvent(db,{workspaceId:scope.workspace_id,storeId:scope.id,orderId:null,consent:true,
      payload:{event_name:name,event_id:eventId,event_time:Math.floor(Date.now()/1000),action_source:"website",
        event_source_url:`${origin}/s/${store}/${page}`,user_data:{client_ip_address:ip,client_user_agent:ua}}});
    return result === "queued" ? Response.json({datasetId,eventId},{headers:{"Cache-Control":"no-store"}}) : empty(204);
  } catch {
    return empty(503);
  }
}

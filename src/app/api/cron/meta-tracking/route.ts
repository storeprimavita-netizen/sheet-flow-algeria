import { cronAuthorized } from "@/lib/cron-auth";
import { drainMetaEvents } from "@/lib/integrations/meta-outbox";
import { createAdminClient } from "@/lib/supabase/admin";
import { jsonResponse } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"))) return jsonResponse({ error: "unauthorized" }, 401);
  try {
    const result = await drainMetaEvents(await createAdminClient());
    return jsonResponse(result, result.unrecorded ? 503 : 200);
  } catch {
    return jsonResponse({ error: "tracking worker unavailable" }, 503);
  }
}

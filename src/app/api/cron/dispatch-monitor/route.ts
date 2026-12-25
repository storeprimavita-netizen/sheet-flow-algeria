import { cronAuthorized } from "@/lib/cron-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { runDispatchMonitor } from "@/lib/integrations/dispatch-monitor";
import { jsonResponse } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request): Promise<Response> {
  if (!cronAuthorized(request.headers.get("authorization"))) return jsonResponse({ error: "unauthorized" }, 401);
  try {
    const result = await runDispatchMonitor(await createAdminClient());
    return jsonResponse({ ok: result.unrecorded === 0, ...result }, result.unrecorded ? 503 : 200);
  } catch { return jsonResponse({ error: "dispatch monitoring unavailable" }, 503); }
}

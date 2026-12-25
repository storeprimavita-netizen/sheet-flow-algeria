import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function metaPhoneHash(raw: string) {
  const digits = raw.replace(/[\s().-]/g, "").replace(/^(?:\+213|00213|213|0)/, "");
  return /^[567]\d{8}$/.test(digits) ? sha256("213" + digits) : null;
}

const hashes = z.array(z.string().regex(/^[a-f0-9]{64}$/)).length(1).optional();
const userData = z.object({
  ph: hashes, country: hashes, external_id: hashes, ct: hashes, st: hashes,
  fbc: z.string().regex(/^fb\.\d+\.\d+\.[a-zA-Z0-9_-]{1,500}$/).optional(),
  fbp: z.string().regex(/^fb\.\d+\.\d+\.\d+$/).optional(),
  client_ip_address: z.union([z.ipv4(), z.ipv6()]).optional(),
  client_user_agent: z.string().min(1).max(1024).optional(),
}).strict().refine(d => !!(d.ph || d.external_id || d.fbp || d.fbc || (d.client_ip_address && d.client_user_agent)));

export const metaPayloadSchema = z.object({
  event_name: z.enum(["ViewContent", "AddToCart", "InitiateCheckout", "Purchase", "Lead", "OrderConfirmed", "OrderDelivered", "OrderReturned"]),
  event_time: z.number().int().positive(),
  event_id: z.string().regex(/^[a-zA-Z0-9_:-]{1,200}$/),
  action_source: z.enum(["website", "phone_call", "system_generated"]),
  event_source_url: z.url({protocol: /^https$/}).refine(s => {
    const url = new URL(s);
    return !(url.search || url.hash || url.username || url.password);
  }).optional(),
  user_data: userData,
  custom_data: z.object({value: z.number().nonnegative(), currency: z.literal("DZD")}).strict().optional(),
}).strict().refine(e => e.action_source !== "website" || !!e.event_source_url)
  .refine(e => e.event_name !== "Purchase" || !!e.custom_data);

type Config = {storeId: string; datasetId: string; enabled: boolean; graphVersion: string; accessToken: string};
type Event = {storeId: string; consent: boolean; payload: unknown};

export async function sendMetaEvent(config: Config, event: Event, options?: {ownerTestCode?: string}):
  Promise<"sent" | "skipped" | "expired" | "retry" | "failed"> {
  if (!event.storeId || event.storeId !== config.storeId) return "failed";
  if (event.consent !== true || config.enabled !== true) return "skipped";
  const code = options?.ownerTestCode;
  if (code !== undefined && !/^[\w-]{1,100}$/.test(code)) return "failed";
  if (!code && process.env.VERCEL_ENV !== "production") return "skipped";
  if (!/^\d{1,32}$/.test(config.datasetId) || !/^v\d{1,3}\.\d+$/.test(config.graphVersion) ||
      !/^[!-~]{1,4096}$/.test(config.accessToken)) return "failed";
  const parsed = metaPayloadSchema.safeParse(event.payload);
  if (!parsed.success) return "failed";
  const age = Math.floor(Date.now() / 1000) - parsed.data.event_time;
  if (age > 7 * 86400) return "expired";
  if (age < 0) return "failed";
  try {
    const response = await fetch(`https://graph.facebook.com/${config.graphVersion}/${config.datasetId}/events`, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({data: [parsed.data], ...(code && {test_event_code: code})}),
    });
    if (!response.ok) {
      if (response.status === 429 || response.status === 408 || response.status >= 500) {
        await response.body?.cancel();
        return "retry";
      }
      const transient = z.object({error: z.object({is_transient: z.literal(true)})});
      return transient.safeParse(await response.json().catch(() => null)).success ? "retry" : "failed";
    }
    const ack = z.object({events_received: z.literal(1), error: z.undefined().optional()});
    return ack.safeParse(await response.json()).success ? "sent" : "retry";
  } catch {
    return "retry";
  }
}

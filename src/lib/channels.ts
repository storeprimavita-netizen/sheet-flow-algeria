import { z } from "zod";
import { storeSlugSchema, slugSchema } from "@/lib/store/url";

/** D71 marketing channel. Technical orders.source and notification channels are separate. */
export const ORDER_CHANNELS = ["facebook", "instagram", "tiktok", "google", "snapchat", "whatsapp", "direct", "other_site", "manual"] as const;
export const orderChannelSchema = z.enum(ORDER_CHANNELS);
export const storeChannelSchema = orderChannelSchema.exclude(["manual"]);
export type OrderChannel = z.infer<typeof orderChannelSchema>;
export type StoreChannel = z.infer<typeof storeChannelSchema>;

const clickKeys = ["fbclid", "ttclid", "gclid", "gbraid", "sccid"] as const;
type ClickKey = typeof clickKeys[number];
const control = /[\p{Cc}\p{Cf}]/u;
const clickValue = z.string().min(1).max(512).regex(/^[A-Za-z0-9._~+\-]+$/);
const campaignValue = z.string().max(256).refine(value => !control.test(value));
const safeHttpUrl = (value: string) => {
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && !url.hash && !control.test(value); }
  catch { return false; }
};

/** Bounded context only. Any eventual persistence must be administrator-only. */
export const channelContextSchema = z.object({
  landingUrl: z.url().max(2048).refine(safeHttpUrl),
  referrerOrigin: z.union([z.literal(""), z.url().max(256).refine(value => {
    try { return safeHttpUrl(value) && value === new URL(value).origin; } catch { return false; }
  })]),
  utm: z.record(z.string().regex(/^utm_[a-z_]{1,40}$/), campaignValue)
    .refine(value => Object.keys(value).length <= 16),
  clicks: z.object({ fbclid: clickValue.optional(), ttclid: clickValue.optional(),
    gclid: clickValue.optional(), gbraid: clickValue.optional(), sccid: clickValue.optional() }).strict(),
}).strict();
export type ChannelContext = z.infer<typeof channelContextSchema>;

export type ChannelCaptureTarget = { origin: string; storeSlug: string; customDomain: boolean };
const captureInput = z.object({ landingUrl: z.string().max(2048), referrerUrl: z.string().max(2048) }).strict();

function publicStorePath(path: string, target: ChannelCaptureTarget): boolean {
  const base = "/s/" + target.storeSlug;
  let local: string;
  if (path === base || path === base + "/") local = "/";
  else if (path.startsWith(base + "/")) local = path.slice(base.length);
  else if (target.customDomain) local = path;
  else return false;
  if (local === "/" || local === "/collections/all") return true;
  const parts = local.slice(1).split("/");
  return (parts.length === 1 && !["app", "api", "login", "auth", "thanks", "s"].includes(parts[0])
      && slugSchema.safeParse(parts[0]).success)
    || (parts.length === 2 && parts[0] === "policies" && slugSchema.safeParse(parts[1]).success);
}

/** Validate the trusted store target; strip unrelated URL data instead of storing it. */
export function normalizeChannelContext(raw: unknown, target: ChannelCaptureTarget): ChannelContext | null {
  const parsed = captureInput.safeParse(raw);
  if (!parsed.success || !storeSlugSchema.safeParse(target.storeSlug).success) return null;
  try {
    const origin = new URL(target.origin);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
    if (origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash
      || (origin.protocol !== "https:" && !(origin.protocol === "http:" && loopback))) return null;
    if (control.test(parsed.data.landingUrl) || control.test(parsed.data.referrerUrl)) return null;
    const landing = new URL(parsed.data.landingUrl);
    if (landing.origin !== origin.origin || landing.username || landing.password || !publicStorePath(landing.pathname, target)) return null;
    const utm: Record<string, string> = {};
    const clicks: Partial<Record<ClickKey, string>> = {};
    const seen = new Map<string, string>();
    if ([...landing.searchParams].length > 32) return null;
    for (const [key, value] of landing.searchParams) {
      const name = key.toLowerCase();
      const isClick = (clickKeys as readonly string[]).includes(name);
      if (!isClick && !name.startsWith("utm_")) continue;
      const clean = value.trim();
      if (seen.has(name) && seen.get(name) !== clean) return null;
      seen.set(name, clean);
      if (isClick) {
        if (!clickValue.safeParse(clean).success) return null;
        clicks[name as ClickKey] = clean;
      } else {
        if (!/^utm_[a-z_]{1,40}$/.test(name) || !campaignValue.safeParse(clean).success) return null;
        utm[name] = clean;
      }
    }
    let referrerOrigin = "";
    if (parsed.data.referrerUrl) {
      const referrer = new URL(parsed.data.referrerUrl);
      if (!["http:", "https:"].includes(referrer.protocol) || referrer.username || referrer.password) return null;
      if (referrer.origin !== origin.origin) referrerOrigin = referrer.origin;
    }
    const safeLanding = new URL(landing.pathname, origin.origin);
    for (const [name, value] of [...Object.entries(utm), ...Object.entries(clicks)].sort(([a], [b]) => a.localeCompare(b))) {
      if (value !== undefined) safeLanding.searchParams.set(name, value);
    }
    const context = channelContextSchema.safeParse({ landingUrl: safeLanding.href, referrerOrigin, utm, clicks });
    return context.success ? context.data : null;
  } catch { return null; }
}

const sourceAliases: Record<string, StoreChannel> = {
  facebook: "facebook", fb: "facebook", "facebook.com": "facebook", facebook_ads: "facebook", fb_ads: "facebook",
  instagram: "instagram", ig: "instagram", "instagram.com": "instagram", instagram_dm: "instagram", instagram_ads: "instagram",
  tiktok: "tiktok", tt: "tiktok", "tiktok.com": "tiktok", tiktok_ads: "tiktok",
  google: "google", google_ads: "google", googleads: "google", adwords: "google", "google.com": "google",
  snapchat: "snapchat", snap: "snapchat", "snapchat.com": "snapchat",
  whatsapp: "whatsapp", wa: "whatsapp", "wa.me": "whatsapp", "whatsapp.com": "whatsapp",
};
const aliasChannel = (source: string | undefined) => source && Object.hasOwn(sourceAliases, source) ? sourceAliases[source] : null;
const referrerDomains: ReadonlyArray<readonly [StoreChannel, readonly string[]]> = [
  ["facebook", ["facebook.com", "fb.com", "fb.me"]],
  ["instagram", ["instagram.com"]], ["tiktok", ["tiktok.com"]],
  ["google", ["google.com", "google.dz", "google.fr", "google.co.uk", "google.ca", "google.de", "google.es", "google.it", "google.be", "google.tn", "google.ma"]],
  ["snapchat", ["snapchat.com"]], ["whatsapp", ["whatsapp.com", "wa.me"]],
];

/** Missing evidence remains unrecorded. A valid observed empty landing is Direct. */
export function resolveOrderChannel(raw: ChannelContext | null | undefined): StoreChannel | null {
  const parsed = channelContextSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { clicks, utm, referrerOrigin } = parsed.data;
  const source = utm.utm_source?.trim().toLowerCase();
  if (clicks.fbclid) return aliasChannel(source) === "instagram" ? "instagram" : "facebook";
  if (clicks.ttclid) return "tiktok";
  if (clicks.gclid || clicks.gbraid) return "google";
  if (clicks.sccid) return "snapchat";
  if (source) return aliasChannel(source) ?? "other_site";
  if (!referrerOrigin) return "direct";
  try {
    const host = new URL(referrerOrigin).hostname.toLowerCase().replace(/\.$/, "");
    for (const [channel, domains] of referrerDomains) {
      if (domains.some(domain => host === domain || host.endsWith("." + domain))) return channel;
    }
    return "other_site";
  } catch { return null; }
}

/** Contract for a trusted backend session context; not a public checkout-body DTO. */
export const firstTouchSnapshotSchema = z.object({
  version: z.literal(1), workspaceId: z.uuid(), storeId: z.uuid(), sessionId: z.uuid(),
  capturedAt: z.iso.datetime({ offset: true }), context: channelContextSchema,
}).strict();
export type FirstTouchSnapshot = z.infer<typeof firstTouchSnapshotSchema>;
export type FirstTouchChoice = { kind: "create" | "keep"; snapshot: FirstTouchSnapshot } | { kind: "conflict" };

/** Pure decision only. Persistence still needs one atomic backend compare-and-set. */
export function chooseFirstTouch(existing: FirstTouchSnapshot | null, incoming: FirstTouchSnapshot): FirstTouchChoice {
  const candidate = firstTouchSnapshotSchema.safeParse(incoming);
  const prior = existing === null ? null : firstTouchSnapshotSchema.safeParse(existing);
  if (!candidate.success || (prior && !prior.success)) return { kind: "conflict" };
  if (!prior) return { kind: "create", snapshot: candidate.data };
  if (!prior.success || prior.data.workspaceId !== candidate.data.workspaceId || prior.data.storeId !== candidate.data.storeId
    || prior.data.sessionId !== candidate.data.sessionId) return { kind: "conflict" };
  return { kind: "keep", snapshot: prior.data };
}

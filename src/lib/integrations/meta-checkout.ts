import "server-only";
import { createHash } from "node:crypto";
import { metaPhoneHash } from "./meta-capi";
import { metaDestination } from "./meta-outbox";

/** The checkout server supplies consent and the published product URL, never a receipt URL. */
export async function prepareMetaCheckout(db:Parameters<typeof metaDestination>[0],workspaceId: string, storeId: string, consent: boolean, phone: string, canonicalProductUrl: string) {
  if (!consent || process.env.VERCEL_ENV !== "production") return null;
  // Tracking misconfiguration must not interfere with accepting an otherwise valid order.
  try {
    const config = await metaDestination(db,workspaceId,storeId);
    const phoneDigest = metaPhoneHash(phone);
    if (!config?.enabled || !phoneDigest) return null;
    const url = new URL(canonicalProductUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        !/^\/s\/[a-z0-9-]+\/[a-z0-9-]+\/?$/.test(url.pathname)) return null;
    return { workspaceId, storeId, datasetId: config.datasetId, consent: true, purchaseTrigger: config.purchaseTrigger,
      lifecycle: config.lifecycle, sourceUrl: url.href, phoneDigest,
      countryDigest: createHash("sha256").update("dz").digest("hex") };
  } catch { return null; }
}

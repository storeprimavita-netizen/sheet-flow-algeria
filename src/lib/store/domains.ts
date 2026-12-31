import "server-only";
import { Resolver } from "node:dns/promises";
import { isIP } from "node:net";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

type Db = SupabaseClient<Database>;

export function appHost(hostname: string): boolean {
  const hosts = [
    process.env.APP_URL,
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ];
  for (const entry of hosts) {
    if (!entry) continue;
    try {
      if (
        new URL(entry.includes("://") ? entry : "https://" + entry).hostname ===
        hostname
      )
        return true;
    } catch {
      /* absent or malformed deployment config */
    }
  }
  return (
    process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(hostname)
  );
}

export function domainHostname(input: string) {
  const host = input.trim().toLowerCase().replace(/\.$/, "");
  if (
    host.length > 253 ||
    isIP(host) ||
    !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ||
    appHost(host)
  )
    return null;
  if (
    /(?:^|\.)(?:localhost|local|internal|test|invalid|example|onion|vercel\.app)$/.test(
      host,
    )
  )
    return null;
  return host;
}
export const txtName = (hostname: string) => "_mnw-store." + hostname;
export const txtValue = (challenge: string) =>
  "mnw-store-verification=" + challenge;

export async function proveDomain(
  db: Db,
  input: {
    id: string;
    storeId: string;
    workspaceId: string;
    hostname: string;
    challenge: string;
  },
  lookup: (name: string) => Promise<string[][]> = (name) =>
    new Resolver({ timeout: 3000, tries: 1 }).resolveTxt(name),
) {
  if (
    !domainHostname(input.hostname) ||
    !z.uuid().safeParse(input.challenge).success
  )
    return "invalid" as const;
  let records: string[][];
  try {
    records = await lookup(txtName(input.hostname));
  } catch {
    return "noProof" as const;
  }
  if (!records.some((parts) => parts.join("") === txtValue(input.challenge)))
    return "noProof" as const;
  const result = await db.rpc("record_store_domain_verification", {
    p_id: input.id,
    p_store: input.storeId,
    p_workspace: input.workspaceId,
    p_host: input.hostname,
    p_challenge: input.challenge,
  });
  if (result.error?.code === "23505") return "conflict" as const;
  if (result.error) throw new Error("Domain verification unavailable");
  return result.data ? ("verified" as const) : ("changed" as const);
}

export async function resolveDomain(db: Db, hostname: string) {
  const host = domainHostname(hostname);
  if (!host) return null;
  const result = await db
    .from("store_domains")
    .select("store:stores!inner(slug,status)")
    .eq("hostname", host)
    .eq("active", true)
    .eq("tls_status", "ready")
    .gt("verified_expires_at", new Date().toISOString())
    .gt("tls_expires_at", new Date().toISOString())
    .not("verified_at", "is", null)
    .not("tls_ready_at", "is", null)
    .eq("store.status", "live")
    .maybeSingle();
  if (result.error) throw new Error("Domain resolution unavailable");
  return result.data?.store.slug ?? null;
}

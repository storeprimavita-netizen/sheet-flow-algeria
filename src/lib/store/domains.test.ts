import { afterEach, expect, test, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { appHost, domainHostname, proveDomain, txtName, txtValue } from "./domains";
import { canActivateDomain, domainReadiness } from "./domain-readiness";

afterEach(() => vi.unstubAllEnvs());

test("only normalized public hostnames can be claimed", () => {
  vi.stubEnv("APP_URL", "https://admin.fixture.net");
  vi.stubEnv("VERCEL_URL", "deployment.fixture.net");
  expect(appHost("admin.fixture.net")).toBe(true);
  expect(domainHostname(" Shop.Merchant.DZ. ")).toBe("shop.merchant.dz");
  for (const value of [
    "admin.fixture.net", "deployment.fixture.net", "localhost", "127.0.0.1", "[::1]",
    "https://shop.merchant.dz", "shop.merchant.dz/path", "shop.merchant.dz:443",
    "*.merchant.dz", "-shop.merchant.dz", "shop..merchant.dz", "shop.internal",
    "shop.test", "shop.vercel.app", "x".repeat(64) + ".merchant.dz",
  ]) expect(domainHostname(value), value).toBeNull();
});

test("DNS proof accepts one exact assembled record and uses the immutable scoped identity", async () => {
  const input = {
    id: "00000000-0000-4000-8000-000000000001",
    storeId: "00000000-0000-4000-8000-000000000002",
    workspaceId: "00000000-0000-4000-8000-000000000003",
    hostname: "shop.merchant.dz",
    challenge: "00000000-0000-4000-8000-000000000004",
  };
  const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
  const db = { rpc } as unknown as SupabaseClient<Database>;
  const lookup = vi.fn().mockResolvedValue([["other"], ["mnw-store-verification=", input.challenge]]);
  expect(await proveDomain(db, input, lookup)).toBe("verified");
  expect(lookup).toHaveBeenCalledWith(txtName(input.hostname));
  expect(rpc).toHaveBeenCalledWith("record_store_domain_verification", {
    p_id: input.id, p_store: input.storeId, p_workspace: input.workspaceId,
    p_host: input.hostname, p_challenge: input.challenge,
  });
  rpc.mockResolvedValueOnce({ data: false, error: null });
  expect(await proveDomain(db, input, async () => [[txtValue(input.challenge)]])).toBe("changed");
  rpc.mockResolvedValueOnce({ data: null, error: { code: "23505" } });
  expect(await proveDomain(db, input, async () => [[txtValue(input.challenge)]])).toBe("conflict");
  rpc.mockClear();
  expect(await proveDomain(db, input, async () => [[txtValue(input.challenge) + "-wrong"]])).toBe("noProof");
  expect(await proveDomain(db, input, async () => { throw Error("resolver unavailable"); })).toBe("noProof");
  expect(rpc).not.toHaveBeenCalled();
});

test("activation needs current DNS and certificate expiry, and revocation remains visible", () => {
  const now = Date.parse("2026-12-01T12:00:00Z");
  const future = new Date(now + 86400000).toISOString();
  const past = new Date(now - 1).toISOString();
  const ready = {
    active: false, verified_at: past, verified_expires_at: future,
    tls_ready_at: past, tls_expires_at: future, tls_status: "ready",
  };
  expect(domainReadiness(ready, now)).toBe("ready");
  expect(canActivateDomain(ready, now)).toBe(true);
  expect(domainReadiness({ ...ready, active: true }, now)).toBe("active");
  expect(domainReadiness({ ...ready, verified_expires_at: past }, now)).toBe("ownershipExpired");
  expect(domainReadiness({ ...ready, tls_expires_at: past }, now)).toBe("tlsExpired");
  expect(domainReadiness({ ...ready, tls_status: "revoked" }, now)).toBe("tlsRevoked");
  expect(domainReadiness({ ...ready, tls_status: "failed" }, now)).toBe("tlsFailed");
  expect(canActivateDomain({ ...ready, verified_expires_at: null }, now)).toBe(false);
  expect(canActivateDomain({ ...ready, tls_expires_at: null }, now)).toBe(false);
});

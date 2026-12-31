import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { otherWorkspaceAdmin } from "@/lib/integrations/carrier-test-fixtures";
import { domainHostname, proveDomain, resolveDomain, txtValue } from "./domains";
import { loadStoreDirectory, loadStorePolicy } from "./directory";

const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;

describe.skipIf(!url || !service || !anon || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("store directory and custom domains", () => {
  let db: SupabaseClient<Database>;
  let owner: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  let other: typeof owner;
  let store = "";
  let foreign = "";
  const slug = "directory-" + crypto.randomUUID().slice(0, 8);
  const hostname = slug + ".mnw-fixture.net";
  const future = () => new Date(Date.now() + 86400000).toISOString();
  const past = () => new Date(Date.now() - 86400000).toISOString();
  const requestDomain = async (host: string, foreignStore = false) => {
    const client = foreignStore ? other.client : owner.client;
    const workspaceId = foreignStore ? other.workspaceId : owner.workspaceId;
    const storeId = foreignStore ? foreign : store;
    const result = await client.from("store_domains")
      .insert({ workspace_id: workspaceId, store_id: storeId, hostname: host })
      .select("id,challenge").single().throwOnError();
    return { ...result.data!, storeId, workspaceId, hostname: host };
  };
  const verify = (context: Awaited<ReturnType<typeof requestDomain>>) =>
    proveDomain(db, context, async () => [[txtValue(context.challenge)]]);
  const attest = (context: Awaited<ReturnType<typeof requestDomain>>, outcome = "ready") => db.rpc("attest_store_domain_tls", {
    p_id: context.id, p_host: context.hostname, p_challenge: context.challenge,
    p_outcome: outcome, p_expires_at: future(), p_provider: "fixture", p_evidence: "synthetic-certificate-1",
  });

  beforeAll(async () => {
    db = createClient<Database>(url!, service!, { auth: { persistSession: false } });
    owner = await otherWorkspaceAdmin(db, url!, anon!);
    other = await otherWorkspaceAdmin(db, url!, anon!);
    store = (await db.from("stores").insert({ workspace_id: owner.workspaceId, slug, name: "Fixture A", status: "live" }).select("id").single().throwOnError()).data!.id;
    foreign = (await db.from("stores").insert({ workspace_id: other.workspaceId, slug: slug + "-draft", name: "Fixture B", status: "draft" }).select("id").single().throwOnError()).data!.id;
    const product = (await db.from("products").insert({ workspace_id: owner.workspaceId, name: "Linen", stock: 3, sale_price: 2400 }).select("id").single().throwOnError()).data!.id;
    await db.from("store_pages").insert({ workspace_id: owner.workspaceId, store_id: store, product_id: product, slug: "dress", title: "Linen dress", status: "published" }).throwOnError();
    await db.from("store_pages").insert([
      { workspace_id: owner.workspaceId, store_id: store, kind: "content", slug: "returns", title: "Returns", status: "published", blocks: [{ type: "text", text: "Synthetic published text" }] },
      { workspace_id: owner.workspaceId, store_id: store, kind: "content", slug: "privacy", title: "Privacy", status: "draft", blocks: [{ type: "text", text: "Synthetic draft text" }] },
      { workspace_id: other.workspaceId, store_id: foreign, kind: "content", slug: "foreign", title: "Foreign", status: "published", blocks: [{ type: "text", text: "Foreign content" }] },
    ]).throwOnError();
  });
  afterAll(async () => {
    if (other) await other.dispose();
    if (owner) await owner.dispose();
  });

  it("shows only published store content, supports search, hides draft and foreign policy bodies", async () => {
    const directory = await loadStoreDirectory(db, slug, 1, "Linen");
    expect(directory?.cards).toEqual([{ slug: "dress", title: "Linen", image: null, price: 2400 }]);
    expect(directory?.policies).toEqual([{ slug: "returns", title: "Returns" }]);
    expect((await loadStoreDirectory(db, slug, 1, "none"))?.cards).toEqual([]);
    expect(await loadStoreDirectory(db, slug, 2)).toBeNull();
    expect(await loadStoreDirectory(db, slug + "-draft", 1)).toBeNull();
    expect((await loadStorePolicy(db, slug, "returns"))?.blocks).toEqual([{ type: "text", text: "Synthetic published text" }]);
    expect(await loadStorePolicy(db, slug, "privacy")).toBeNull();
    expect(await loadStorePolicy(db, slug, "foreign")).toBeNull();
    expect(await loadStorePolicy(db, slug + "-draft", "foreign")).toBeNull();
    expect(JSON.stringify(directory)).not.toMatch(/workspace_id|product_id|stock|cost/);
  });

  it("requires DNS, operator certificate and explicit scoped activation; revocation disables routing", async () => {
    const base = { workspace_id: owner.workspaceId, store_id: store, hostname };
    expect((await other.client.from("store_domains").insert(base)).error).toBeTruthy();
    expect((await owner.client.from("store_domains").insert({ ...base, verified_at: future() })).error).toBeTruthy();
    const context = await requestDomain(hostname);
    expect((await other.client.from("store_domains").select("id").eq("id", context.id)).data).toEqual([]);
    expect((await owner.client.from("store_domains").update({ active: true, tls_expires_at: future() }).eq("id", context.id)).error).toBeTruthy();
    expect((await owner.client.rpc("activate_store_domain", { p_id: context.id, p_store: store })).data).toBe(false);
    expect(await proveDomain(db, context, async () => [["wrong"]])).toBe("noProof");
    expect(await proveDomain(db, context, async () => { throw Error("DNS unavailable"); })).toBe("noProof");
    expect(await proveDomain(db, context, async name => {
      expect(name).toBe("_mnw-store." + hostname);
      return [["mnw-store-verification=", context.challenge]];
    })).toBe("verified");
    expect(await resolveDomain(db, hostname)).toBeNull();
    const second = await requestDomain(hostname, true);
    expect(await verify(second)).toBe("conflict");
    expect((await owner.client.rpc("attest_store_domain_tls", {
      p_id: context.id, p_host: hostname, p_challenge: context.challenge, p_outcome: "ready",
      p_expires_at: future(), p_provider: "fixture", p_evidence: "synthetic",
    })).error).toBeTruthy();
    expect((await attest(context)).error).toBeNull();
    expect(await resolveDomain(db, hostname)).toBeNull();
    expect((await other.client.rpc("activate_store_domain", { p_id: context.id, p_store: store })).data).toBe(false);
    expect((await owner.client.rpc("activate_store_domain", { p_id: context.id, p_store: store })).data).toBe(true);
    expect(await resolveDomain(db, hostname)).toBe(slug);
    expect((await other.client.rpc("deactivate_store_domain", { p_id: context.id, p_store: store })).data).toBe(false);
    expect((await owner.client.rpc("deactivate_store_domain", { p_id: context.id, p_store: store })).data).toBe(true);
    expect(await resolveDomain(db, hostname)).toBeNull();
    const preserved = await db.from("store_domains").select("challenge,verified_at,tls_ready_at").eq("id", context.id).single().throwOnError();
    expect(preserved.data!.challenge).toBe(context.challenge);
    expect(preserved.data!.verified_at).toBeTruthy();
    expect(preserved.data!.tls_ready_at).toBeTruthy();
    expect((await owner.client.rpc("activate_store_domain", { p_id: context.id, p_store: store })).data).toBe(true);
    expect((await attest(context, "revoked")).data).toBe(true);
    expect(await resolveDomain(db, hostname)).toBeNull();
    expect((await owner.client.rpc("activate_store_domain", { p_id: context.id, p_store: store })).data).toBe(false);
    expect((await attest(context)).data).toBe(true);
    expect((await owner.client.rpc("activate_store_domain", { p_id: context.id, p_store: store })).data).toBe(true);
    expect((await owner.client.rpc("reset_store_domain", { p_id: context.id, p_store: store })).data).toBe(true);
    expect(await resolveDomain(db, hostname)).toBeNull();
    expect(await verify(context)).toBe("changed");
    expect((await attest(context)).data).toBe(false);
    await owner.client.from("store_domains").delete().eq("id", context.id).eq("store_id", store).throwOnError();
    expect((await db.from("store_domains").select("id").eq("id", context.id)).data).toEqual([]);
  });

  it("serializes competing hostname proofs and rejects anonymous or downgraded activation", async () => {
    const host = "concurrent-" + hostname;
    const first = await requestDomain(host);
    const second = await requestDomain(host, true);
    const outcomes = await Promise.all([verify(first), verify(second)]);
    expect(outcomes.filter(value => value === "verified")).toHaveLength(1);
    expect(outcomes.filter(value => value === "conflict")).toHaveLength(1);
    expect((await db.from("store_domains").select("id").eq("hostname", host).not("verified_at", "is", null)).data).toHaveLength(1);
    const anonymous = createClient<Database>(url!, anon!, { auth: { persistSession: false } });
    expect((await anonymous.from("store_domains").select("id")).error).toBeTruthy();
    expect((await anonymous.rpc("activate_store_domain", { p_id: first.id, p_store: store })).error).toBeTruthy();
    const identity = (await owner.client.auth.getUser()).data.user!;
    await db.from("profiles").update({ role: "confirmation_agent" }).eq("user_id", identity.id).throwOnError();
    try {
      expect((await owner.client.from("store_domains").select("id")).data).toEqual([]);
      expect((await owner.client.rpc("activate_store_domain", { p_id: first.id, p_store: store })).error?.message).toContain("admin only");
    } finally {
      await db.from("profiles").update({ role: "admin" }).eq("user_id", identity.id).throwOnError();
    }
  });

  it("expires routing and permits a freshly proven owner to claim an expired hostname", async () => {
    const context = await requestDomain("expiry-" + hostname);
    expect(await verify(context)).toBe("verified");
    expect((await attest(context)).data).toBe(true);
    expect((await owner.client.rpc("activate_store_domain", { p_id: context.id, p_store: store })).data).toBe(true);
    await db.from("store_domains").update({ tls_expires_at: past() }).eq("id", context.id).throwOnError();
    expect(await resolveDomain(db, context.hostname)).toBeNull();
    expect((await owner.client.rpc("activate_store_domain", { p_id: context.id, p_store: store })).data).toBe(false);
    expect((await attest(context)).data).toBe(true);
    await db.from("store_domains").update({ verified_expires_at: past() }).eq("id", context.id).throwOnError();
    expect(await resolveDomain(db, context.hostname)).toBeNull();
    const replacement = await requestDomain(context.hostname, true);
    expect(await verify(replacement)).toBe("verified");
    const old = await db.from("store_domains").select("active,verified_at,challenge").eq("id", context.id).single().throwOnError();
    expect(old.data!.active).toBe(false);
    expect(old.data!.verified_at).toBeNull();
    expect(old.data!.challenge).not.toBe(context.challenge);
    expect(await resolveDomain(db, context.hostname)).toBeNull();
  });

  it("bounds legacy NULL-expiry proofs from their actual verification time without granting TLS", async () => {
    const expired = await requestDomain("legacy-expired-" + hostname);
    await db.from("store_domains").update({
      verified_at: new Date(Date.now() - 60 * 86400000).toISOString(),
      verified_expires_at: null,
    }).eq("id", expired.id).throwOnError();
    const replacement = await requestDomain(expired.hostname, true);
    expect(await verify(replacement)).toBe("verified");
    const old = await db.from("store_domains").select("active,verified_at,challenge,tls_ready_at")
      .eq("id", expired.id).single().throwOnError();
    expect(old.data!.verified_at).toBeNull();
    expect(old.data!.active).toBe(false);
    expect(old.data!.challenge).not.toBe(expired.challenge);
    expect(old.data!.tls_ready_at).toBeNull();
    const renewed = await db.from("store_domains").select("verified_at,verified_expires_at,tls_ready_at,active")
      .eq("id", replacement.id).single().throwOnError();
    expect(Date.parse(renewed.data!.verified_expires_at!) - Date.parse(renewed.data!.verified_at!)).toBe(30 * 86400000);
    expect(renewed.data).toMatchObject({ tls_ready_at: null, active: false });

    const recent = await requestDomain("legacy-recent-" + hostname);
    await db.from("store_domains").update({
      verified_at: new Date(Date.now() - 2 * 86400000).toISOString(),
      verified_expires_at: null,
    }).eq("id", recent.id).throwOnError();
    const competing = await requestDomain(recent.hostname, true);
    expect(await verify(competing)).toBe("conflict");
    expect((await db.from("store_domains").select("verified_at").eq("id", recent.id).single().throwOnError()).data!.verified_at).toBeTruthy();
    // The original owner can renew only after a new exact DNS proof.
    expect(await verify(recent)).toBe("verified");
    expect(await resolveDomain(db, recent.hostname)).toBeNull();
  });
});

it("rejects IPs, schemes, wildcards, private destinations and shared deployment hosts", () => {
  for (const input of ["127.0.0.1", "https://shop.test", "*.example.org", "foo.local", "shop.vercel.app"])
    expect(domainHostname(input)).toBeNull();
  expect(domainHostname(" Shop.Example.NET. ")).toBe("shop.example.net");
});

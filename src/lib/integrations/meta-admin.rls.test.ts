import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { otherWorkspaceAdmin } from "./carrier-test-fixtures";
const auth = vi.hoisted(() => ({ profile: vi.fn(), user: vi.fn(), admin: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/rbac", () => ({ requireAdminProfile: auth.profile, getUser: auth.user }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: auth.admin }));
import { saveMetaSettings } from "./meta-admin";
import { browserTrackingEnabled, enqueueMetaEvent, metaDestination, publicDatasetId } from "./meta-outbox";
import { prepareMetaCheckout } from "./meta-checkout";
import { handleCheckout } from "@/lib/store/checkout-http";

const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;
describe.skipIf(!url || !service || !anon || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("Meta administration on local Postgres", () => {
  let db: SupabaseClient<Database>;
  let owner: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  let foreign: typeof owner;
  let agent: typeof owner;
  let userId: string;
  let store: string;
  let siblingStore: string;
  let foreignStore: string;
  const token = "SYNTHETIC_META_TOKEN_001";
  const fixture = () => ({
    storeId: store, datasetId: "123", graphVersion: "v25.0", enabled: true, purchaseTrigger: "submit",
    lifecycle: true, accessToken: token, testEventCode: "TEST123", clearTestCode: false, updatedAt: null,
  });
  const row = async () => (await db.from("store_meta_configs").select("*").eq("store_id", store).single().throwOnError()).data;
  beforeAll(async () => {
    db = createClient<Database>(url!, service!, { auth: { persistSession: false } });
    owner = await otherWorkspaceAdmin(db, url!, anon!);
    foreign = await otherWorkspaceAdmin(db, url!, anon!);
    agent = await otherWorkspaceAdmin(db, url!, anon!);
    userId = (await owner.client.auth.getUser()).data.user!.id;
    const agentId = (await agent.client.auth.getUser()).data.user!.id;
    await db.from("profiles").update({ workspace_id: owner.workspaceId, role: "confirmation_agent" }).eq("user_id", agentId).throwOnError();
    const insertStore = async (workspace: string) => (await db.from("stores").insert({
      workspace_id: workspace, slug: "meta-admin-" + crypto.randomUUID().slice(0, 8), name: "Synthetic tracking store",
    }).select("id").single().throwOnError()).data!.id;
    store = await insertStore(owner.workspaceId);
    siblingStore = await insertStore(owner.workspaceId);
    foreignStore = await insertStore(foreign.workspaceId);
  });
  beforeEach(() => {
    vi.clearAllMocks();
    auth.profile.mockResolvedValue({ workspaceId: owner.workspaceId, role: "admin" });
    auth.user.mockResolvedValue({ id: userId });
    auth.admin.mockResolvedValue(db);
    vi.stubEnv("TRACKING_ENCRYPTION_ACTIVE_VERSION", "V1");
    vi.stubEnv("TRACKING_ENCRYPTION_KEY_V1", "ab".repeat(32));
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("META_TRACKING_DESTINATIONS", JSON.stringify({
      [store]: { workspaceId: owner.workspaceId, storeId: store, datasetId: "999", graphVersion: "v25.0", accessToken: "SYNTHETIC_ENV_TOKEN", enabled: true },
    }));
  });
  afterEach(async () => {
    await db.from("orders").delete().eq("workspace_id", owner.workspaceId).throwOnError();
    await db.from("tracking_events").delete().eq("workspace_id", owner.workspaceId).throwOnError();
    await db.from("store_meta_configs").delete().eq("workspace_id", owner.workspaceId).throwOnError();
    vi.unstubAllEnvs();
  });
  afterAll(async () => {
    if (agent) await agent.dispose();
    if (foreign) await foreign.dispose();
    if (owner) await owner.dispose();
  });

  test("save encrypts secrets and normal checkout/browser configuration reads the persisted store", async () => {
    expect(await publicDatasetId(db, owner.workspaceId, store)).toBe("999");
    expect(await saveMetaSettings(fixture())).toBe("saved");
    const saved = await row();
    expect(saved.secret).not.toContain(token);
    expect(saved.secret).not.toContain("TEST123");
    expect(saved).toMatchObject({ dataset_id: "123", has_token: true, has_test_code: true, key_version: "V1" });
    expect(await metaDestination(db, owner.workspaceId, store)).toMatchObject({ datasetId: "123", accessToken: token });
    expect(await publicDatasetId(db, owner.workspaceId, store)).toBe("123");
    expect(await browserTrackingEnabled(db, owner.workspaceId, store)).toBe(true);
    expect(await prepareMetaCheckout(db, owner.workspaceId, store, true, "0551234567", "https://shop.example/s/store/item"))
      .toMatchObject({ datasetId: "123", consent: true, purchaseTrigger: "submit" });
    expect(await prepareMetaCheckout(db, owner.workspaceId, store, false, "0551234567", "https://shop.example/s/store/item")).toBeNull();
    expect(await metaDestination(db, owner.workspaceId, siblingStore)).toBeNull();
    await expect(metaDestination(db, foreign.workspaceId, store)).rejects.toThrow("Invalid tracking destination scope");
    const logs = await db.from("audit_log").select("old_row,new_row").eq("workspace_id", owner.workspaceId).eq("table_name", "store_meta_configs").throwOnError();
    expect(JSON.stringify(logs.data)).not.toContain(token);
    expect(JSON.stringify(logs.data)).not.toContain("TEST123");
    expect(JSON.stringify(logs.data)).toContain("[redacted:");
  });

  test("metadata is admin-only and ciphertext is unavailable through session clients", async () => {
    expect(await saveMetaSettings(fixture())).toBe("saved");
    expect((await owner.client.from("store_meta_configs").select("dataset_id,has_token").eq("store_id", store).throwOnError()).data)
      .toEqual([{ dataset_id: "123", has_token: true }]);
    expect((await owner.client.from("store_meta_configs").select("secret").eq("store_id", store)).error).toBeTruthy();
    expect((await foreign.client.from("store_meta_configs").select("dataset_id").eq("store_id", store).throwOnError()).data).toEqual([]);
    expect((await agent.client.from("store_meta_configs").select("dataset_id").eq("store_id", store).throwOnError()).data).toEqual([]);
    expect((await owner.client.from("store_meta_configs").update({ enabled: false }).eq("store_id", store)).error).toBeTruthy();
    expect(await saveMetaSettings({ ...fixture(), storeId: foreignStore })).toBe("invalid");
    auth.profile.mockRejectedValueOnce(new Error("Forbidden"));
    await expect(saveMetaSettings(fixture())).rejects.toThrow("Forbidden");
  });

  test("blank token retains it, rotation preserves test code, and disabling overrides environment fallback", async () => {
    expect(await saveMetaSettings(fixture())).toBe("saved");
    let saved = await row();
    expect(await saveMetaSettings({ ...fixture(), accessToken: "", testEventCode: "", datasetId: "456", updatedAt: saved.updated_at })).toBe("invalid");
    vi.stubEnv("TRACKING_ENCRYPTION_ACTIVE_VERSION", "V2");
    vi.stubEnv("TRACKING_ENCRYPTION_KEY_V2", "cd".repeat(32));
    expect(await saveMetaSettings({ ...fixture(), accessToken: "", testEventCode: "", updatedAt: saved.updated_at })).toBe("saved");
    saved = await row();
    expect(saved).toMatchObject({ key_version: "V2", has_test_code: true });
    expect(await metaDestination(db, owner.workspaceId, store)).toMatchObject({ accessToken: token });
    expect(await saveMetaSettings({ ...fixture(), accessToken: "", testEventCode: "", clearTestCode: true, enabled: false, updatedAt: saved.updated_at })).toBe("saved");
    expect((await row()).has_test_code).toBe(false);
    expect(await metaDestination(db, owner.workspaceId, store)).toBeNull();
    expect(await browserTrackingEnabled(db, owner.workspaceId, store)).toBe(false);
  });

  test("two concurrent saves have one winner and malformed or keyless settings fail safely", async () => {
    expect(await saveMetaSettings({ ...fixture(), graphVersion: "bad" })).toBe("invalid");
    vi.stubEnv("TRACKING_ENCRYPTION_KEY_V1", "");
    expect(await saveMetaSettings(fixture())).toBe("unavailable");
    vi.stubEnv("TRACKING_ENCRYPTION_KEY_V1", "ab".repeat(32));
    expect(await saveMetaSettings(fixture())).toBe("saved");
    const saved = await row();
    const updates = await Promise.all([
      saveMetaSettings({ ...fixture(), updatedAt: saved.updated_at, lifecycle: false }),
      saveMetaSettings({ ...fixture(), updatedAt: saved.updated_at, purchaseTrigger: "confirmed" }),
    ]);
    expect(updates.sort()).toEqual(["conflict", "saved"]);
    expect(await saveMetaSettings({ ...fixture(), updatedAt: saved.updated_at })).toBe("conflict");
  });

  test("configured destination produces private payloads and readable match indicators", async () => {
    expect(await saveMetaSettings(fixture())).toBe("saved");
    expect(await enqueueMetaEvent(db, { workspaceId: owner.workspaceId, storeId: store, orderId: null, consent: true, payload: {
      event_name: "ViewContent", event_time: Math.floor(Date.now() / 1000), event_id: crypto.randomUUID(), action_source: "website",
      event_source_url: "https://shop.example/s/store/item", user_data: { external_id: ["a".repeat(64)] },
    } })).toBe("queued");
    const readable = await owner.client.from("tracking_events").select("match_signals").eq("store_id", store).throwOnError();
    expect(readable.data).toEqual([{ match_signals: ["external"] }]);
    expect((await owner.client.from("tracking_events").select("payload").eq("store_id", store)).error).toBeTruthy();
  });
  test("saved configuration drives an actual checkout Purchase with the browser deduplication identity", async () => {
    expect(await saveMetaSettings(fixture())).toBe("saved");
    await db.from("stores").update({ status: "live" }).eq("id", store).throwOnError();
    const product = (await db.from("products").insert({ workspace_id: owner.workspaceId, name: "Configured item", sale_price: 3500, stock: 2 })
      .select("id").single().throwOnError()).data!.id;
    await db.from("store_pages").insert({ workspace_id: owner.workspaceId, store_id: store, slug: "item", title: "Configured item",
      product_id: product, status: "published" }).throwOnError();
    await db.from("wilaya_fees").upsert({ workspace_id: owner.workspaceId, wilaya_code: 16, priced: true, home_fee: 500, stopdesk_fee: 300 }).throwOnError();
    const storeSlug = (await db.from("stores").select("slug").eq("id", store).single().throwOnError()).data!.slug;
    vi.stubEnv("APP_URL", "https://shop.example");
    vi.stubEnv("STORE_CHECKOUT_SIGNING_KEY", crypto.randomUUID());
    const post = (mode: "quote" | "submit", body: unknown, cookie = "") => handleCheckout(new Request("https://shop.example/api/store/order", {
      method: "POST", headers: { origin: "https://shop.example", "content-type": "application/json", "x-vercel-forwarded-for": "127.0.0.1", cookie },
      body: JSON.stringify(body),
    }), mode);
    const selected = { store: storeSlug, page: "item", requestId: crypto.randomUUID(), pieces: [null], offerId: null, wilaya: 16, delivery: "home" };
    const quote = await post("quote", selected);
    expect(quote.status).toBe(200);
    const quoted = await quote.json();
    const session = quote.headers.get("set-cookie")!.split(";")[0];
    const time = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 3000);
    try {
      const submitted = await post("submit", { ...selected, token: quoted.token, trap: "", consent: true, fields: {},
        name: "Synthetic config checkout", phone: "0551234567", commune: "Centre" }, session);
      expect(submitted.status).toBe(200);
      const response = await submitted.json();
      expect(response.tracking).toMatchObject({ datasetId: "123", eventName: "Purchase", valueDzd: 4000, consent: true });
      const purchase = await db.from("tracking_events").select("dataset_id,event_id,payload").eq("store_id", store).eq("event_name", "Purchase").single().throwOnError();
      expect(purchase.data).toMatchObject({ dataset_id: "123", event_id: response.tracking.eventId, payload: { custom_data: { currency: "DZD", value: 4000 } } });
      expect(JSON.stringify(purchase.data)).not.toContain("0551234567");
    } finally {
      time.mockRestore();
    }
  });
});

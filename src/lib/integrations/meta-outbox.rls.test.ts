import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { otherWorkspaceAdmin } from "./carrier-test-fixtures";
vi.mock("server-only", () => ({}));
vi.mock("./meta-capi", async importOriginal => ({
  ...await importOriginal<typeof import("./meta-capi")>(), sendMetaEvent: vi.fn(),
}));
import { sendMetaEvent } from "./meta-capi";
import { drainMetaEvents, enqueueMetaEvent } from "./meta-outbox";

const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;
describe.skipIf(!url || !service || !anon || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("Meta outbox with local Postgres", () => {
  let db: SupabaseClient<Database>;
  let owner: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  let foreign: typeof owner;
  let store: string;
  const config = (datasetId = "123") => vi.stubEnv("META_TRACKING_DESTINATIONS", JSON.stringify({
    [store]: { workspaceId: owner.workspaceId, storeId: store, datasetId, graphVersion: "v25.0",
      accessToken: "synthetic-only", enabled: true },
  }));
  const fixture = (age = 0) => ({
    workspaceId: owner.workspaceId, storeId: store, orderId: null, consent: true,
    payload: { event_id: crypto.randomUUID(), event_name: "ViewContent", action_source: "website",
      event_time: Math.floor(Date.now()/1000) - age, event_source_url: "https://example.invalid/product",
      user_data: {external_id: ["a".repeat(64)]} },
  });
  beforeAll(async () => {
    db = createClient<Database>(url!, service!, {auth:{persistSession:false}});
    owner = await otherWorkspaceAdmin(db,url!,anon!);
    foreign = await otherWorkspaceAdmin(db,url!,anon!);
    const insert = await db.from("stores").insert({workspace_id:owner.workspaceId, slug:"meta-"+crypto.randomUUID().slice(0,12),name:"Synthetic Meta store"}).select("id").single();
    expect(insert.error).toBeNull();
    store = insert.data!.id;
  });
  beforeEach(() => { config(); vi.stubEnv("VERCEL_ENV","production"); vi.mocked(sendMetaEvent).mockReset(); });
  afterEach(async () => {
    vi.unstubAllEnvs();
    expect((await db.from("tracking_events").delete().eq("workspace_id",owner.workspaceId)).error).toBeNull();
  });
  afterAll(async () => { if (foreign) await foreign.dispose(); if (owner) await owner.dispose(); });

  test("consent, immutable deduplication, concurrent claims and stale acknowledgement", async () => {
    const input = fixture();
    expect(await enqueueMetaEvent(db,{...input,consent:false})).toBe("skipped");
    expect((await db.from("tracking_events").select("id").eq("store_id",store)).data).toEqual([]);
    await Promise.all([enqueueMetaEvent(db,input),enqueueMetaEvent(db,input)]);
    const batches = await Promise.all([db.rpc("claim_meta_events",{p_workspace:owner.workspaceId}),db.rpc("claim_meta_events",{p_workspace:owner.workspaceId})]);
    for (const batch of batches) expect(batch.error).toBeNull();
    const claims = batches.flatMap(batch=>batch.data!);
    expect(claims).toHaveLength(1);
    const row = claims[0];
    expect(row.event_id).toBe(input.payload.event_id);
    expect((await db.rpc("finish_meta_event",{p_id:row.id,p_lease:crypto.randomUUID(),p_result:"sent"})).data).toBe(false);
    expect((await db.rpc("finish_meta_event",{p_id:row.id,p_lease:row.lease!,p_result:"sent"})).data).toBe(true);
    expect((await drainMetaEvents(db,owner.workspaceId)).claimed).toBe(0);
  });
  test("expires stale events, records transient failures, retains ID after a worker restart", async () => {
    await enqueueMetaEvent(db,fixture(8*86400));
    const input = fixture();
    await enqueueMetaEvent(db,input);
    vi.mocked(sendMetaEvent).mockResolvedValueOnce("retry").mockResolvedValueOnce("sent");
    expect(await drainMetaEvents(db,owner.workspaceId)).toMatchObject({claimed:1,retry:1});
    expect((await db.from("tracking_events").select("id").eq("store_id",store).eq("status","expired")).data).toHaveLength(1);
    expect((await drainMetaEvents(db,owner.workspaceId)).claimed).toBe(0);
    await db.from("tracking_events").update({next_attempt_at:new Date(0).toISOString()}).eq("store_id",store).eq("status","pending");
    expect((await drainMetaEvents(createClient<Database>(url!,service!),owner.workspaceId)).sent).toBe(1);
    expect(vi.mocked(sendMetaEvent).mock.calls.map(call=>call[1].payload)).toEqual([input.payload,input.payload]);
  });
  test("previews do not claim; changing the dataset suppresses previously queued data",async () => {
    await enqueueMetaEvent(db,fixture());
    vi.stubEnv("VERCEL_ENV","preview");
    expect((await drainMetaEvents(db,owner.workspaceId)).claimed).toBe(0);
    config("987"); vi.stubEnv("VERCEL_ENV","production");
    expect((await drainMetaEvents(db,owner.workspaceId)).skipped).toBe(1);
    expect(sendMetaEvent).not.toHaveBeenCalled();
  });
  test("only owning admins can see diagnostics; matching data and worker RPCs are private",async () => {
    await enqueueMetaEvent(db,fixture());
    expect((await owner.client.from("tracking_events").select("id,status").eq("store_id",store)).data).toHaveLength(1);
    expect((await foreign.client.from("tracking_events").select("id,status").eq("store_id",store)).data).toEqual([]);
    expect((await owner.client.from("tracking_events").select("payload")).error).toBeTruthy();
    expect((await owner.client.rpc("claim_meta_events")).error).toBeTruthy();
  });
});

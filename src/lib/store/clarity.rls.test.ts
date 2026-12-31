import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { otherWorkspaceAdmin } from "@/lib/integrations/carrier-test-fixtures";
const deps = vi.hoisted(() => ({ profile: vi.fn(), client: vi.fn() }));
vi.mock("@/lib/rbac", () => ({ requireAdminProfile: deps.profile }));
vi.mock("@/lib/supabase/server", () => ({ createClient: deps.client }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn(), unstable_cache: (f: unknown) => f }));
import { updateClarity } from "@/app/(app)/app/store/tracking/clarity-actions";
import { loadPublicClarity } from "./clarity";

const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;
describe.skipIf(!url || !service || !anon || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("store Clarity configuration on Postgres", () => {
  let db: SupabaseClient<Database>;
  let owner: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  let foreign: typeof owner;
  let agent: typeof owner;
  let store: string;
  let slug: string;
  const form = (id: string) => { const data = new FormData(); data.set("project", id); return data; };
  beforeAll(async () => {
    db = createClient<Database>(url!, service!, { auth: { persistSession: false } });
    owner = await otherWorkspaceAdmin(db, url!, anon!);
    foreign = await otherWorkspaceAdmin(db, url!, anon!);
    agent = await otherWorkspaceAdmin(db, url!, anon!);
    await db.from("profiles").update({ role: "confirmation_agent", workspace_id: owner.workspaceId }).eq("workspace_id", agent.workspaceId).throwOnError();
    slug = "clarity-" + crypto.randomUUID().slice(0, 8);
    store = (await db.from("stores").insert({ workspace_id: owner.workspaceId, slug, name: "Synthetic analytics", status: "live" }).select("id").single().throwOnError()).data!.id;
    deps.profile.mockResolvedValue({ workspaceId: owner.workspaceId, role: "admin" });
    deps.client.mockResolvedValue(owner.client);
  });
  afterAll(async () => { if (agent) await agent.dispose(); if (foreign) await foreign.dispose(); if (owner) await owner.dispose(); });
  test("saves through the session action and exposes only the published project's public ID", async () => {
    expect(await updateClarity(store, null, "", form("abc1234567"))).toBe("saved");
    expect(await loadPublicClarity(db, slug)).toBe("abc1234567");
    await db.from("stores").update({ status: "draft" }).eq("id", store).throwOnError();
    expect(await loadPublicClarity(db, slug)).toBeNull();
    await db.from("stores").update({ status: "live" }).eq("id", store).throwOnError();
    const audit = await owner.client.from("audit_log").select("new_row").eq("workspace_id", owner.workspaceId).eq("table_name", "store_analytics_configs").throwOnError();
    expect(audit.data).toHaveLength(1);
    expect(audit.data![0].new_row).toMatchObject({ clarity_project_id: "abc1234567" });
  });
  test("enforces admin and tenant boundaries in actions, table reads and table mutations", async () => {
    expect((await agent.client.from("store_analytics_configs").select("*")).data).toEqual([]);
    expect((await foreign.client.from("store_analytics_configs").select("*").eq("store_id", store)).data).toEqual([]);
    expect((await createClient<Database>(url!, anon!).from("store_analytics_configs").select("*")).error).toBeTruthy();
    expect((await agent.client.from("store_analytics_configs").update({ clarity_project_id: "changed123" }).eq("store_id", store).select("store_id")).data).toEqual([]);
    deps.profile.mockResolvedValueOnce({ workspaceId: foreign.workspaceId, role: "admin" });
    deps.client.mockResolvedValueOnce(foreign.client);
    expect(await updateClarity(store, null, "", form("changed123"))).toBe("unavailable");
    deps.profile.mockRejectedValueOnce(new Error("Forbidden"));
    await expect(updateClarity(store, null, "", form("changed123"))).rejects.toThrow("Forbidden");
    expect(await loadPublicClarity(db, slug)).toBe("abc1234567");
  });
  test("rejects injection and stale edits and allows one winner under concurrent save", async () => {
    expect(await updateClarity(store, null, "", form("https://evil.invalid"))).toBe("invalid");
    const row = (await owner.client.from("store_analytics_configs").select("updated_at").eq("store_id", store).single().throwOnError()).data!;
    const results = await Promise.all(["next12345", "other12345"].map(id => updateClarity(store, row.updated_at, "", form(id))));
    expect(results.sort()).toEqual(["conflict", "saved"]);
    expect(await updateClarity(store, row.updated_at, "", form("stale12345"))).toBe("conflict");
    const current = (await owner.client.from("store_analytics_configs").select("updated_at").eq("store_id", store).single().throwOnError()).data!;
    expect(await updateClarity(store, current.updated_at, "", form(""))).toBe("saved");
    expect(await loadPublicClarity(db, slug)).toBeNull();
  });
});

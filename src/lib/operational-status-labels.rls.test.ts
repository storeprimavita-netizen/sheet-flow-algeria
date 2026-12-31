import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { otherWorkspaceAdmin } from "@/lib/integrations/carrier-test-fixtures";
import { STATUS_KINDS } from "@/lib/statuses";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";

const url = process.env.LOCAL_SUPABASE_URL;
const key = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;
describe.skipIf(!url || !key || !anon || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("operational status label persistence", () => {
  let db: SupabaseClient<Database>;
  let owner: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  let foreign: typeof owner;
  let agent: typeof owner;
  beforeAll(async () => {
    db = createClient<Database>(url!, key!, { auth: { persistSession: false } });
    owner = await otherWorkspaceAdmin(db, url!, anon!);
    foreign = await otherWorkspaceAdmin(db, url!, anon!);
    agent = await otherWorkspaceAdmin(db, url!, anon!);
    expect((await db.from("profiles").update({ role: "confirmation_agent" }).eq("workspace_id", agent.workspaceId)).error).toBeNull();
  });
  afterAll(async () => {
    if (agent) await agent.dispose();
    if (foreign) await foreign.dispose();
    if (owner) await owner.dispose();
  });
  test("persists display overrides for every registered kind with localized group labels", async () => {
    for (const kind of Object.keys(STATUS_KINDS) as (keyof typeof STATUS_KINDS)[]) {
      expect(en.settings.statusLabels.kinds[kind]).toBeTruthy();
      expect(ar.settings.statusLabels.kinds[kind]).toBeTruthy();
      const status = Object.keys(STATUS_KINDS[kind])[0];
      const saved = await owner.client.from("status_label_overrides").insert({
        workspace_id: owner.workspaceId, kind, status_key: status, label_en: "Synthetic label",
      }).select("id,kind").single();
      expect(saved.error).toBeNull();
      expect(saved.data?.kind).toBe(kind);
      expect((await foreign.client.from("status_label_overrides").select("id").eq("id", saved.data!.id)).data).toEqual([]);
      expect((await agent.client.from("status_label_overrides").update({ label_en: "Wrong actor" }).eq("id", saved.data!.id).select("id")).data).toEqual([]);
    }
    expect((await agent.client.from("status_label_overrides").insert({
      workspace_id: agent.workspaceId, kind: "tracking", status_key: "pending", label_en: "Denied",
    })).error?.code).toBe("42501");
    expect((await owner.client.from("status_label_overrides").insert({
      workspace_id: owner.workspaceId, kind: "unknown_kind", status_key: "pending", label_en: "Denied",
    })).error?.code).toBe("23514");
  });
  test("accepts every remaining domain display key while refusing malformed identifiers", async () => {
    const keys = Object.keys(STATUS_KINDS.domain).filter(key => key !== "pending");
    const saved = await owner.client.from("status_label_overrides").insert(keys.map(status_key => ({
      workspace_id: owner.workspaceId, kind: "domain", status_key, label_en: "Synthetic domain label",
    }))).select("status_key");
    expect(saved.error).toBeNull();
    expect(saved.data?.map(row => row.status_key).sort()).toEqual(keys.sort());
    expect((await owner.client.from("status_label_overrides").insert({
      workspace_id: owner.workspaceId, kind: "domain", status_key: "bad key!", label_en: "Denied",
    })).error?.code).toBe("23514");
  });
});

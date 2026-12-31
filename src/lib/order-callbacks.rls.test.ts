import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { otherWorkspaceAdmin } from "@/lib/integrations/carrier-test-fixtures";
import { applyConfirmationSlice } from "@/app/(app)/app/sell/orders/_lib/order-query";
import { algiersDayBounds } from "@/app/(app)/app/sell/confirmation/_lib/callback";
import { getAttempts } from "@/app/(app)/app/sell/confirmation/actions";

const reader = vi.hoisted(() => ({ client: null as SupabaseClient<Database> | null, workspace: "" }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => reader.client }));
vi.mock("@/lib/rbac", () => ({ getProfile: async () => ({ role: "confirmation_agent", workspaceId: reader.workspace }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;
describe.skipIf(!url || !service || !anon || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("confirmation callbacks and slices (actual database)", () => {
  let db: SupabaseClient<Database>;
  let owner: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  let foreign: typeof owner;
  let agent: typeof owner;
  let delivery: typeof owner;
  let otherAgent: typeof owner;
  let otherAgentId: string;
  let userId: string;
  const future = () => new Date(Date.now() + 3_600_000).toISOString();
  beforeAll(async () => {
    db = createClient<Database>(url!, service!, { auth: { persistSession: false } });
    owner = await otherWorkspaceAdmin(db, url!, anon!);
    foreign = await otherWorkspaceAdmin(db, url!, anon!);
    agent = await otherWorkspaceAdmin(db, url!, anon!);
    delivery = await otherWorkspaceAdmin(db, url!, anon!);
    otherAgent = await otherWorkspaceAdmin(db, url!, anon!);
    const agentUser = await agent.client.auth.getUser();
    userId = agentUser.data.user!.id;
    expect((await db.from("profiles").update({ workspace_id: owner.workspaceId, role: "confirmation_agent" }).eq("user_id", userId)).error).toBeNull();
    const deliveryUser = await delivery.client.auth.getUser();
    expect((await db.from("profiles").update({ workspace_id: owner.workspaceId, role: "delivery_agent" }).eq("user_id", deliveryUser.data.user!.id)).error).toBeNull();
    otherAgentId = (await otherAgent.client.auth.getUser()).data.user!.id;
    expect((await db.from("profiles").update({ workspace_id: owner.workspaceId, role: "confirmation_agent" }).eq("user_id", otherAgentId)).error).toBeNull();
  });
  afterAll(async () => {
    // These member fixtures were moved into the owner's workspace. Delete its
    // orders before their auth identities, which have restrictive assignment FKs.
    if (owner) await owner.dispose();
    if (otherAgent) await otherAgent.dispose();
    if (delivery) await delivery.dispose();
    if (agent) await agent.dispose();
    if (foreign) await foreign.dispose();
  });
  async function order(patch: Partial<Database["public"]["Tables"]["orders"]["Insert"]> = {}) {
    const saved = await db.from("orders").insert({ workspace_id: owner.workspaceId, customer_name: "Synthetic callback", confirmation_comment: "Keep this note", confirmation_attempts: 3, ...patch }).select("*").single();
    expect(saved.error).toBeNull();
    return saved.data!;
  }
  async function callback(id: string, timestamp: string | null, client = agent.client) {
    return client.rpc("set_order_callback", { p_order_id: id, p_callback_at: timestamp! });
  }
  async function read(id: string) {
    return (await db.from("orders").select("*").eq("id", id).single().throwOnError()).data;
  }
  test("schedule, reschedule and explicit clear preserve assignment, note, statuses and dial count", async () => {
    const product = await db.from("products").insert({ workspace_id: owner.workspaceId, name: "Synthetic callback stock", stock: 10, sale_price: 1000 }).select("id,stock").single().throwOnError();
    const row = await order({ assigned_confirmation_agent: otherAgentId, product_id: product.data.id, sale_price: 1000, quantity: 1 });
    const movements = await db.from("stock_movements").select("id").eq("order_id", row.id).throwOnError();
    const at = future();
    expect((await callback(row.id, at)).error).toBeNull();
    const scheduled = await read(row.id);
    expect(Date.parse(scheduled.callback_at!)).toBe(Date.parse(at));
    expect(scheduled).toMatchObject({ confirmation_status: row.confirmation_status,
      delivery_status: row.delivery_status, confirmation_comment: row.confirmation_comment,
      confirmation_attempts: 3, assigned_confirmation_agent: otherAgentId });
    const later = new Date(Date.parse(at) + 60_000).toISOString();
    expect((await callback(row.id, later, owner.client)).error).toBeNull();
    expect(Date.parse((await read(row.id)).callback_at!)).toBe(Date.parse(later));
    expect((await callback(row.id, null)).error).toBeNull();
    expect((await read(row.id)).callback_at).toBeNull();
    expect((await db.from("products").select("stock").eq("id", product.data.id).single().throwOnError()).data.stock).toBe(10);
    expect((await db.from("stock_movements").select("id").eq("order_id", row.id).throwOnError()).data).toEqual(movements.data);
  });
  test("denies omitted, past, infinite, direct writes and other roles/workspaces", async () => {
    const row = await order();
    for (const client of [delivery.client, foreign.client, createClient<Database>(url!, anon!)]) {
      expect((await callback(row.id, future(), client)).error).toBeTruthy();
    }
    expect((await owner.client.rpc("set_order_callback", { p_order_id: row.id } as never)).error).toBeTruthy();
    for (const at of ["infinity", "-infinity", new Date(Date.now() - 1000).toISOString()]) expect((await callback(row.id, at)).error).toBeTruthy();
    for (const client of [owner.client, agent.client, db]) {
      expect((await client.from("orders").update({ callback_at: future() }).eq("id", row.id)).error).toBeTruthy();
    }
    expect((await owner.client.from("orders").insert({ workspace_id: owner.workspaceId, callback_at: future() })).error).toBeTruthy();
    expect((await read(row.id)).callback_at).toBeNull();
  });
  test("actionable outcomes retain callbacks; confirmation and cancellation through both APIs clear them", async () => {
    const row = await order();
    expect((await callback(row.id, future())).error).toBeNull();
    for (const status of ["no_answer", "closed_phone"] as const) {
      expect((await agent.client.rpc("transition_order_status", { p_order_id: row.id, p_confirmation_status: status })).error).toBeNull();
      expect((await read(row.id)).callback_at).toBeTruthy();
    }
    expect((await agent.client.rpc("transition_order_status", { p_order_id: row.id, p_confirmation_status: "confirmed" })).error).toBeNull();
    expect((await read(row.id)).callback_at).toBeNull();
    for (const preserve of [false, true]) {
      const next = await order();
      expect((await callback(next.id, future())).error).toBeNull();
      const args = { p_order_id: next.id, p_confirmation_status: "cancelled" as const, p_delivery_status: null!, p_confirmation_comment: preserve ? null! : "Cancel note", ...(preserve ? { p_preserve_confirmation_comment: true } : {}) };
      expect((await agent.client.rpc("transition_order_status", args)).error).toBeNull();
      expect((await read(next.id)).callback_at).toBeNull();
      expect((await owner.client.from("orders").update({ confirmation_status: "wait_for_confirmation" }).eq("id", next.id)).error).toBeNull();
      expect((await read(next.id)).callback_at).toBeNull();
    }
  });
  test("a concurrent closure cannot leave a callback on a closed order", async () => {
    const row = await order();
    const results = await Promise.all([
      callback(row.id, future()),
      owner.client.rpc("transition_order_status", { p_order_id: row.id, p_confirmation_status: "confirmed" }),
    ]);
    expect(results[1].error).toBeNull();
    expect(await read(row.id)).toMatchObject({ confirmation_status: "confirmed", callback_at: null });
    expect((await callback(row.id, future())).error).toBeTruthy();
  });
  test("a legacy ZR parcel excludes its actionable order from callback writes and the due slice", async () => {
    const row = await order();
    const at = future();
    expect((await callback(row.id, at)).error).toBeNull();
    expect((await db.from("zr_shipments").insert({ workspace_id: owner.workspaceId, order_id: row.id, parcel_id: crypto.randomUUID() })).error).toBeNull();
    expect((await callback(row.id, future())).error).toBeTruthy();
    const query = agent.client.from("orders").select("id,zr:zr_shipments(order_id)").eq("id", row.id);
    const result = await applyConfirmationSlice<typeof query>(query, "callbacks_due", new Date(Date.parse(at) + 1000));
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
  });
  test("attempt reader excludes imports and no-ops, labels system and unknown actors, and respects order RLS", async () => {
    const row = await order({ confirmation_status: "no_answer" });
    expect((await agent.client.rpc("transition_order_status", { p_order_id: row.id, p_confirmation_status: "closed_phone" })).error).toBeNull();
    expect((await agent.client.rpc("transition_order_status", { p_order_id: row.id, p_confirmation_status: "closed_phone" })).error).toBeNull();
    expect((await db.from("orders").update({ confirmation_status: "no_answer" }).eq("id", row.id)).error).toBeNull();
    expect((await agent.client.rpc("transition_order_status", { p_order_id: row.id, p_confirmation_status: "closed_phone" })).error).toBeNull();
    const recorded = await db.from("order_status_history").select("id,actor").eq("order_id", row.id).not("from_status", "is", null).order("id").throwOnError();
    expect(recorded.data).toHaveLength(3);
    expect((await db.from("profiles").update({ display_name: "Visible callback agent" }).eq("user_id", userId)).error).toBeNull();
    expect((await db.from("order_status_history").update({ actor: crypto.randomUUID() }).eq("id", recorded.data[2].id)).error).toBeNull();
    reader.client = agent.client; reader.workspace = owner.workspaceId;
    const result = await getAttempts(row.id);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("Timeline unavailable");
    expect(result.rows.map(item => item.actor)).toEqual(["member", "system", "unknown"]);
    expect(result.rows[0].name).toBe("Visible callback agent");
    expect(result.rows.map(item => item.status)).toEqual(["closed_phone", "no_answer", "closed_phone"]);
    expect(result.more).toBe(false);
    reader.client = foreign.client; reader.workspace = foreign.workspaceId;
    expect(await getAttempts(row.id)).toEqual({ ok: false });
  });
  test("due slice applies eligibility, instant and deterministic order before limiting", async () => {
    const clock = new Date(Date.now() + 120_000);
    const before = await order();
    const equal = await order();
    const after = await order();
    const unset = await order();
    expect((await callback(before.id, new Date(clock.getTime() - 1000).toISOString())).error).toBeNull();
    expect((await callback(equal.id, clock.toISOString())).error).toBeNull();
    expect((await callback(after.id, new Date(clock.getTime() + 1000).toISOString())).error).toBeNull();
    const dueQuery = agent.client.from("orders").select("id,callback_at,zr:zr_shipments(order_id)").eq("workspace_id", owner.workspaceId).in("id", [before.id, equal.id, after.id, unset.id]);
    const rows = await applyConfirmationSlice<typeof dueQuery>(dueQuery, "callbacks_due", clock)
      .order("callback_at").order("id").limit(2);
    expect(rows.error).toBeNull();
    expect(rows.data?.map(row => row.id)).toEqual([before.id, equal.id]);
    const foreignQuery = foreign.client.from("orders").select("id,zr:zr_shipments(order_id)").eq("workspace_id", owner.workspaceId);
    expect((await applyConfirmationSlice<typeof foreignQuery>(foreignQuery, "callbacks_due", clock)).data).toEqual([]);
  });
  test("today confirmed uses real transitions inside the Algiers day and never duplicates parents", async () => {
    const now = new Date("2026-12-29T23:30:00Z");
    const bounds = algiersDayBounds(now);
    const fixtures: { id: string; at: string; expected: boolean }[] = [];
    for (const [at, expected] of [[new Date(Date.parse(bounds.start) - 1).toISOString(), false], [bounds.start, true], [new Date(Date.parse(bounds.end) - 1).toISOString(), true], [bounds.end, false]] as const) {
      const row = await order();
      expect((await owner.client.from("orders").update({ confirmation_status: "confirmed" }).eq("id", row.id)).error).toBeNull();
      expect((await db.from("order_status_history").update({ created_at: at }).eq("order_id", row.id).eq("to_status", "confirmed").not("from_status", "is", null)).error).toBeNull();
      fixtures.push({ id: row.id, at, expected });
    }
    const initial = await order({ confirmation_status: "confirmed" });
    const ids = [...fixtures.map(row => row.id), initial.id];
    const todayQuery = owner.client.from("orders").select("id,confirmed_history:order_status_history()").in("id", ids);
    const rows = await applyConfirmationSlice<typeof todayQuery>(todayQuery, "confirmed_today", now);
    expect(rows.error).toBeNull();
    expect(rows.data?.map(row => row.id).sort()).toEqual(fixtures.filter(row => row.expected).map(row => row.id).sort());
    const row = fixtures.find(row => row.expected)!;
    expect((await owner.client.from("orders").update({ confirmation_status: "no_answer" }).eq("id", row.id)).error).toBeNull();
    expect((await owner.client.from("orders").update({ confirmation_status: "confirmed" }).eq("id", row.id)).error).toBeNull();
    expect((await db.from("order_status_history").update({ created_at: row.at }).eq("order_id", row.id).eq("to_status", "confirmed").not("from_status", "is", null)).error).toBeNull();
    const repeatedQuery = owner.client.from("orders").select("id,confirmed_history:order_status_history()").eq("id", row.id);
    const repeated = await applyConfirmationSlice<typeof repeatedQuery>(repeatedQuery, "confirmed_today", now);
    expect(repeated.error).toBeNull();
    expect(repeated.data).toHaveLength(1);
  });
  test("callback reminders use due eligibility, scoped recipients, exact schedule identity and preferences", async () => {
    const mine = await order({ assigned_confirmation_agent: userId });
    const theirs = await order({ assigned_confirmation_agent: otherAgentId });
    const unassigned = await order();
    const cleared = await order({ assigned_confirmation_agent: userId });
    const foreignOrder = await order({ workspace_id: foreign.workspaceId });
    const at = new Date(Date.now() + 1500).toISOString();
    for (const row of [mine, theirs, unassigned, cleared]) expect((await callback(row.id, at, owner.client)).error).toBeNull();
    expect((await callback(foreignOrder.id, at, foreign.client)).error).toBeNull();
    expect((await callback(cleared.id, null)).error).toBeNull();
    const notes = () => db.from("notifications").select("user_id,event_key,data").eq("workspace_id", owner.workspaceId).eq("data->>kind", "callbackDue").order("event_key").throwOnError();
    expect((await agent.client.rpc("refresh_my_notifications")).error).toBeNull();
    expect((await notes()).data).toHaveLength(0);
    await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(at) - Date.now() + 60)));
    expect((await agent.client.rpc("refresh_my_notifications")).error).toBeNull();
    expect((await agent.client.rpc("refresh_my_notifications")).error).toBeNull();
    expect((await notes()).data).toMatchObject([{ user_id: userId, data: { kind: "callbackDue", orderId: mine.id } }]);
    const firstKey = (await notes()).data[0].event_key;
    // A member's refresh has not fanned out to the other assigned member.
    expect((await db.rpc("refresh_team_notifications", { p_workspace: owner.workspaceId })).error).toBeNull();
    expect((await notes()).data).toHaveLength(2);
    const next = new Date(Date.now() + 700).toISOString();
    expect((await callback(mine.id, next)).error).toBeNull();
    expect((await agent.client.rpc("refresh_my_notifications")).error).toBeNull();
    expect((await notes()).data).toHaveLength(2);
    await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(next) - Date.now() + 60)));
    expect((await agent.client.rpc("refresh_my_notifications")).error).toBeNull();
    const rescheduled = (await notes()).data.filter(row => row.user_id === userId);
    expect(rescheduled).toHaveLength(2);
    expect(rescheduled.map(row => row.event_key)).toContain(firstKey);
    expect(new Set(rescheduled.map(row => row.event_key)).size).toBe(2);
    expect((await callback(mine.id, null)).error).toBeNull();
    expect((await agent.client.from("notification_prefs").insert({ workspace_id: owner.workspaceId, user_id: userId, kind: "callbackDue", in_app: false, telegram: false })).error).toBeNull();
    const disabled = await order({ assigned_confirmation_agent: userId });
    const disabledAt = new Date(Date.now() + 400).toISOString();
    expect((await callback(disabled.id, disabledAt)).error).toBeNull();
    await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(disabledAt) - Date.now() + 50)));
    expect((await agent.client.rpc("refresh_my_notifications")).error).toBeNull();
    expect((await notes()).data).toHaveLength(3);
  });
});

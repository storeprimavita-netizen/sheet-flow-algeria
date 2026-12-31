import { describe, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { notificationResourceVisible } from "./notification-resource";

const workspace = crypto.randomUUID(), recipient = crypto.randomUUID(), resource = crypto.randomUUID();
const now = Date.parse("2026-12-02T10:00:00.000Z");
const base = { workspace, recipient, role: "confirmation_agent" as const, eventKey: "", now };
function database(rows: Record<string, unknown>, failure = false) {
  const scopes: [string, string, unknown][] = [];
  return { scopes, db: { from: (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "limit", "maybeSingle"]) chain[method] = () => chain;
    chain.eq = (key: string, value: unknown) => { scopes.push([table, key, value]); return chain; };
    chain.throwOnError = async () => { if (failure) throw Error("database unavailable"); return { data: rows[table] ?? null }; };
    return chain;
  } } as unknown as SupabaseClient<Database> };
}
describe("queued notification resource revalidation", () => {
  test("cancels reassigned or deleted tasks and preserves the creator admin's legitimate notice", async () => {
    const fixture = database({ tasks: { owner: crypto.randomUUID(), created_by: recipient, status: "todo", due_date: null } });
    expect(await notificationResourceVisible(fixture.db, { kind: "taskAssigned", taskId: resource }, base)).toBe(false);
    expect(await notificationResourceVisible(fixture.db, { kind: "taskComment", taskId: resource }, base)).toBe(false);
    expect(await notificationResourceVisible(fixture.db, { kind: "taskComment", taskId: resource }, { ...base, role: "admin" })).toBe(true);
    expect(await notificationResourceVisible(database({}).db, { kind: "taskComment", taskId: resource }, base)).toBe(false);
    expect(fixture.scopes).toContainEqual(["tasks", "workspace_id", workspace]);
  });
  test("rechecks Algiers due dates and completed task status", async () => {
    const event = { kind: "taskDue" as const, taskId: resource };
    for (const [date, status, expected] of [["2026-12-03", "todo", true], ["2026-12-03", "done", false], ["2026-12-02", "todo", false]] as const) {
      expect(await notificationResourceVisible(database({ tasks: { owner: recipient, created_by: null, status, due_date: date } }).db,
        event, { ...base, eventKey: `task-due:${resource}:2026-12-03`, now: Date.parse("2026-12-02T23:30:00Z") })).toBe(expected);
    }
    expect(await notificationResourceVisible(database({ tasks: { owner: recipient, created_by: null, status: "todo", due_date: "2026-12-01" } }).db,
      { kind: "taskOverdue", taskId: resource }, { ...base, eventKey: `task-due:${resource}:2026-12-01` })).toBe(false);
  });
  test("cancels removed meeting attendees and rescheduled reminders", async () => {
    const scheduled = "2026-12-02T10:30:00.000Z";
    const event = { kind: "meetingHour" as const, meetingId: resource };
    const context = { ...base, eventKey: `meeting-hour:${resource}:${scheduled}` };
    const meeting = { attendees: [recipient], status: "planned", scheduled_at: scheduled };
    expect(await notificationResourceVisible(database({ meetings: meeting }).db, event, context)).toBe(true);
    expect(await notificationResourceVisible(database({ meetings: { ...meeting, attendees: [] } }).db, event, context)).toBe(false);
    expect(await notificationResourceVisible(database({ meetings: { ...meeting, scheduled_at: "2026-12-02T10:40:00Z" } }).db, event, context)).toBe(false);
    expect(await notificationResourceVisible(database({ meetings: { ...meeting, status: "cancelled" } }).db, event, context)).toBe(false);
  });
  test("suppresses objectives-missing reminders once an objective exists", async () => {
    const scheduled = "2026-12-02T10:30:00.000Z";
    const event = { kind: "objectivesMissing" as const, meetingId: resource };
    const rows = { meetings: { attendees: [recipient], status: "planned", scheduled_at: scheduled }, meeting_objectives: [] as unknown[] };
    const context = { ...base, eventKey: `meeting-objectives:${resource}:${scheduled}` };
    expect(await notificationResourceVisible(database(rows).db, event, context)).toBe(true);
    expect(await notificationResourceVisible(database({ ...rows, meeting_objectives: [{ id: "saved" }] }).db, event, context)).toBe(false);
  });
  test("rechecks callback assignment, due time, eligibility and recorded schedule identity", async () => {
    const callback = "2026-12-02T09:30:00.123456+00:00";
    const epoch = String(Date.parse("2026-12-02T09:30:00Z") / 1000) + ".123456";
    const order = { assigned_confirmation_agent: recipient, confirmation_status: "no_answer", delivery_status: "wait_for_deposit", callback_at: callback };
    const event = { kind: "callbackDue" as const, orderId: resource };
    const context = { ...base, eventKey: `callback-due:${resource}:${epoch}` };
    expect(await notificationResourceVisible(database({ orders: order, zr_shipments: [] }).db, event, context)).toBe(true);
    for (const patch of [{ assigned_confirmation_agent: crypto.randomUUID() }, { confirmation_status: "confirmed" }, { delivery_status: "in_transit" }, { callback_at: null }, { callback_at: "2026-12-02T09:30:00.123457+00:00" }, { callback_at: "2026-12-02T11:00:00Z" }]) {
      expect(await notificationResourceVisible(database({ orders: { ...order, ...patch }, zr_shipments: [] }).db, event, context)).toBe(false);
    }
    expect(await notificationResourceVisible(database({ orders: order, zr_shipments: [{ order_id: resource }] }).db, event, context)).toBe(false);
  });
  test("does not send confirmation assignment notices to delivery agents and propagates unavailable checks safely", async () => {
    const event = { kind: "orderAssigned" as const, orderId: resource };
    expect(await notificationResourceVisible(database({}).db, event, { ...base, role: "delivery_agent" })).toBe(false);
    await expect(notificationResourceVisible(database({}, true).db, { kind: "taskComment", taskId: resource }, base)).rejects.toThrow("database unavailable");
  });
});

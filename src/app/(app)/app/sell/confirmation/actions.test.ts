import { beforeEach, describe, expect, test, vi } from "vitest";
import { getAttempts, saveCallbackForm, setCallback } from "./actions";

const state = vi.hoisted(() => ({ role: "confirmation_agent" as string | null, rpc: vi.fn(), from: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/rbac", () => ({ getProfile: async () => state.role ? { role: state.role, workspaceId: "workspace" } : null }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: state.rpc, from: state.from }) }));
vi.mock("next/cache", () => ({ revalidatePath: state.refresh }));
const id = "11111111-1111-4111-8111-111111111111";

beforeEach(() => { state.role = "confirmation_agent"; state.rpc.mockReset().mockResolvedValue({ error: null }); state.from.mockReset(); state.refresh.mockReset(); });
describe("callback actions", () => {
  test("denies missing/other role before any database access", async () => {
    for (const role of [null, "delivery_agent"]) {
      state.role = role;
      expect(await setCallback({ orderId: id, operation: "clear" })).toBe("unavailable");
      expect(await getAttempts(id)).toEqual({ ok: false });
    }
    expect(state.rpc).not.toHaveBeenCalled();
    expect(state.from).not.toHaveBeenCalled();
  });
  test("rejects malformed, stale and incomplete schedules without writes", async () => {
    for (const raw of [null, { orderId: id }, { orderId: "bad", operation: "clear" }, { orderId: id, operation: "schedule", date: "2026-02-31", time: "10:00" }, { orderId: id, operation: "schedule", date: "2000-01-01", time: "10:00" }]) expect(await setCallback(raw)).toBe("invalid");
    expect(state.rpc).not.toHaveBeenCalled();
  });
  test("clear is explicit null and schedule uses the validated Algiers instant", async () => {
    expect(await setCallback({ orderId: id, operation: "clear" })).toBe("saved");
    expect(state.rpc).toHaveBeenLastCalledWith("set_order_callback", { p_order_id: id, p_callback_at: null });
    expect(await setCallback({ orderId: id, operation: "schedule", date: "2099-01-02", time: "00:30" })).toBe("saved");
    expect(state.rpc).toHaveBeenLastCalledWith("set_order_callback", { p_order_id: id, p_callback_at: "2099-01-01T23:30:00.000Z" });
    expect(state.refresh).toHaveBeenCalledWith(`/app/sell/orders/${id}`);
  });
  test("database and transport errors are sanitized and never refresh success", async () => {
    state.rpc.mockResolvedValueOnce({ error: { message: "sensitive internal" } }).mockRejectedValueOnce(new Error("transport"));
    expect(await setCallback({ orderId: id, operation: "clear" })).toBe("unavailable");
    expect(await setCallback({ orderId: id, operation: "clear" })).toBe("unavailable");
    expect(state.refresh).not.toHaveBeenCalled();
  });
  test("form adapter requires an explicit operation and never treats missing values as clear", async () => {
    const form = new FormData();
    expect(await saveCallbackForm(id, "", form)).toBe("invalid");
    form.set("operation", "clear");
    expect(await saveCallbackForm(id, "", form)).toBe("saved");
  });
  test("foreign or hidden order prevents timeline and actor queries", async () => {
    const q = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }) };
    q.select.mockReturnValue(q); q.eq.mockReturnValue(q); state.from.mockReturnValue(q);
    expect(await getAttempts(id)).toEqual({ ok: false });
    expect(state.from).toHaveBeenCalledExactlyOnceWith("orders");
    expect(q.eq).toHaveBeenCalledWith("workspace_id", "workspace");
  });
});

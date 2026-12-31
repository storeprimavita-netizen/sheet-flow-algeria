import { beforeEach, describe, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ admin: vi.fn(), client: vi.fn(), from: vi.fn() }));
vi.mock("@/app/(app)/app/store/_lib/data", () => ({ requireStoreAdmin: mocks.admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));
vi.mock("next/navigation", () => ({ notFound: () => { throw Error("NOT_FOUND"); } }));
import { getCheckoutSessions } from "./data";
import { getProtectionData } from "../settings/protection/data";
const workspace = crypto.randomUUID(), store = crypto.randomUUID(), foreign = crypto.randomUUID(), actor = crypto.randomUUID();
type Call = [string, ...unknown[]];
let calls: Call[] = [], stores: { id: string; name: string; settings?: unknown }[] = [], sessions: unknown[] = [], blocks: unknown[] = [];
function from(table: string) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order", "range", "in", "maybeSingle"]) chain[method] = (...args: unknown[]) => { calls.push([table + "." + method, ...args]); return chain; };
  chain.then = (resolve: (value: unknown) => void) => resolve({ error: null, data: table === "stores" ? stores : table === "checkout_sessions" ? sessions
    : table === "store_ip_blocks" ? blocks : table === "profiles" ? [{ user_id: actor, display_name: "Local admin" }] : null });
  return chain;
}
describe("private checkout and protection data boundaries", () => {
  beforeEach(() => {
    calls = []; stores = [{ id: store, name: "Own store" }]; sessions = []; blocks = [];
    mocks.admin.mockReset().mockResolvedValue({ workspaceId: workspace });
    mocks.from.mockReset().mockImplementation(from);
    mocks.client.mockReset().mockResolvedValue({ from: mocks.from });
  });
  test("denies non-admin access before either data helper opens a database client", async () => {
    mocks.admin.mockRejectedValue(Error("NOT_FOUND"));
    await expect(getCheckoutSessions({})).rejects.toThrow("NOT_FOUND");
    await expect(getProtectionData({})).rejects.toThrow("NOT_FOUND");
    expect(mocks.client).not.toHaveBeenCalled();
  });
  test("rejects malformed store, page and checkout-state parameters", async () => {
    for (const value of [{ store: "bad" }, { page: "-1" }, { page: "999999" }, { store: [store] }]) {
      await expect(getCheckoutSessions(value)).rejects.toThrow("NOT_FOUND");
      await expect(getProtectionData(value)).rejects.toThrow("NOT_FOUND");
    }
    await expect(getCheckoutSessions({ status: "unknown" })).rejects.toThrow("NOT_FOUND");
    expect(mocks.client).not.toHaveBeenCalled();
  });
  test("rejects another store identifier before querying any private resource", async () => {
    for (const read of [getCheckoutSessions, getProtectionData]) {
      mocks.from.mockClear();
      await expect(read({ store: foreign })).rejects.toThrow("NOT_FOUND");
      expect(mocks.from).toHaveBeenCalledExactlyOnceWith("stores");
    }
    expect(calls).toContainEqual(["stores.eq", "workspace_id", workspace]);
  });
  test("uses explicit diagnostic columns, scoped pagination and validated snapshots", async () => {
    sessions = Array.from({ length: 51 }, (_, id) => ({ id: String(id), buyer: { name: "Synthetic", phone: "0551234567", wilaya: 16 },
      quote: { merchandise: 3500, deliveryFee: 500, total: 4000, lines: [{ label: "Item", quantity: 1 }] } }));
    const result = await getCheckoutSessions({ page: "2", status: "open" });
    expect(result.rows).toHaveLength(50); expect(result.hasMore).toBe(true);
    expect(calls).toContainEqual(["checkout_sessions.eq", "workspace_id", workspace]);
    expect(calls).toContainEqual(["checkout_sessions.eq", "store_id", store]);
    expect(calls).toContainEqual(["checkout_sessions.eq", "status", "open"]);
    expect(calls).toContainEqual(["checkout_sessions.range", 50, 100]);
    const projection = calls.find(call => call[0] === "checkout_sessions.select")![1];
    expect(projection).not.toContain("request_digest"); expect(projection).not.toBe("*");
    sessions = [{ buyer: { phone: "partial" }, quote: {} }];
    await expect(getCheckoutSessions({})).rejects.toThrow("Checkout snapshot unavailable");
  });
  test("scopes configuration, block history and actor names and distinguishes expiry and release", async () => {
    blocks = [{ id: "active", ip: "203.0.113.1", source: "manual", blocked_by: actor, expires_at: null, released_at: null },
      { id: "expired", ip: "203.0.113.2", source: "automatic", expires_at: "2000-01-01T00:00:00Z", released_at: null },
      { id: "released", ip: "203.0.113.3", source: "manual", expires_at: null, released_at: "2000-01-01T00:00:00Z" },
      { id: "autoExpired", ip: "203.0.113.4", source: "automatic", expires_at: "2000-01-01T00:00:00Z", released_at: "2000-01-01T00:00:00Z" },
      { id: "earlyRelease", ip: "203.0.113.5", source: "manual", expires_at: "2000-01-02T00:00:00Z", released_at: "2000-01-01T00:00:00Z" }];
    const result = await getProtectionData({ page: "2" });
    expect(result.rows.map(row => row.state)).toEqual(["active", "expired", "released", "expired", "released"]);
    expect(result.rows[0].actorName).toBe("Local admin");
    for (const table of ["store_protection_settings", "store_ip_blocks"]) {
      expect(calls).toContainEqual([table + ".eq", "workspace_id", workspace]);
      expect(calls).toContainEqual([table + ".eq", "store_id", store]);
    }
    expect(calls).toContainEqual(["profiles.select", "user_id,display_name"]);
    expect(calls).toContainEqual(["profiles.eq", "workspace_id", workspace]);
    expect(calls).toContainEqual(["store_ip_blocks.range", 50, 100]);
  });
  test("returns an actionable empty-store state without private queries", async () => {
    stores = [];
    expect(await getCheckoutSessions({})).toMatchObject({ store: null, rows: [], hasMore: false });
    expect(await getProtectionData({})).toMatchObject({ store: null, settings: null, rows: [], hasMore: false });
    expect(mocks.from.mock.calls.every(call => call[0] === "stores")).toBe(true);
  });
  test("warns for missing or malformed contact without blocking valid protection data", async () => {
    for (const [settings, ready] of [[{}, false], [{ whatsapp: "javascript:alert(1)" }, false], [{ whatsapp: "213550000000" }, true], [{ whatsapp: "" }, false]] as const) {
      stores = [{ id: store, name: "Own store", settings }];
      expect((await getProtectionData({})).contactReady).toBe(ready);
    }
  });
});

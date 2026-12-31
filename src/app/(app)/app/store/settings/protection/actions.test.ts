import { beforeEach, describe, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ admin: vi.fn(), client: vi.fn(), from: vi.fn(), rpc: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/rbac", () => ({ requireAdminProfile: mocks.admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
import { protectionAction } from "./actions";
const workspace = crypto.randomUUID(), store = crypto.randomUUID(), id = crypto.randomUUID();
let ownStore = true, ownBlock = true;
let scopes: [string, string, unknown][] = [];
const block = { action: "block", store, ip: "203.0.113.7", seconds: 3600, reason: "Synthetic test" };
const settings = { action: "settings", store, enabled: true, limit: 3, window: 10, seconds: 3600, expected: null };
describe("protection server action authorization", () => {
  beforeEach(() => {
    ownStore = true; ownBlock = true; scopes = [];
    mocks.admin.mockReset().mockResolvedValue({ workspaceId: workspace });
    mocks.rpc.mockReset().mockResolvedValue({ data: true, error: null });
    mocks.revalidate.mockReset();
    mocks.from.mockReset().mockImplementation((table: string) => {
      const chain = { select: () => chain, eq: (key: string, value: unknown) => { scopes.push([table, key, value]); return chain; },
        maybeSingle: async () => ({ data: (table === "stores" ? ownStore : ownBlock) ? { id: table === "stores" ? store : id } : null, error: null }) };
      return chain;
    });
    mocks.client.mockReset().mockResolvedValue({ from: mocks.from, rpc: mocks.rpc });
  });
  test("requires an active administrator before parsing or database access", async () => {
    mocks.admin.mockRejectedValue(Error("Forbidden"));
    for (const value of [settings, block, { action: "unblock", store, id }]) await expect(protectionAction(value)).rejects.toThrow("Forbidden");
    expect(mocks.client).not.toHaveBeenCalled();
  });
  test("rejects forged ownership, invalid IP/ranges and out-of-bounds settings before database access", async () => {
    for (const value of [{ ...block, workspaceId: workspace }, { ...block, ip: "203.0.113.0/24" }, { ...block, ip: "example.com" },
      { ...block, reason: "hidden\ntext" }, { ...settings, limit: 0 }, { ...settings, limit: 1001 }, { ...settings, window: 10081 }, { ...settings, seconds: 59 }, { ...settings, expected: "bad" }]) {
      expect(await protectionAction(value)).toBe("invalid");
    }
    expect(mocks.client).not.toHaveBeenCalled();
  });
  test("refuses a foreign store and nested foreign block before mutation", async () => {
    ownStore = false;
    expect(await protectionAction(block)).toBe("invalid");
    ownStore = true; ownBlock = false;
    expect(await protectionAction({ action: "unblock", store, id })).toBe("invalid");
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(scopes).toContainEqual(["stores", "workspace_id", workspace]);
    expect(scopes).toContainEqual(["store_ip_blocks", "workspace_id", workspace]);
    expect(scopes).toContainEqual(["store_ip_blocks", "store_id", store]);
    expect(scopes).toContainEqual(["store_ip_blocks", "id", id]);
  });
  test("passes only validated settings and the expected saved version to the session RPC", async () => {
    expect(await protectionAction(settings)).toBe("saved");
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("save_store_protection", { p_store: store, p_enabled: true, p_distinct_phone_limit: 3,
      p_window_minutes: 10, p_block_seconds: 3600, p_expected: null });
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/store/checkouts");
  });
  test("records explicit indefinite duration and scopes unblock without a public bypass option", async () => {
    expect(await protectionAction({ ...block, seconds: null })).toBe("saved");
    expect(mocks.rpc).toHaveBeenCalledWith("block_store_ip", { p_store: store, p_ip: block.ip, p_reason: block.reason, p_expires_at: null });
    expect(await protectionAction({ action: "unblock", store, id })).toBe("saved");
    expect(mocks.rpc).toHaveBeenCalledWith("unblock_store_ip", { p_store: store, p_block: id });
    expect(await protectionAction({ ...block, bypass: true })).toBe("invalid");
  });
  test("returns a conflict for stale state and sanitized errors without success revalidation", async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    expect(await protectionAction(settings)).toBe("conflict");
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "sensitive backend diagnostic" } });
    expect(await protectionAction(block)).toBe("unavailable");
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});

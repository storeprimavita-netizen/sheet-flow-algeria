import { beforeEach, afterEach, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ profile: vi.fn(), admin: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/rbac", () => ({ requireAdminProfile: mocks.profile }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.admin }));
import { credentialsForOrder, saveStoreCourierCredentials } from "./store-courier-config";
import { sealCourierCredentials } from "./courier-credentials";

const storeA = "10000000-0000-4000-8000-000000000001";
const storeB = "10000000-0000-4000-8000-000000000002";
const orderA = "20000000-0000-4000-8000-000000000001";
const writes: unknown[] = [];
const filters: Record<string, Record<string, string>> = {};
let stored: { ciphertext: string; key_version: string } | null;
beforeEach(() => {
  vi.clearAllMocks(); writes.length = 0;
  vi.stubEnv("COURIER_ENCRYPTION_ACTIVE_VERSION", "V1");
  vi.stubEnv("COURIER_ENCRYPTION_KEY_V1", "ab".repeat(32));
  mocks.profile.mockResolvedValue({ role: "admin", workspaceId: "workspace-a" });
  mocks.admin.mockResolvedValue({ from: mocks.from });
  stored = null;
  mocks.from.mockImplementation((table: string) => {
    const where: Record<string, string> = {}; filters[table] = where;
    const chain = {
      select: () => chain,
      eq: (key: string, value: string) => { where[key] = value; return chain; },
      upsert: async (value: unknown) => { writes.push(value); return { error: null }; },
      single: async () => {
        const scoped = where.workspace_id === "workspace-a";
        if (table === "stores") return { data: scoped && where.id === storeA ? { id: storeA } : null, error: null };
        if (table === "orders") return { data: scoped && where.id === orderA ? { store_id: storeA } : null, error: null };
        return { data: scoped && where.store_id === storeA ? stored : null, error: null };
      },
    }; return chain;
  });
});
afterEach(() => vi.unstubAllEnvs());

test("unauthorized callers cannot reach the privileged client", async () => {
  mocks.profile.mockRejectedValue(new Error("Forbidden"));
  await expect(saveStoreCourierCredentials({ storeId: storeA, courier: "sandbox", credentials: {} })).rejects.toThrow("Forbidden");
  await expect(credentialsForOrder(orderA, "sandbox")).rejects.toThrow("Forbidden");
  expect(mocks.admin).not.toHaveBeenCalled();
});

test("altered store identifiers cannot write credentials outside the resolved scope", async () => {
  await expect(saveStoreCourierCredentials({ storeId: storeB, courier: "yalidine", credentials: { token: "synthetic" } })).rejects.toThrow("not found");
  expect(writes).toHaveLength(0);
  expect(filters.stores.workspace_id).toBe("workspace-a");
});

test("save returns no secrets and persists ciphertext only", async () => {
  const log = vi.spyOn(console, "log");
  try {
    const result = await saveStoreCourierCredentials({ storeId: storeA, courier: "yalidine", credentials: { token: "synthetic-private-token" } });
    expect(result).toBeUndefined();
    expect(writes).toHaveLength(1);
    expect(JSON.stringify(writes)).not.toContain("synthetic-private-token");
    expect(log).not.toHaveBeenCalled();
  } finally { log.mockRestore(); }
});

test("lookup derives the store from the owned order and rejects swapped ciphertext", async () => {
  stored = { ciphertext: sealCourierCredentials({ token: "synthetic" }, `workspace-a/${storeA}/yalidine`, "V1"), key_version: "V1" };
  expect(await credentialsForOrder(orderA, "yalidine")).toEqual({ token: "synthetic" });
  expect(filters.store_courier_credentials.store_id).toBe(storeA);
  await expect(credentialsForOrder(storeB, "yalidine")).rejects.toThrow("ownership");
  stored = { ciphertext: sealCourierCredentials({ token: "other" }, `workspace-a/${storeB}/yalidine`, "V1"), key_version: "V1" };
  await expect(credentialsForOrder(orderA, "yalidine")).rejects.toThrow();
});

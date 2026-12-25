import { afterEach, beforeEach, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ guard: vi.fn(), admin: vi.fn(), session: vi.fn() }));
vi.mock("@/lib/rbac", () => ({ requireAdminProfile: mocks.guard }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import {
  createDZShipSandboxShipment, recoverDZShipSandboxDispatch, requestDZShipReconciliation,
  refreshDZShipSandboxShipment, getDZShipSandboxLabel, cancelDZShipSandboxShipment,
} from "./actions";
const id = "10000000-0000-4000-8000-000000000001";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.guard.mockRejectedValue(new Error("Forbidden"));
});
afterEach(() => vi.unstubAllEnvs());

test("creation, recovery and manual escalation require an admin before privileged database access", async () => {
  await expect(createDZShipSandboxShipment({ orderId: id })).rejects.toThrow("Forbidden");
  await expect(recoverDZShipSandboxDispatch(id)).rejects.toThrow("Forbidden");
  await expect(requestDZShipReconciliation({ orderId: id, reason: "missing_response" })).rejects.toThrow("Forbidden");
  expect(mocks.admin).not.toHaveBeenCalled();
  expect(mocks.session).not.toHaveBeenCalled();
});

test("tracking, private labels and cancellation deny unauthorized resource identifiers", async () => {
  expect((await refreshDZShipSandboxShipment(id)).ok).toBe(false);
  expect((await getDZShipSandboxLabel(id)).ok).toBe(false);
  expect((await cancelDZShipSandboxShipment(id)).ok).toBe(false);
  expect(mocks.admin).not.toHaveBeenCalled();
});

test("production cannot operate sandbox shipments even for an authorized admin", async () => {
  vi.stubEnv("NODE_ENV", "production");
  mocks.guard.mockResolvedValue({ role: "admin", workspaceId: "workspace-a" });
  expect((await createDZShipSandboxShipment({ orderId: id })).ok).toBe(false);
  expect((await recoverDZShipSandboxDispatch(id)).ok).toBe(false);
  expect((await refreshDZShipSandboxShipment(id)).ok).toBe(false);
  expect((await getDZShipSandboxLabel(id)).ok).toBe(false);
  expect((await cancelDZShipSandboxShipment(id)).ok).toBe(false);
  expect(mocks.admin).not.toHaveBeenCalled();
});

import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ profile: vi.fn(), client: vi.fn(), rpc: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/rbac", () => ({ getProfile: mocks.profile }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.refresh }));
import { queueEventRetry } from "./actions";

const input = { id: "9a170bb2-cfbc-46be-8548-8cd766f609a2", updatedAt: "2026-12-01T12:00:00.000Z" };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.profile.mockResolvedValue({ role: "admin", workspaceId: "server-derived" });
  mocks.client.mockResolvedValue({ rpc: mocks.rpc });
  mocks.rpc.mockResolvedValue({ data: true, error: null });
});
test("refuses missing and non-administrator identities before opening a database client", async () => {
  for (const profile of [null, { role: "confirmation_agent" }, { role: "delivery_agent" }]) {
    mocks.profile.mockResolvedValue(profile);
    expect(await queueEventRetry(input)).toEqual({ ok: false });
  }
  expect(mocks.client).not.toHaveBeenCalled();
  expect(mocks.refresh).not.toHaveBeenCalled();
});
test("rejects invalid identifiers, timestamps and caller-supplied scope", async () => {
  for (const invalid of [null, { ...input, id: "bad" }, { ...input, updatedAt: "yesterday" }, { ...input, workspaceId: "forged" }]) {
    expect(await queueEventRetry(invalid)).toEqual({ ok: false });
  }
  expect(mocks.client).not.toHaveBeenCalled();
});
test("uses the session RPC and exact snapshot and refreshes only an accepted retry", async () => {
  expect(await queueEventRetry(input)).toEqual({ ok: true });
  expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("retry_meta_event", { p_event: input.id, p_expected: input.updatedAt });
  expect(mocks.refresh).toHaveBeenCalledExactlyOnceWith("/app/store/tracking/events");
});
test("does not expose database errors or pretend a stale retry succeeded", async () => {
  mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: "Restricted database detail" } });
  expect(await queueEventRetry(input)).toEqual({ ok: false });
  mocks.rpc.mockResolvedValueOnce({ data: false, error: null });
  expect(await queueEventRetry(input)).toEqual({ ok: false });
  expect(mocks.refresh).not.toHaveBeenCalled();
});

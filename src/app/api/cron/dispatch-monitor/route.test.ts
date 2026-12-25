import { afterEach, beforeEach, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ run: vi.fn(), admin: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.admin }));
vi.mock("@/lib/integrations/dispatch-monitor", () => ({ runDispatchMonitor: mocks.run }));
import { GET } from "./route";
beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("CRON_SECRET", "synthetic-cron-secret"); mocks.admin.mockResolvedValue({}); });
afterEach(() => vi.unstubAllEnvs());

test("unauthorized callers cannot invoke cross-workspace monitoring", async () => {
  const response = await GET(new Request("http://localhost/api/cron/dispatch-monitor?workspace_id=other"));
  expect(response.status).toBe(401); expect(mocks.admin).not.toHaveBeenCalled(); expect(mocks.run).not.toHaveBeenCalled();
});
test("authorized scheduler receives counts without notification secrets", async () => {
  mocks.run.mockResolvedValue({ queued: 1, leased: 1, delivered: 1, failed: 0, leaseLost: 0, unrecorded: 0 });
  const response = await GET(new Request("http://localhost/api/cron/dispatch-monitor", { headers: { authorization: "Bearer synthetic-cron-secret" } }));
  expect(response.status).toBe(200); expect(await response.json()).toMatchObject({ ok: true, delivered: 1 });
});
test("unrecorded attempts return a retryable scheduler failure", async () => {
  mocks.run.mockResolvedValue({ queued: 1, leased: 1, delivered: 0, failed: 0, leaseLost: 0, unrecorded: 1 });
  const response = await GET(new Request("http://localhost/api/cron/dispatch-monitor", { headers: { authorization: "Bearer synthetic-cron-secret" } }));
  expect(response.status).toBe(503);
});

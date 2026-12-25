import { afterEach, expect, test, vi } from "vitest";
const mocks=vi.hoisted(()=>({admin:vi.fn(),drain:vi.fn()}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:mocks.admin}));
vi.mock("@/lib/integrations/meta-outbox",()=>({drainMetaEvents:mocks.drain}));
import { GET } from "./route";
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks();});
test("unauthorized scheduler cannot acquire the backend client or deliver events",async()=>{
  vi.stubEnv("CRON_SECRET","synthetic-cron");
  expect((await GET(new Request("https://example.invalid/api/cron/meta-tracking"))).status).toBe(401);
  expect(mocks.admin).not.toHaveBeenCalled();expect(mocks.drain).not.toHaveBeenCalled();
});
test("worker acknowledgement failures are visible without event or secret disclosure",async()=>{
  vi.stubEnv("CRON_SECRET","synthetic-cron");
  mocks.admin.mockResolvedValue({});
  mocks.drain.mockResolvedValue({claimed:1,sent:0,retry:0,unrecorded:1});
  const response=await GET(new Request("https://example.invalid/api/cron/meta-tracking",{headers:{authorization:"Bearer synthetic-cron"}}));
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({claimed:1,sent:0,retry:0,unrecorded:1});
});

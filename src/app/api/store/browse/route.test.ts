import { afterEach, beforeEach, expect, test, vi } from "vitest";
const m = vi.hoisted(() => ({ admin:vi.fn(), dataset:vi.fn(), enqueue:vi.fn(), page:vi.fn(), rpc:vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({createAdminClient:m.admin}));
vi.mock("@/lib/integrations/meta-outbox", () => ({publicDatasetId:m.dataset,enqueueMetaEvent:m.enqueue}));
vi.mock("@/lib/store/data", () => ({getPublicProductPage:m.page}));
import { POST } from "./route";
const session = "05ea8a79-43ee-4a11-90b8-a04ef6a06afc";
const fields = {store:"shop",page:"dress",name:"ViewContent",session,consent:"yes"};
function request(input:unknown=fields, headers:Record<string,string>={}) {
  return new Request("https://shop.example/api/store/browse", {method:"POST",headers:{
    "x-store-event":JSON.stringify(input),origin:"https://shop.example","x-vercel-forwarded-for":"192.0.2.1",
    "user-agent":"test-agent",...headers}});
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("VERCEL","1"); vi.stubEnv("VERCEL_ENV","production"); vi.stubEnv("APP_URL","https://shop.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY","synthetic-test");
  const query = {eq:vi.fn().mockReturnThis(),maybeSingle:vi.fn().mockResolvedValue({data:{id:"store",workspace_id:"workspace"}})};
  m.admin.mockResolvedValue({from:()=>({select:()=>query}),rpc:m.rpc});
  m.dataset.mockReturnValue("123"); m.enqueue.mockResolvedValue("queued");
  m.page.mockResolvedValue({}); m.rpc.mockResolvedValue({data:true});
});
afterEach(() => vi.unstubAllEnvs());
test("builds scoped authoritative browsing event and returns only pixel identifiers", async () => {
  const response = await POST(request());
  const eventId = session + ":ViewContent:dress";
  expect(await response.json()).toEqual({datasetId:"123",eventId});
  expect(m.enqueue.mock.calls[0][1]).toMatchObject({workspaceId:"workspace",storeId:"store",orderId:null,
    payload:{event_id:eventId,event_source_url:"https://shop.example/s/shop/dress"}});
  expect(m.rpc.mock.calls[0][1].p_bucket).toMatch(/^[0-9a-f]{64}$/);
});
test("rejects foreign origins, purchase injection and missing consent before DB access", async () => {
  expect((await POST(request(fields,{origin:"https://elsewhere.example"}))).status).toBe(403);
  for (const changes of [{name:"Purchase"},{consent:"no"},{storeId:"other"}]) {
    expect((await POST(request({...fields,...changes}))).status).toBe(400);
  }
  expect(m.admin).not.toHaveBeenCalled();
});
test("preview, privacy signal, untrusted IP, exhausted quota and unpublished products suppress events", async () => {
  vi.stubEnv("VERCEL_ENV","preview");
  expect((await POST(request())).status).toBe(204);
  vi.stubEnv("VERCEL_ENV","production");
  expect((await POST(request(fields,{"sec-gpc":"1"}))).status).toBe(204);
  expect((await POST(request(fields,{"x-vercel-forwarded-for":""}))).status).toBe(204);
  expect(m.admin).not.toHaveBeenCalled();
  m.rpc.mockResolvedValueOnce({data:false});
  expect((await POST(request())).status).toBe(429);
  expect(m.page).not.toHaveBeenCalled();
  m.page.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(204);
  expect(m.enqueue).not.toHaveBeenCalled();
});

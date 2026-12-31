import {NextRequest} from "next/server";
import {afterEach,expect,test,vi} from "vitest";
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:async()=>({})}));
vi.mock("@/lib/store/domains",async original=>({
  ...await original<typeof import("@/lib/store/domains")>(),
  resolveDomain:vi.fn(async(_:unknown,host:string)=>host==="shop.fixture.net"?"atelier":null),
}));
import {proxy} from "@/proxy";
import {checkoutOriginAllowed} from "@/lib/store/checkout-origin";
const host="shop.fixture.net";
const req=(path:string)=>new NextRequest("https://"+host+path,{headers:{host,"x-mnw-domain-store":"wrong"}});
afterEach(()=>vi.unstubAllEnvs());
test("verified exact hostname rewrites public pages, scopes APIs and denies other stores or private routes",async()=>{
  vi.stubEnv("APP_URL","https://app.fixture.net");
  const page=await proxy(req("/dress"));
  expect(new URL(page.headers.get("x-middleware-rewrite")!).pathname).toBe("/s/atelier/dress");
  const api=await proxy(req("/api/store/order"));
  expect(api.headers.get("x-middleware-request-x-mnw-domain-store")).toBe("atelier");
  for(const path of ["/app/settings","/login","/auth/callback","/api/cron/meta-tracking","/api/webhooks/shopify","/s/foreign/dress"])expect((await proxy(req(path))).status).toBe(404);
  expect((await proxy(new NextRequest("https://unverified.fixture.net/"))).status).toBe(404);
});
test("exact custom origin and canonical host sanitization",async()=>{
 vi.stubEnv("APP_URL","https://app.fixture.net");
 const request=(origin:string)=>new Request("https://"+host+"/api/store/order",{headers:{origin,host,"x-mnw-domain-host":host}});
 expect(checkoutOriginAllowed(request("https://"+host))).toBe(true);
 expect(checkoutOriginAllowed(request("https://app.fixture.net"))).toBe(false);
 const canonical=await proxy(new NextRequest("https://app.fixture.net/s/atelier",{headers:{host:"app.fixture.net","x-mnw-domain-store":"forged","x-mnw-domain-host":"evil.invalid"}}));
 expect(canonical.headers.get("x-middleware-request-x-mnw-domain-store")).toBeNull();
 expect(canonical.headers.get("x-middleware-request-x-mnw-domain-host")).toBeNull();
});

test("malformed Host ports and delimiters fail with 404", async () => {
  vi.stubEnv("APP_URL", "https://app.fixture.net");
  for (const raw of ["shop.fixture.net:99999", "shop.fixture.net@other.fixture.net", "shop.fixture.net/path"]) {
    const request = new NextRequest("https://app.fixture.net/", { headers: {host: raw} });
    expect((await proxy(request)).status, raw).toBe(404);
  }
});

import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, expect, test, vi } from "vitest";
import { GET } from "./route";
import { orderEventId } from "@/lib/meta-events";
import nextConfig from "../../../../../next.config";

afterEach(() => vi.unstubAllEnvs());
test("frame is available only on Vercel production and isolates the third-party script", async () => {
  vi.stubEnv("VERCEL","1");
  vi.stubEnv("VERCEL_ENV","preview");
  expect(GET().status).toBe(404);
  vi.stubEnv("VERCEL_ENV","production");
  const r = GET();
  expect(r.status).toBe(200);
  expect(r.headers.get("content-security-policy")).toContain("sandbox allow-scripts");
  expect(r.headers.get("content-security-policy")).not.toContain("allow-same-origin");
  expect(r.headers.get("referrer-policy")).toBe("no-referrer");
  expect(await r.text()).not.toContain("connect.facebook.net");
});

test("only the pixel frame overrides the platform frame denial; receipts suppress referrers", async () => {
  const rules = await nextConfig.headers!();
  const overrides = rules.filter(rule=>rule.headers.some(h=>h.key==="X-Frame-Options" && h.value!=="DENY"));
  expect(overrides.map(rule=>rule.source)).toEqual(["/api/store/pixel-frame"]);
  expect(overrides[0].headers).toContainEqual({key:"X-Frame-Options",value:"SAMEORIGIN"});
  expect(rules.find(rule=>rule.source==="/s/:store/thanks/:receipt")?.headers)
    .toContainEqual({key:"Referrer-Policy",value:"no-referrer"});
});

test("bridge queues only authorized parent events and preserves the server purchase ID", () => {
  const addEventListener = vi.fn();
  const append = vi.fn();
  const win = {location:{origin:"https://shop.example"},parent:{},addEventListener,removeEventListener:vi.fn(),
    fbq:undefined as {queue:ArrayLike<unknown>[]} | undefined};
  const document = {createElement:()=>({}),head:{append}};
  runInNewContext(readFileSync("public/meta-pixel-frame.js","utf8"),{window:win,document});
  const receive = addEventListener.mock.calls[0][1];
  const eventId = orderEventId("public-order","Purchase");
  const data = {datasetId:"123",name:"Purchase",eventId,valueDzd:1500};
  receive({source:win.parent,origin:"https://other.example",data});
  receive({source:{},origin:win.location.origin,data});
  receive({source:win.parent,origin:win.location.origin,data:{...data,valueDzd:-1}});
  expect(append).not.toHaveBeenCalled();
  receive({source:win.parent,origin:win.location.origin,data});
  expect(Array.from(win.fbq!.queue[3])).toEqual(["trackSingle","123","Purchase",{currency:"DZD",value:1500},{eventID:eventId}]);
  expect(append).toHaveBeenCalledOnce();
});

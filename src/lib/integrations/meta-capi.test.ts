import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browsingEventId, metaOrderEvents, orderEventId } from "../meta-events";
import { metaPhoneHash, sendMetaEvent } from "./meta-capi";

vi.mock("server-only", () => ({}));

const config = {storeId: "store-a", datasetId: "1234", graphVersion: "v23.0", enabled: true, accessToken: "fixture"};
const request = vi.fn<typeof fetch>();
const payload = {
  event_name: "Purchase", event_id: orderEventId("order123", "Purchase"), action_source: "website",
  event_source_url: "https://shop.example/product", user_data: {ph: [metaPhoneHash("0551234567")]},
  custom_data: {currency: "DZD", value: 1500}, event_time: Math.floor(Date.now()/1000),
};
const event = {storeId: config.storeId, payload, consent: true};
beforeEach(() => {
  request.mockReset();
  vi.stubGlobal("fetch", request);
  vi.stubEnv("VERCEL_ENV", "production");
});
afterEach(() => {vi.unstubAllEnvs(); vi.unstubAllGlobals();});

test.each(["5","6","7"])("Algerian mobile prefix %s hashes identically in local and international forms", prefix => {
  const digits = prefix + "51234567";
  const expected = createHash("sha256").update("213" + digits).digest("hex");
  for (const lead of ["0","+213","00213","213"]) expect(metaPhoneHash(lead+digits)).toBe(expected);
  expect(metaPhoneHash("05512")).toBeNull();
});
test("one purchase trigger and stable browser and server keys", () => {
  expect(metaOrderEvents("submit","confirmed")).toEqual(["Lead"]);
  expect(metaOrderEvents("confirmed","confirmed")).toEqual(["Purchase","OrderConfirmed"]);
  expect(metaOrderEvents("confirmed","submit")).toEqual(["OrderConfirmed"]);
  expect(metaOrderEvents("returned","confirmed")).toEqual(["OrderReturned"]);
  expect(orderEventId("order123","Purchase")).toBe("order123:Purchase");
  expect(browsingEventId("session","AddToCart","page")).toBe("session:AddToCart:page");
});
test("owner-initiated fixture test checks Graph acknowledgment without sending production traffic", async () => {
  vi.stubEnv("VERCEL_ENV","preview");
  expect(await sendMetaEvent(config,event)).toBe("skipped");
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValueOnce(Response.json({events_received:1}));
  expect(await sendMetaEvent(config,event,{ownerTestCode:"TEST123"})).toBe("sent");
  const [url, init] = request.mock.calls[0];
  expect(url).toBe("https://graph.facebook.com/v23.0/1234/events");
  expect(init?.headers).toMatchObject({Authorization:"Bearer fixture"});
  expect(JSON.parse(String(init?.body))).toEqual({data:[payload],test_event_code:"TEST123"});
});
test("privacy, ownership, schema and expiry checks precede transmission", async () => {
  expect(await sendMetaEvent(config,{...event,consent:false})).toBe("skipped");
  expect(await sendMetaEvent(config,{...event,storeId:"another"})).toBe("failed");
  for (const change of [{user_data:{ph:["0551234567"]}}, {event_source_url:"https://shop.example/?receipt=private"}, {custom_data:undefined}]) {
    expect(await sendMetaEvent(config,{...event,payload:{...payload,...change}})).toBe("failed");
  }
  expect(await sendMetaEvent(config,{...event,payload:{...payload,event_time:payload.event_time-8*86400}})).toBe("expired");
  expect(request).not.toHaveBeenCalled();
});
test("classifies failures without returning response text or retrying inline", async () => {
  for (const [status, result] of [[403,"failed"],[429,"retry"],[503,"retry"],[200,"retry"]] as const) {
    request.mockResolvedValueOnce(Response.json({error:"sensitive diagnostic"},{status}));
    expect(await sendMetaEvent(config,event)).toBe(result);
  }
  request.mockRejectedValueOnce(new Error("sensitive transport diagnostic"));
  expect(await sendMetaEvent(config,event)).toBe("retry");
  request.mockResolvedValueOnce(Response.json({error:{is_transient:true}},{status:400}));
  expect(await sendMetaEvent(config,event)).toBe("retry");
  expect(request).toHaveBeenCalledTimes(6);
});

import { describe, expect, test } from "vitest";
import { chooseFirstTouch, normalizeChannelContext, orderChannelSchema, ORDER_CHANNELS, resolveOrderChannel, type FirstTouchSnapshot } from "./channels";

const target = { origin: "https://shop.example", storeSlug: "native-store", customDomain: false };
const url = "https://shop.example/s/native-store/item";
const context = (query = "", referrerUrl = "") => normalizeChannelContext({ landingUrl: url + query, referrerUrl }, target);

describe("D71 channel inference", () => {
  test.each([
    ["?fbclid=fb123", "facebook"], ["?fbclid=fb123&utm_source=IG", "instagram"],
    ["?fbclid=fb123&utm_source=tiktok&ttclid=tt123", "facebook"],
    ["?ttclid=tt123&gclid=gg123", "tiktok"], ["?gbraid=google-123&ScCid=snap-123", "google"],
    ["?ScCid=snap-123&utm_source=facebook", "snapchat"], ["?utm_source=WhatsApp", "whatsapp"],
    ["?utm_source=instagram_dm", "instagram"], ["?utm_source=google_ads", "google"],
    ["?utm_source=unknown-newsletter", "other_site"], ["?utm_source=manual", "other_site"], ["", "direct"],
    ["?utm_source=constructor", "other_site"], ["?utm_source=__proto__", "other_site"],
  ])("%s resolves to %s with fixed precedence", (query, expected) => {
    expect(resolveOrderChannel(context(query))).toBe(expected);
  });
  test.each([
    ["https://l.facebook.com/redirect", "facebook"], ["https://m.instagram.com/", "instagram"],
    ["https://vm.tiktok.com/path", "tiktok"], ["https://www.google.dz/search", "google"],
    ["https://ads.snapchat.com/", "snapchat"], ["https://wa.me/123", "whatsapp"],
    ["https://facebook.com.attacker.invalid/", "other_site"], ["https://notfacebook.com/", "other_site"],
    ["https://google.evil/", "other_site"], ["https://sc.com/", "other_site"],
    ["https://shop.example/s/native-store", "direct"], ["", "direct"],
  ])("recognizes only known referrer domains: %s", (referrer, expected) => {
    expect(resolveOrderChannel(context("", referrer))).toBe(expected);
  });
  test("distinguishes unrecorded history from an observed Direct visit and never infers Manual", () => {
    expect(resolveOrderChannel(null)).toBeNull();
    expect(resolveOrderChannel(undefined)).toBeNull();
    expect(resolveOrderChannel(context())).toBe("direct");
    expect(resolveOrderChannel(context("?utm_source=manual"))).not.toBe("manual");
    expect(ORDER_CHANNELS).toHaveLength(9);
    expect(orderChannelSchema.safeParse("manual").success).toBe(true);
    expect(resolveOrderChannel(context("?utm_source=whatsapp", "https://facebook.com/"))).toBe("whatsapp");
    expect(resolveOrderChannel({ ...context()!, referrerOrigin: "javascript:alert(1)" })).toBeNull();
  });
});

describe("bounded channel capture normalization", () => {
  test("keeps only bounded campaign data and strips fragment, unrelated query and referrer path/query", () => {
    const normalized = context("?email=private%40example.com&utm_source=IG&utm_campaign=Sale&fbclid=abc123#private", "https://instagram.com/private/name?email=private@example.com");
    expect(normalized).toEqual({ landingUrl: url + "?fbclid=abc123&utm_campaign=Sale&utm_source=IG",
      referrerOrigin: "https://instagram.com", utm: { utm_source: "IG", utm_campaign: "Sale" }, clicks: { fbclid: "abc123" } });
    expect(JSON.stringify(normalized)).not.toContain("private");
  });
  test.each([
    { landingUrl: "javascript:alert(1)", referrerUrl: "" },
    { landingUrl: "https://evil.invalid/s/native-store/item", referrerUrl: "" },
    { landingUrl: "https://shop.example/s/foreign/item", referrerUrl: "" },
    { landingUrl: url, referrerUrl: "https://user:password@facebook.com/" },
    { landingUrl: url, referrerUrl: "data:text/plain,private" },
    { landingUrl: url + "?utm_source=fb&UTM_SOURCE=ig", referrerUrl: "" },
    { landingUrl: url + "?fbclid=has%20spaces", referrerUrl: "" },
    { landingUrl: url + "?utm_source=hello%0Aworld", referrerUrl: "" },
    { landingUrl: url, referrerUrl: "", channel: "manual" },
    { landingUrl: url },
  ])("rejects invalid, conflicting or incomplete capture data", input => {
    expect(normalizeChannelContext(input, target)).toBeNull();
  });
  test("bounds query keys, campaign fields and click tokens", () => {
    expect(context("?" + Array.from({ length: 33 }, (_, i) => "x" + i + "=v").join("&"))).toBeNull();
    expect(context("?utm_campaign=" + "a".repeat(257))).toBeNull();
    expect(context("?fbclid=" + "a".repeat(513))).toBeNull();
    expect(context("?utm_source=fb&UTM_SOURCE=fb")?.utm.utm_source).toBe("fb");
  });
  test("supports verified custom-domain paths and local development while rejecting private paths", () => {
    const custom = { ...target, customDomain: true };
    for (const path of ["/", "/item", "/collections/all", "/policies/privacy"]) {
      expect(normalizeChannelContext({ landingUrl: target.origin + path, referrerUrl: "" }, custom)).toBeTruthy();
    }
    for (const path of ["/app", "/api/store/order", "/thanks/proof", "/s/foreign/item", "/s/native-store/item/order"]) {
      expect(normalizeChannelContext({ landingUrl: target.origin + path, referrerUrl: "" }, custom)).toBeNull();
    }
    expect(normalizeChannelContext({ landingUrl: "http://localhost:3000/s/native-store/item", referrerUrl: "" }, { ...target, origin: "http://localhost:3000" })).toBeTruthy();
    expect(normalizeChannelContext({ landingUrl: "http://shop.example/s/native-store/item", referrerUrl: "" }, { ...target, origin: "http://shop.example" })).toBeNull();
  });
});

describe("first-touch backend session contract", () => {
  const snapshot = (): FirstTouchSnapshot => ({ version: 1, workspaceId: crypto.randomUUID(), storeId: crypto.randomUUID(),
    sessionId: crypto.randomUUID(), capturedAt: new Date().toISOString(), context: context("?utm_source=facebook")! });
  test("first storage creates; subsequent visits preserve original context even with an earlier claimed time", () => {
    const first = snapshot();
    expect(chooseFirstTouch(null, first)).toEqual({ kind: "create", snapshot: first });
    const later = { ...first, capturedAt: new Date(0).toISOString(), context: context("?ttclid=later123")! };
    expect(chooseFirstTouch(first, later)).toEqual({ kind: "keep", snapshot: first });
  });
  test("never exposes or adopts a first touch from a different store, workspace or session", () => {
    const first = snapshot();
    for (const key of ["workspaceId", "storeId", "sessionId"] as const) {
      expect(chooseFirstTouch(first, { ...first, [key]: crypto.randomUUID() })).toEqual({ kind: "conflict" });
    }
  });
});

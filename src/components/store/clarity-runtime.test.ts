import { afterEach, describe, expect, test, vi } from "vitest";
import { clarityAllowed, mountClarity } from "./clarity-runtime";

const allowed = { production: true, consent: true, gpc: false, project: "abc1234567", pathname: "/s/store/item" };
afterEach(() => vi.useRealTimers());
describe("Clarity browser privacy lifecycle", () => {
  test("requires explicit analytics consent and production, rejects private and receipt routes", () => {
    expect(clarityAllowed(allowed)).toBe(true);
    for (const pathname of ["/", "/item", "/collections/all", "/policies/privacy", "/s/store/policies/privacy"]) {
      expect(clarityAllowed({ ...allowed, pathname })).toBe(true);
    }
    for (const patch of [{ production: false }, { consent: false }, { gpc: true }, { project: "https://evil.invalid" },
      { pathname: "/app/store/tracking" }, { pathname: "/login" }, { pathname: "/thanks/private-proof" }, { pathname: "/s/store/thanks/private-proof" }]) {
      expect(clarityAllowed({ ...allowed, ...patch })).toBe(false);
    }
  });
  function browser() {
    const scripts: Array<{ src?: string; async?: boolean; fetchPriority?: string; referrerPolicy?: string; remove: ReturnType<typeof vi.fn> }> = [];
    const host = { setTimeout, clearTimeout } as unknown as Window & { clarity?: ((...args: unknown[]) => void) & { q: unknown[][] } };
    const doc = { createElement: () => ({ remove: vi.fn() }), head: { appendChild: (script: typeof scripts[number]) => scripts.push(script) } } as unknown as Document;
    return { host, doc, scripts };
  }
  test("defers a fixed-origin low-priority script and stops on withdrawal without ad consent", () => {
    vi.useFakeTimers();
    const { host, doc, scripts } = browser();
    const stop = mountClarity("abc1234567", host, doc);
    expect(scripts).toHaveLength(0);
    vi.runAllTimers();
    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toMatchObject({ src: "https://www.clarity.ms/tag/abc1234567", async: true, fetchPriority: "low", referrerPolicy: "origin" });
    expect(host.clarity?.q).toEqual([["consentv2", { analytics_Storage: "granted", ad_Storage: "denied" }]]);
    stop();
    expect(scripts[0].remove).toHaveBeenCalledOnce();
    expect(host.clarity?.q.slice(-2)).toEqual([["consentv2", { analytics_Storage: "denied", ad_Storage: "denied" }], ["stop"]]);
  });
  test("a cancelled pre-load mount remains replayable and other store projects cannot reuse it", () => {
    vi.useFakeTimers();
    const { host, doc, scripts } = browser();
    mountClarity("abc1234567", host, doc)();
    vi.runAllTimers();
    expect(host.clarity).toBeUndefined();
    const stop = mountClarity("abc1234567", host, doc);
    vi.runAllTimers();
    expect(scripts).toHaveLength(1);
    stop();
    mountClarity("foreign123", host, doc);
    vi.runAllTimers();
    expect(scripts).toHaveLength(1);
  });
  test("withdrawal targets the loaded dispatcher rather than the obsolete pre-load queue", () => {
    vi.useFakeTimers();
    const { host, doc } = browser();
    const stop = mountClarity("abc1234567", host, doc);
    vi.runAllTimers();
    const dispatcher = Object.assign(vi.fn(), { q: [] as unknown[][] });
    host.clarity = dispatcher;
    stop();
    expect(dispatcher).toHaveBeenCalledWith("consentv2", { analytics_Storage: "denied", ad_Storage: "denied" });
    expect(dispatcher).toHaveBeenLastCalledWith("stop");
  });
});

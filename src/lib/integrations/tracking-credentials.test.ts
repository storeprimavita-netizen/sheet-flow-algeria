import { afterEach, expect, test, vi } from "vitest";
import { openTrackingSecrets, sealTrackingSecrets } from "./tracking-credentials";
vi.mock("server-only", () => ({}));
const scope = { workspaceId: "workspace", storeId: "store", datasetId: "123" };
afterEach(() => vi.unstubAllEnvs());

test("tokens and test codes round-trip only within their complete scope and version", () => {
  vi.stubEnv("TRACKING_ENCRYPTION_ACTIVE_VERSION", "V1");
  vi.stubEnv("TRACKING_ENCRYPTION_KEY_V1", "ab".repeat(32));
  const sealed = sealTrackingSecrets(scope, { accessToken: "synthetic-token", testEventCode: "TEST123" });
  expect(sealed.secret).not.toContain("synthetic-token");
  expect(openTrackingSecrets(scope, sealed.version, sealed.secret)).toEqual({ accessToken: "synthetic-token", testEventCode: "TEST123" });
  for (const other of [{ ...scope, workspaceId: "foreign" }, { ...scope, storeId: "foreign" }, { ...scope, datasetId: "999" }]) {
    expect(() => openTrackingSecrets(other, sealed.version, sealed.secret)).toThrow("Tracking credential unavailable");
  }
  vi.stubEnv("TRACKING_ENCRYPTION_KEY_V2", "ab".repeat(32));
  expect(() => openTrackingSecrets(scope, "V2", sealed.secret)).toThrow("Tracking credential unavailable");
});

test("corrupt envelopes, invalid keys and missing keys fail without revealing secrets", () => {
  vi.stubEnv("TRACKING_ENCRYPTION_ACTIVE_VERSION", "V1");
  vi.stubEnv("TRACKING_ENCRYPTION_KEY_V1", "cd".repeat(32));
  const original = sealTrackingSecrets(scope, { accessToken: "synthetic-token" });
  for (const secret of ["not-json", JSON.stringify({ iv: "", tag: "", data: "" }), original.secret.replace(/data":"./, 'data":"!')]) {
    expect(() => openTrackingSecrets(scope, original.version, secret)).toThrow("Tracking credential unavailable");
  }
  vi.stubEnv("TRACKING_ENCRYPTION_KEY_V1", "not-a-key");
  expect(() => openTrackingSecrets(scope, original.version, original.secret)).toThrow("Tracking credential unavailable");
  vi.stubEnv("TRACKING_ENCRYPTION_KEY_V1", "");
  expect(() => sealTrackingSecrets(scope, { accessToken: "synthetic-token" })).toThrow("Tracking key unavailable");
});

test("rotation re-encrypts with a new key while the previous key can still read old rows", () => {
  vi.stubEnv("TRACKING_ENCRYPTION_ACTIVE_VERSION", "V1");
  vi.stubEnv("TRACKING_ENCRYPTION_KEY_V1", "ab".repeat(32));
  const old = sealTrackingSecrets(scope, { accessToken: "synthetic-token" });
  vi.stubEnv("TRACKING_ENCRYPTION_ACTIVE_VERSION", "V2");
  vi.stubEnv("TRACKING_ENCRYPTION_KEY_V2", "cd".repeat(32));
  const rotated = sealTrackingSecrets(scope, openTrackingSecrets(scope, old.version, old.secret));
  expect(rotated.version).toBe("V2");
  expect(rotated.secret).not.toBe(old.secret);
  expect(openTrackingSecrets(scope, "V2", rotated.secret)).toEqual({ accessToken: "synthetic-token" });
  expect(openTrackingSecrets(scope, "V1", old.secret)).toEqual({ accessToken: "synthetic-token" });
});

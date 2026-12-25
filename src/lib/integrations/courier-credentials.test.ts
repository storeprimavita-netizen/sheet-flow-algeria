import { afterEach, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { openCourierCredentials, sealCourierCredentials } from "./courier-credentials";
afterEach(() => vi.unstubAllEnvs());

test("credentials round-trip only in the authenticated tenant/store/courier scope", () => {
  vi.stubEnv("COURIER_ENCRYPTION_KEY_V1", "ab".repeat(32));
  const value = { token: "synthetic-merchant-token" };
  const sealed = sealCourierCredentials(value, "workspace/store-a/courier", "V1");
  expect(sealed).not.toContain(value.token);
  expect(openCourierCredentials(sealed, "workspace/store-a/courier", "V1")).toEqual(value);
  expect(() => openCourierCredentials(sealed, "workspace/store-b/courier", "V1")).toThrow();
  expect(sealCourierCredentials(value, "workspace/store-a/courier", "V1")).not.toBe(sealed);
});

test("missing and malformed key configuration fails closed", () => {
  vi.stubEnv("COURIER_ENCRYPTION_KEY_V1", "");
  expect(() => sealCourierCredentials({ token: "synthetic" }, "scope", "V1")).toThrow("unavailable");
  vi.stubEnv("COURIER_ENCRYPTION_KEY_V1", "short");
  expect(() => sealCourierCredentials({ token: "synthetic" }, "scope", "V1")).toThrow("unavailable");
});

test("rotation retains old-key readability while new writes use the new version", () => {
  vi.stubEnv("COURIER_ENCRYPTION_KEY_V1", "ab".repeat(32));
  vi.stubEnv("COURIER_ENCRYPTION_KEY_V2", "cd".repeat(32));
  const scope = "workspace/store/courier";
  const value = { token: "synthetic-rotation-value" };
  const old = sealCourierCredentials(value, scope, "V1");
  const rotated = sealCourierCredentials(openCourierCredentials(old, scope, "V1"), scope, "V2");
  expect(openCourierCredentials(old, scope, "V1")).toEqual(value);
  expect(openCourierCredentials(rotated, scope, "V2")).toEqual(value);
  expect(() => openCourierCredentials(rotated, scope, "V1")).toThrow();
});

test("corrupted persisted ciphertext is rejected", () => {
  vi.stubEnv("COURIER_ENCRYPTION_KEY_V1", "ab".repeat(32));
  const scope = "workspace/store/courier";
  const stored = JSON.parse(sealCourierCredentials({ token: "synthetic" }, scope, "V1")) as { data: string };
  stored.data = Buffer.from("corrupted ciphertext").toString("base64");
  expect(() => openCourierCredentials(JSON.stringify(stored), scope, "V1")).toThrow();
});

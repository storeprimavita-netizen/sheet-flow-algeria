import { beforeEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { configuredDZShipProvider, dzshipProvider } from "./dzship";

const request = {
  reference: "ORDER-123",
  recipient: { fullName: "Amine Bouzid", phone: "0551234567", wilayaCode: 16, communeName: "Bab Ezzouar", addressLine: "Rue 1" },
  deliveryType: "home" as const,
  productList: "Sneakers x1",
  codAmountDzd: 4500,
};

beforeEach(() => vi.unstubAllGlobals());

test("sandbox create sends reference and no credentials, once", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ trackingNumber: "DZTEST-123", status: "created", reference: "ORDER-123" }), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  expect(await dzshipProvider("sandbox").createParcel(request)).toEqual({ parcelId: "DZTEST-123", trackingNumber: "DZTEST-123" });
  expect(fetcher).toHaveBeenCalledTimes(1);
  const init = fetcher.mock.calls[0][1] as RequestInit;
  expect(JSON.parse(init.body as string)).toMatchObject({ courier: "sandbox", order: { reference: "ORDER-123", codAmount: 4500 } });
  expect(JSON.parse(init.body as string)).not.toHaveProperty("credentials");
  expect(init.redirect).toBe("error");
});

test("rejects unsupported wilayas before network I/O", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(dzshipProvider("sandbox").createParcel({ ...request, recipient: { ...request.recipient, wilayaCode: 59 } })).rejects.toThrow("wilaya");
  expect(fetcher).not.toHaveBeenCalled();
});

test("rejects a response for another order without retrying creation", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
    trackingNumber: "DZTEST-other", status: "created", reference: "another-order",
  }), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(dzshipProvider("sandbox").createParcel(request)).rejects.toThrow("different order reference");
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("does not retry an uncertain create", async () => {
  const fetcher = vi.fn().mockRejectedValue(new Error("timeout"));
  vi.stubGlobal("fetch", fetcher);
  await expect(dzshipProvider("sandbox").createParcel(request)).rejects.toThrow("reconcile");
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("tracking cannot synchronize a response for another parcel", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
    trackingNumber: "DZTEST-other", status: "created", events: [],
  }), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(dzshipProvider("sandbox").trackParcel("DZTEST-requested")).rejects.toThrow("another parcel");
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("real courier capabilities default to unavailable", async () => {
  const provider = dzshipProvider("yalidine", { apiId: "id", apiToken: "token" });
  expect(provider.capabilities.labels).toBe(false);
  await expect(provider.cancelParcel?.("tracking")).rejects.toThrow("does not support");
});

test("real courier cannot create a parcel in development", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(dzshipProvider("yalidine", { apiId: "id", apiToken: "token" }).createParcel(request))
    .rejects.toThrow("blocked outside production");
  expect(fetcher).not.toHaveBeenCalled();
});

test("catalogue capabilities and credential requirements are enforced", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify([{
    key: "testcarrier", requiredCredentials: ["token"],
    capabilities: { listStopDesks: false, rates: true, label: true, cancelShipment: false },
  }]), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(configuredDZShipProvider("testcarrier", {})).rejects.toThrow("token");
  const provider = await configuredDZShipProvider("testcarrier", { token: "secret" });
  expect(provider.capabilities).toMatchObject({ stopDesks: false, rates: true, labels: true, cancellation: false });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

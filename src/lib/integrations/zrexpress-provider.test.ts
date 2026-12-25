import { expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { pushToZR, getZRCredentials, getZRParcel } = vi.hoisted(() => ({
  pushToZR: vi.fn(), getZRCredentials: vi.fn(), getZRParcel: vi.fn(),
}));
vi.mock("./zrexpress-push", () => ({ pushToZR }));
vi.mock("./zrexpress", () => ({ getZRCredentials, getZRParcel }));

import { zrexpressProvider } from "./zrexpress-provider";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

const orderId = "ab146cbc-3d65-4b14-a056-25cd66bba002";
const request = {
  reference: orderId,
  recipient: { fullName: "Test Buyer", phone: "0551234567", wilayaCode: 16, communeName: "Alger" },
  deliveryType: "home" as const,
  productList: "Item x1",
  codAmountDzd: 4000,
};

test("ZR adapter delegates creation to the existing guarded push path", async () => {
  pushToZR.mockResolvedValueOnce({ ok: true });
  const single = vi.fn().mockResolvedValue({ data: { parcel_id: "p1", tracking_number: "t1" }, error: null });
  const eq = vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single }) });
  const client = { from: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ eq }) }) } as unknown as SupabaseClient<Database>;
  const provider = zrexpressProvider(client, "workspace-1");
  expect(await provider.createParcel(request)).toEqual({ parcelId: "p1", trackingNumber: "t1" });
  expect(pushToZR).toHaveBeenCalledWith(client, "workspace-1", orderId);
  expect(client.from).toHaveBeenCalledWith("zr_shipments");
});

test("ZR adapter maps the existing parcel read without changing order status", async () => {
  getZRCredentials.mockResolvedValueOnce({ tenantId: "tenant", apiKey: "key" });
  getZRParcel.mockResolvedValueOnce({ state: { slug: "delivered" }, lastStateUpdateAt: "2026-12-07T00:00:00Z", situation: { slug: "done" } });
  const client = {} as SupabaseClient<Database>;
  const provider = zrexpressProvider(client, "workspace-1");
  expect(await provider.trackParcel("p1")).toEqual([{ state: "delivered", occurredAt: "2026-12-07T00:00:00Z", situation: "done" }]);
  expect(getZRParcel).toHaveBeenCalledWith({ tenantId: "tenant", apiKey: "key" }, "p1");
});

import "server-only";

import { z } from "zod";
import type { CarrierCreateRequest, CarrierProvider } from "./carrier-provider";

const BASE = "https://freeship.dzbuild.com";
const created = z.object({ trackingNumber: z.string().min(1), status: z.string(), reference: z.string() });
const tracked = z.object({
  trackingNumber: z.string(),
  status: z.string(),
  events: z.array(z.object({ status: z.string(), rawStatus: z.string().optional(), timestamp: z.string().optional() })),
});
const rate = z.object({ deliveryFee: z.number(), returnFee: z.number().optional(), currency: z.literal("DZD") });
const desk = z.object({ id: z.string(), name: z.string(), address: z.string().optional() });
const label = z.object({ format: z.enum(["pdf", "url", "zpl"]), data: z.string(), url: z.string().optional() });
const courierInfo = z.object({
  key: z.string(),
  requiredCredentials: z.array(z.string()).default([]),
  capabilities: z.record(z.string(), z.boolean()).default({}),
});

let courierCache: { expires: number; rows: z.infer<typeof courierInfo>[] } | null = null;

export async function discoverDZShipCouriers(): Promise<readonly z.infer<typeof courierInfo>[]> {
  if (courierCache && courierCache.expires > Date.now()) return courierCache.rows;
  const response = await fetch(`${BASE}/v1/couriers`, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new DZShipError(`DZShip courier catalogue failed (${response.status})`);
  const rows = z.array(courierInfo).parse(await response.json());
  courierCache = { expires: Date.now() + 60 * 60 * 1000, rows };
  return rows;
}

/** Validate merchant credentials against the current catalogue before a real courier call. */
export async function configuredDZShipProvider(
  courier: string,
  credentials?: Readonly<Record<string, string>>,
): Promise<CarrierProvider> {
  const info = (await discoverDZShipCouriers()).find((item) => item.key === courier);
  if (!info) throw new DZShipError("Courier is not listed by DZShip");
  for (const key of info.requiredCredentials) {
    if (!credentials?.[key]?.trim()) throw new DZShipError(`Courier credential ${key} is required`);
  }
  return dzshipProvider(courier, credentials, {
    stopDesks: info.capabilities.listStopDesks === true,
    rates: info.capabilities.rates === true,
    labels: info.capabilities.label === true,
    cancellation: info.capabilities.cancelShipment === true,
  });
}

export class DZShipError extends Error {}

/** No retry: a timed-out create may already have made a parcel. */
export function dzshipProvider(
  courier: string,
  credentials?: Readonly<Record<string, string>>,
  capabilities: { stopDesks: boolean; rates: boolean; labels: boolean; cancellation: boolean } =
    { stopDesks: false, rates: false, labels: false, cancellation: false },
): CarrierProvider {
  if (!/^[a-z0-9_-]{2,60}$/.test(courier)) throw new DZShipError("Invalid courier key");
  if (courier !== "sandbox" && (!credentials || Object.keys(credentials).length === 0)) {
    throw new DZShipError("Merchant courier credentials are required");
  }
  if (courier === "sandbox" && credentials) throw new DZShipError("Sandbox must not receive credentials");

  async function post(path: string, body: Record<string, unknown>): Promise<unknown> {
    const production = process.env.NODE_ENV === "production" &&
      (process.env.VERCEL ? process.env.VERCEL_ENV === "production" : process.env.DZSHIP_ALLOW_PROD === "1");
    if (courier !== "sandbox" && !production) {
      throw new DZShipError("Real courier calls are blocked outside production");
    }
    let response: Response;
    try {
      response = await fetch(`${BASE}${path}`, {
        method: "POST", redirect: "error", cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ courier, ...(credentials ? { credentials } : {}), ...body }),
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      throw new DZShipError("DZShip request outcome is uncertain; reconcile before retrying");
    }
    if (!response.ok) throw new DZShipError(`DZShip request failed (${response.status})`);
    return response.json() as Promise<unknown>;
  }

  const supported = courier === "sandbox"
    ? { stopDesks: true, rates: true, labels: true, cancellation: true }
    : capabilities;
  return {
    id: `dzship:${courier}`,
    capabilities: { ...supported, webhooks: false, polling: true },
    async createParcel(request: CarrierCreateRequest) {
      if (!request.reference || request.recipient.wilayaCode < 1 || request.recipient.wilayaCode > 58) {
        throw new DZShipError("A valid order reference and supported wilaya are required");
      }
      const result = created.parse(await post("/v1/orders", {
        order: {
          reference: request.reference, recipient: request.recipient,
          deliveryType: request.deliveryType, stopDeskId: request.stopDeskId,
          productList: request.productList, codAmount: request.codAmountDzd,
        },
      }));
      if (result.reference !== request.reference) {
        throw new DZShipError("DZShip returned a different order reference; reconcile before retrying");
      }
      return { parcelId: result.trackingNumber, trackingNumber: result.trackingNumber };
    },
    async trackParcel(trackingNumber: string) {
      const result = tracked.parse(await post("/v1/track", { trackingNumber }));
      if (result.trackingNumber !== trackingNumber) {
        throw new DZShipError("DZShip returned tracking for another parcel");
      }
      return result.events.map((event) => ({
        state: event.status, occurredAt: event.timestamp ?? null, situation: event.rawStatus ?? null,
      }));
    },
    async getRate(wilayaCode, deliveryType) {
      if (!supported.rates) throw new DZShipError("Courier does not support rates");
      if (wilayaCode < 1 || wilayaCode > 58) throw new DZShipError("Unsupported wilaya");
      const result = rate.parse(await post("/v1/rates", { query: { toWilaya: wilayaCode, deliveryType } }));
      return { deliveryFeeDzd: result.deliveryFee, returnFeeDzd: result.returnFee ?? null };
    },
    async listDesks(wilayaCode) {
      if (!supported.stopDesks) throw new DZShipError("Courier does not support stop desks");
      if (wilayaCode < 1 || wilayaCode > 58) throw new DZShipError("Unsupported wilaya");
      return z.array(desk).parse(await post("/v1/desks", { wilayaCode })).map((item) => ({
        id: item.id, name: item.name, address: item.address ?? null,
      }));
    },
    async getLabel(trackingNumber) {
      if (!supported.labels) throw new DZShipError("Courier does not support labels");
      const result = label.parse(await post("/v1/label", { trackingNumber }));
      if (result.format === "zpl") throw new DZShipError("Thermal ZPL label requires a separate printer path");
      return result.format === "url" ? { url: result.url ?? result.data } : { pdf: Uint8Array.from(atob(result.data), (c) => c.charCodeAt(0)) };
    },
    async cancelParcel(trackingNumber) {
      if (!supported.cancellation) throw new DZShipError("Courier does not support cancellation");
      await post("/v1/cancel", { trackingNumber });
    },
  };
}

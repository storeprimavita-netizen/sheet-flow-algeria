/** Server-side carrier boundary. Provider-specific credentials never enter these DTOs. */
export type CarrierCapabilities = Readonly<{
  stopDesks: boolean;
  rates: boolean;
  labels: boolean;
  cancellation: boolean;
  webhooks: boolean;
  polling: boolean;
}>;

export type CarrierParcel = Readonly<{
  parcelId: string;
  trackingNumber: string | null;
}>;

export type CarrierTrackingEvent = Readonly<{
  state: string;
  occurredAt: string | null;
  situation: string | null;
}>;

export type CarrierRate = Readonly<{
  deliveryFeeDzd: number;
  returnFeeDzd: number | null;
}>;

export type CarrierDesk = Readonly<{
  id: string;
  name: string;
  address: string | null;
}>;

/** A create request needs a persisted, unique order reference before network I/O. */
export type CarrierCreateRequest = Readonly<{
  reference: string;
  recipient: {
    fullName: string;
    phone: string;
    phoneAlt?: string;
    wilayaCode: number;
    communeName: string;
    addressLine?: string;
  };
  deliveryType: "home" | "stopdesk";
  stopDeskId?: string;
  productList: string;
  codAmountDzd: number;
}>;

/** Unsupported operations must be absent, never silently simulated. */
export interface CarrierProvider {
  readonly id: string;
  readonly capabilities: CarrierCapabilities;
  createParcel(request: CarrierCreateRequest): Promise<CarrierParcel>;
  trackParcel(parcelId: string): Promise<readonly CarrierTrackingEvent[]>;
  getRate?(wilayaCode: number, deliveryType: "home" | "stopdesk"): Promise<CarrierRate>;
  listDesks?(wilayaCode: number): Promise<readonly CarrierDesk[]>;
  getLabel?(parcelId: string): Promise<{ url?: string; pdf?: Uint8Array }>;
  cancelParcel?(parcelId: string): Promise<void>;
}

import { publicSettingsSchema, waLink } from "./settings";

/** Validate the contact independently; an unrelated malformed public setting cannot hide it. */
export function checkoutWhatsApp(settings: unknown): string | null {
  const value = settings && typeof settings === "object" && "whatsapp" in settings ? settings.whatsapp : undefined;
  const parsed = publicSettingsSchema.shape.whatsapp.safeParse(value);
  return parsed.success && parsed.data ? waLink(parsed.data) : null;
}

/** External contact targets received by public renderers have one fixed origin and digits only. */
export function checkoutContact(value: unknown): string | null {
  return typeof value === "string" && /^https:\/\/wa\.me\/[0-9]{8,15}$/.test(value) ? value : null;
}

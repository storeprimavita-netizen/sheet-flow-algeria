import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);

/** D46: Africa/Algiers is UTC+1. Never parse an operator's local machine zone. */
export function callbackInstant(day: unknown, clock: unknown): string | null {
  if (!date.safeParse(day).success || !time.safeParse(clock).success) return null;
  const value = new Date(`${day}T${clock}:00+01:00`);
  if (!Number.isFinite(value.getTime())) return null;
  const parts = new Date(value.getTime() + 3_600_000).toISOString();
  return parts.slice(0, 10) === day && parts.slice(11, 16) === clock ? value.toISOString() : null;
}

export function callbackFields(value: string | null | undefined) {
  if (!value) return { date: "", time: "" };
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return { date: "", time: "" };
  const local = new Date(instant + 3_600_000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

export function algiersDayBounds(now: Date) {
  const day = callbackFields(now.toISOString()).date;
  const start = callbackInstant(day, "00:00")!;
  return { start, end: new Date(Date.parse(start) + 86_400_000).toISOString() };
}

/** Display uses the same explicit zone as scheduling, even for operators abroad. */
export function formatCallback(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Algiers", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}

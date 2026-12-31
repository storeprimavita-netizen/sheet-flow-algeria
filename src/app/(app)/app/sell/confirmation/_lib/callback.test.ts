import { describe, expect, test } from "vitest";
import { algiersDayBounds, callbackFields, callbackInstant, formatCallback } from "./callback";

describe("explicit Algiers callback instants", () => {
  test("converts independently from the process timezone, including a previous UTC day", () => {
    expect(callbackInstant("2026-12-30", "00:30")).toBe("2026-12-29T23:30:00.000Z");
    expect(callbackInstant("2026-12-29", "23:45")).toBe("2026-12-29T22:45:00.000Z");
    expect(callbackFields("2026-12-29T23:30:00.000Z")).toEqual({ date: "2026-12-30", time: "00:30" });
    expect(formatCallback("2026-12-29T23:30:00.000Z")).toBe("30/12/2026, 00:30");
  });
  test("rejects normalized invalid dates, malformed, missing or out of range times", () => {
    for (const day of ["2026-02-30", "2026-13-01", "2026-00-01", "2026-2-3", "", null]) expect(callbackInstant(day, "12:00")).toBeNull();
    for (const time of ["24:00", "12:60", "2:30", "", null]) expect(callbackInstant("2026-12-29", time)).toBeNull();
    expect(callbackFields("invalid")).toEqual({ date: "", time: "" });
  });
  test("day bounds cross midnight in Algiers with an exclusive next-day end", () => {
    expect(algiersDayBounds(new Date("2026-12-29T23:00:00Z"))).toEqual({ start: "2026-12-29T23:00:00.000Z", end: "2026-12-30T23:00:00.000Z" });
    expect(algiersDayBounds(new Date("2026-12-29T22:59:59Z"))).toEqual({ start: "2026-12-28T23:00:00.000Z", end: "2026-12-29T23:00:00.000Z" });
  });
});

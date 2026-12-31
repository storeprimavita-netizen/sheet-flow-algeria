import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { expect, test, vi } from "vitest";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";
vi.mock("./actions", () => ({ updateMetaSettings: vi.fn() }));
import { TrackingSettingsForm } from "./settings-form";

test.each(["en", "ar"] as const)("settings render write-only credentials and labeled validation controls in %s", locale => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : ar} timeZone="Africa/Algiers">
      <TrackingSettingsForm view={{
        storeId: "store", datasetId: "123", version: "v25.0", enabled: true, lifecycle: true,
        trigger: "submit", hasToken: true, hasCode: true, updatedAt: null,
      }} />
    </NextIntlClientProvider>,
  );
  expect(html).toContain('aria-labelledby="meta-settings-title"');
  expect(html).toContain('name="dataset"');
  expect(html).toContain('pattern="[0-9]{1,32}"');
  expect(html).toContain('pattern="v[0-9]{1,3}[.][0-9]+"');
  for (const name of ["token", "code"]) {
    const input = html.match(/<input[^>]+>/g)?.find(element => element.includes('name="' + name + '"'));
    expect(input).toBeTruthy();
    expect(input).toContain('type="password"');
    expect(input).not.toMatch(/value="[^"]+"/);
  }
  expect(html).toContain('name="clearCode"');
  expect(html).not.toContain("metaSettings.");
});

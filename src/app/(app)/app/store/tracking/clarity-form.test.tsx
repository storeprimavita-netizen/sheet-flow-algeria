import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { expect, test, vi } from "vitest";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";
vi.mock("./clarity-actions", () => ({ updateClarity: vi.fn() }));
import { ClarityForm } from "./clarity-form";

test.each(["en", "ar"] as const)("Clarity configuration renders localized controls and a safe project dashboard in %s", locale => {
  const html = renderToStaticMarkup(<NextIntlClientProvider locale={locale} messages={locale === "en" ? en : ar} timeZone="Africa/Algiers">
    <ClarityForm storeId="synthetic" projectId="abc1234567" updatedAt={null} />
  </NextIntlClientProvider>);
  expect(html).toContain('aria-labelledby="clarity-title"');
  expect(html).toContain('name="project"');
  expect(html).toContain('pattern="[a-z0-9]{5,32}"');
  expect(html).toContain('href="https://clarity.microsoft.com/projects/view/abc1234567/dashboard"');
  expect(html).toContain('rel="noopener noreferrer"');
  expect(html).not.toContain("clarity.purpose");
  // React emits its local server-action replay helper in SSR form markup.
  // The administration form must never inject the third-party recorder.
  expect(html).not.toMatch(/<script[^>]*src=/);
  expect(html).not.toContain("clarity.ms/tag");
});

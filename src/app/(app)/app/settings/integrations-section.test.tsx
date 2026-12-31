import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Tables } from "@/lib/supabase/database.types";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";
const fixture = vi.hoisted(() => ({ locale: "en" as "en" | "ar", save: vi.fn(), send: vi.fn() }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => createTranslator({ locale: fixture.locale, messages: fixture.locale === "en" ? en : ar }) }));
vi.mock("./actions", () => ({ saveIntegration: fixture.save, sendTestWebhookEvent: fixture.send }));
import { IntegrationsSection } from "./integrations-section";

const config = (provider: Tables<"integration_configs">["provider"], secret: string | null): Tables<"integration_configs"> => ({
  workspace_id: "synthetic-workspace", provider, secret, config: { store_domain: provider + ".fixture.invalid" },
  is_active: true, updated_at: "2026-12-01T00:00:00Z", last_event_at: secret ? "2026-12-01T00:00:00Z" : null,
});
const configs = [config("shopify", "SYNTHETIC_SHOPIFY_TOKEN"), config("lightfunnels", null), config("zrexpress", "SYNTHETIC_ZR_TOKEN")];
async function markup() {
  const content = await IntegrationsSection({ configs, baseUrl: "https://app.fixture.invalid", locale: fixture.locale });
  return renderToStaticMarkup(<NextIntlClientProvider locale={fixture.locale} messages={fixture.locale === "en" ? en : ar} timeZone="Africa/Algiers">{content}</NextIntlClientProvider>);
}

beforeEach(() => { vi.clearAllMocks(); });
describe.each(["en", "ar"] as const)("Legacy imports disclosure in %s", locale => {
  test("is closed by default with a plain, labeled native summary", async () => {
    fixture.locale = locale;
    const html = await markup();
    const messages = locale === "en" ? en : ar;
    const opening = html.match(/<details\b[^>]*>/)?.[0];
    expect(opening).toContain('id="legacy-imports"');
    expect(opening).toContain('aria-describedby="legacy-imports-description"');
    expect(opening).not.toMatch(/\sopen(?:[\s=>]|$)/);
    const summary = html.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/)?.[1];
    expect(summary).toBe(messages.legacyImports.title);
    expect(summary).not.toMatch(/<h[1-6]/);
    expect(html).toContain(messages.legacyImports.description);
    expect(html).toContain('aria-labelledby="integrations-title"');
  });
  test("preserves both provider forms, webhook links, health and write-only secrets", async () => {
    fixture.locale = locale;
    const html = await markup();
    const forms = html.match(/<form\b[\s\S]*?<\/form>/g) ?? [];
    expect(forms).toHaveLength(2);
    for (const provider of ["shopify", "lightfunnels"]) {
      const form = forms.find(value => value.includes('name="provider" value="' + provider + '"'));
      expect(form).toBeTruthy();
      expect(form).toContain("https://app.fixture.invalid/api/webhooks/" + provider);
      expect(form).toContain('value="' + provider + '.fixture.invalid"');
      expect(form).toContain('name="store_domain"');
      const secret = form!.match(/<input\b[^>]*name="secret"[^>]*>/)?.[0];
      expect(secret).toContain('type="password"');
      expect(secret).not.toMatch(/\svalue=/);
      const testButton = form!.match(/<button\b[\s\S]*?<\/button>/g)?.find(value => value.includes((locale === "en" ? en : ar).settings.sendTestEvent));
      expect(testButton).toBeTruthy();
      if (provider === "shopify") expect(testButton).not.toMatch(/\sdisabled(?:=""|(?=[\s>]))/);
      else expect(testButton).toContain('disabled=""');
    }
    expect(html).toContain((locale === "en" ? en : ar).settings.healthy);
    expect(html).toContain((locale === "en" ? en : ar).settings.neverReceived);
    expect(html).not.toContain("SYNTHETIC_SHOPIFY_TOKEN");
    expect(html).not.toContain("SYNTHETIC_ZR_TOKEN");
    expect(html).not.toContain("/api/webhooks/zrexpress");
    expect(fixture.save).not.toHaveBeenCalled();
    expect(fixture.send).not.toHaveBeenCalled();
  });
});

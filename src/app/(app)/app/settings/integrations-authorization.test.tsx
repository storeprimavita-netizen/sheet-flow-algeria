import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
const auth = vi.hoisted(() => ({ profile: vi.fn(), getProfile: vi.fn(), requireAdmin: vi.fn(), client: vi.fn() }));
vi.mock("@/lib/rbac", () => ({ requireAdminProfile: auth.profile, getProfile: auth.getProfile, requireAdmin: auth.requireAdmin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: auth.client }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn() }));
import { replayWebhookEvent, saveIntegration, sendTestWebhookEvent } from "./actions";
import SettingsLayout from "./layout";

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", vi.fn()); });
afterEach(() => vi.unstubAllGlobals());
describe("legacy import administration keeps its authorization boundary", () => {
  test.each(["confirmation_agent", "delivery_agent"])("%s cannot render settings or invoke integration mutations", async role => {
    auth.getProfile.mockResolvedValue({ workspaceId: "synthetic", role });
    auth.requireAdmin.mockRejectedValue(new Error("Redirected to role home"));
    auth.profile.mockRejectedValue(new Error("Forbidden"));
    await expect(SettingsLayout({ children: "PRIVATE_CONFIG" })).rejects.toThrow("Redirected to role home");
    expect(auth.requireAdmin).toHaveBeenCalledWith("/app/my-day");
    const form = new FormData();
    form.set("provider", "shopify");
    form.set("store_domain", "synthetic.fixture.invalid");
    form.set("secret", "SYNTHETIC_LOCAL_SECRET");
    await expect(saveIntegration(form)).rejects.toThrow("Forbidden");
    await expect(sendTestWebhookEvent(form)).rejects.toThrow("Forbidden");
    await expect(replayWebhookEvent("synthetic-event")).rejects.toThrow("Forbidden");
    expect(auth.client).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
  test("an absent profile cannot enter the settings section", async () => {
    auth.getProfile.mockResolvedValue(null);
    await expect(SettingsLayout({ children: "PRIVATE_CONFIG" })).rejects.toMatchObject({ digest: expect.stringContaining("/no-access") });
    expect(auth.requireAdmin).not.toHaveBeenCalled();
    expect(auth.client).not.toHaveBeenCalled();
  });
  test("an authorized administrator retains access to the settings section", async () => {
    auth.getProfile.mockResolvedValue({ workspaceId: "synthetic", role: "admin" });
    auth.requireAdmin.mockResolvedValue(undefined);
    await expect(SettingsLayout({ children: "ADMIN_SETTINGS" })).resolves.toBe("ADMIN_SETTINGS");
  });
});

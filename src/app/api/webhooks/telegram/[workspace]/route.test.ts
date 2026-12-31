import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createHash } from "node:crypto";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";

const mocks = vi.hoisted(() => ({ config: vi.fn(), rpc: vi.fn(), admin: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.admin }));
vi.mock("@/lib/integrations/team-notifications", () => ({ telegramConfig: mocks.config }));
import { POST } from "./route";

const workspace = "11111111-1111-4111-8111-111111111111";
const secret = "synthetic_webhook_secret_123456";
const context = { params: Promise.resolve({ workspace }) };
const update = (text: string, language = "en", chat: Record<string, unknown> = { id: 12345, type: "private" }) => ({
  update_id: 1, message: { chat, text, from: { language_code: language } },
});
const request = (body: unknown, header: string | null = secret, contentType = "application/json") => new Request("http://localhost/api/webhooks/telegram/" + workspace, {
  method: "POST", headers: { "content-type": contentType, ...(header ? { "x-telegram-bot-api-secret-token": header } : {}) },
  body: typeof body === "string" ? body : JSON.stringify(body),
});
describe("Telegram webhook authentication, input and help boundaries", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    mocks.admin.mockReset().mockResolvedValue({ rpc: mocks.rpc });
    mocks.config.mockReset().mockResolvedValue({ webhookSecret: secret });
    mocks.rpc.mockReset().mockImplementation(() => ({ throwOnError: async () => ({ data: true, error: null }) }));
  });
  afterEach(() => vi.unstubAllEnvs());

  test("rejects invalid identity and missing headers before accessing configuration", async () => {
    expect((await POST(request("{}", null), context)).status).toBe(401);
    expect((await POST(request("{}"), { params: Promise.resolve({ workspace: "bad" }) })).status).toBe(401);
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  test("verifies the workspace secret before reading a malformed or oversized body", async () => {
    expect((await POST(request("{", "wrong"), context)).status).toBe(401);
    expect((await POST(request("a".repeat(20000), "wrong"), context)).status).toBe(401);
    expect(mocks.config).toHaveBeenCalledWith(expect.anything(), workspace);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  test("bounds the actual streamed body and handles malformed JSON and content types", async () => {
    expect((await POST(request("a".repeat(16385)), context)).status).toBe(413);
    expect((await POST(request("{"), context)).status).toBe(400);
    expect((await POST(request("{}", secret, "text/plain"), context)).status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  test("ignores group, unsafe identifier and overlong message updates", async () => {
    for (const body of [update("hello", "en", { id: -1, type: "group" }), update("hello", "en", { id: Number.MAX_SAFE_INTEGER + 1, type: "private" }), update("x".repeat(257))]) {
      expect(await (await POST(request(body), context)).json()).toEqual({ ok: true });
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  test("hashes start codes and scopes unlinking to the authenticated workspace and private chat", async () => {
    const code = "a".repeat(43);
    expect((await POST(request(update("/start " + code)), context)).status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("consume_telegram_link", { p_workspace: workspace, p_chat: "12345", p_digest: createHash("sha256").update(code).digest("hex") });
    expect((await POST(request(update("/stop")), context)).status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("stop_telegram_chat", { p_workspace: workspace, p_chat: "12345" });
  });
  test("responds with fixed localized help only after a durable linked-chat throttle claim", async () => {
    for (const [language, text] of [["en", en.notificationUi.telegramHelp], ["ar-DZ", ar.notificationUi.telegramHelp]]) {
      const response = await POST(request(update("<script>private text</script>", language)), context);
      expect(await response.json()).toEqual({ method: "sendMessage", chat_id: 12345, text });
    }
    expect(mocks.rpc).toHaveBeenCalledWith("claim_telegram_help", { p_workspace: workspace, p_chat: "12345" });
    mocks.rpc.mockImplementation(() => ({ throwOnError: async () => ({ data: false, error: null }) }));
    expect(await (await POST(request(update("repeat")), context)).json()).toEqual({ ok: true });
  });
  test("preview and development never return a delivery method", async () => {
    for (const [node, vercel] of [["production", "preview"], ["development", "production"]]) {
      vi.stubEnv("NODE_ENV", node); vi.stubEnv("VERCEL_ENV", vercel);
      expect(await (await POST(request(update("unknown")), context)).json()).toEqual({ ok: true });
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  test("sanitizes backend failures and asks Telegram to retry instead of acknowledging lost processing", async () => {
    mocks.rpc.mockImplementation(() => ({ throwOnError: async () => { throw new Error("sensitive backend material"); } }));
    const response = await POST(request(update("/stop")), context);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false });
  });
});

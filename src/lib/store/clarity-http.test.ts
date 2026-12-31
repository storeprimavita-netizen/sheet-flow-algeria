import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { deleteWorkspaces } from "@/lib/test-cleanup";
import { createServerClient } from "@supabase/ssr";
import { otherWorkspaceAdmin } from "@/lib/integrations/carrier-test-fixtures";

const base = process.env.CLARITY_E2E_URL;
const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;
describe.skipIf(!base || !url || !service || !anon || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("Clarity public HTTP integration", () => {
  const db = createClient<Database>(url!, service!, { auth: { persistSession: false } });
  const slug = "clarity-http-" + crypto.randomUUID().slice(0, 8);
  let workspace = "";
  let owner: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  beforeAll(async () => {
    owner = await otherWorkspaceAdmin(db, url!, anon!);
    workspace = owner.workspaceId;
    const store = (await db.from("stores").insert({ workspace_id: workspace, slug, name: "Synthetic Clarity store", status: "live" }).select("id").single().throwOnError()).data!.id;
    const product = (await db.from("products").insert({ workspace_id: workspace, name: "Synthetic item", sale_price: 4000, stock: 10 }).select("id").single().throwOnError()).data!.id;
    await db.from("store_pages").insert({ workspace_id: workspace, store_id: store, product_id: product, title: "Synthetic item", slug: "item", kind: "product", status: "published" }).throwOnError();
    // Submit the real admin form: this also invalidates the existing published-slug
    // cache, as a real configuration workflow does. Direct fixture SQL cannot do so.
    const jar = new Map<string, string>();
    const sessionClient = createServerClient(url!, anon!, { cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: values => values.forEach(value => jar.set(value.name, value.value)),
    } });
    const session = (await owner.client.auth.getSession()).data.session!;
    expect((await sessionClient.auth.setSession(session)).error).toBeNull();
    const cookie = [...jar].map(([name, value]) => name + "=" + value).join("; ");
    const target = new URL("/app/store/tracking?store=" + store, base!);
    const settings = await fetch(target, { headers: { cookie } });
    expect(settings.status).toBe(200);
    const html = await settings.text();
    const markup = html.match(/<form\b[^>]*aria-labelledby="clarity-title"[^>]*>[\s\S]*?<\/form>/)?.[0];
    expect(markup).toBeTruthy();
    const unescape = (value: string) => value.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    const form = new FormData();
    for (const input of markup!.match(/<input\b[^>]*>/g) ?? []) {
      const name = input.match(/name="([^"]+)"/)?.[1];
      const value = input.match(/value="([^"]*)"/)?.[1] ?? "";
      if (name?.startsWith("$ACTION")) form.append(unescape(name), unescape(value));
    }
    expect([...form.keys()].length).toBeGreaterThan(0);
    form.set("project", "synthetic123");
    const saved = await fetch(target, { method: "POST", headers: { cookie, origin: target.origin }, body: form });
    expect(saved.status).toBe(200);
    // The action response streams an unused page render. Persistence is verified
    // independently below; do not hold the fixture open for that unused stream.
    await saved.body?.cancel();
    expect((await db.from("store_analytics_configs").select("clarity_project_id").eq("store_id", store).single().throwOnError()).data?.clarity_project_id).toBe("synthetic123");
  });
  afterAll(async () => { if (owner) await owner.dispose(); else if (workspace) expect((await deleteWorkspaces(db, [workspace])).error).toBeNull(); });
  test("home and collection expose an optional independent consent choice without embedding an external recorder", async () => {
    for (const path of ["/s/" + slug, "/s/" + slug + "/collections/all"]) {
      const response = await fetch(new URL(path, base!));
      expect(response.status).toBe(200);
      const html = await response.text();
      expect(html).toContain("Microsoft Clarity");
      expect(html).toContain("مستقلة عن إعلانات ميتا");
      expect(html).not.toMatch(/<script[^>]*src="https:\/\/www\.clarity\.ms/);
    }
  });
  test("actual product HTML masks the customer form and administration redirects without recorder markup", async () => {
    const response = await fetch(new URL("/s/" + slug + "/item", base!));
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toMatch(/<form[^>]*data-clarity-mask="true"[^>]*class="store-form"/);
    expect(html).toContain("Microsoft Clarity");
    const admin = await fetch(new URL("/app/store/tracking", base!), { redirect: "manual" });
    expect(admin.status).toBe(307);
    expect(admin.headers.get("location")).toContain("/login");
    expect(await admin.text()).not.toContain("clarity.ms/tag");
    expect((await fetch(new URL("/s/" + slug + "/missing-page", base!))).status).toBe(404);
    for (const path of ["/s/" + slug + "/collections/all?page=0", "/s/" + slug + "/policies/missing-policy", "/s/absent-" + slug]) {
      expect((await fetch(new URL(path, base!))).status, path).toBe(404);
    }
  });
});

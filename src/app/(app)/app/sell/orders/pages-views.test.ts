import { beforeEach, describe, expect, test, vi } from "vitest";
// Load real modules during collection: timed cases verify page/query behavior,
// rather than charging Vite's first transformation of the client tree to case 1.
import ConfirmationPage from "../confirmation/page";
import ShippingPage from "../shipping/page";
import AllOrdersPage from "./(list)/page";

const calls: string[] = [];
let views: unknown[] = [];

function builder(table: string): Record<string, unknown> {
  const q: Record<string, unknown> = {};
  const log = table === "orders" ? calls : [];
  for (const m of ["select", "eq", "in", "or", "gte", "lte", "neq", "order", "range", "is", "not", "lt", "limit"]) {
    q[m] = (...a: unknown[]) => (log.push(`${m}:${a.map((x) => (Array.isArray(x) ? x.join("|") : String(x))).join("=")}`), q);
  }
  q.then = (res: (v: unknown) => unknown) => res({ data: [], count: 0, error: null });
  return q;
}

vi.mock("next-intl/server", () => ({ getLocale: async () => "en", getTranslations: async () => (k: string) => k }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: (t: string) => builder(t) }) }));
vi.mock("@/lib/rbac", () => ({ isCurrentUserAdmin: async () => false, getProfile: async () => ({ role: "confirmation_agent", workspaceId: "ws" }), getUser: async () => ({ id: "user" }), requireProfile: async () => ({ workspaceId: "ws" }) }));
vi.mock("@/lib/option-sets", () => ({ getOptionSet: async () => [] }));
vi.mock("../_lib/swap-links", () => ({ swapTargets: async () => new Map() }));
vi.mock("./_lib/swap-links", () => ({ swapTargets: async () => new Map() }));
vi.mock("./_lib/views-data", async (orig) => ({
  ...(await orig<typeof import("./_lib/views-data")>()),
  listViews: async () => ({ views }),
}));

function hasType(node: unknown, name: string): boolean {
  if (Array.isArray(node)) return node.some((n) => hasType(n, name));
  if (!node || typeof node !== "object") return false;
  const el = node as { type?: { name?: string }; props?: { children?: unknown } };
  return el.type?.name === name || hasType(el.props?.children, name);
}

const ADMIN_VIEW = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  calls.length = 0;
  views = [];
});

describe("order pages and views", () => {
  test("callback due uses the same eligibility/read for table and board, with stable time and ID ordering", async () => {
    views = [{ id: ADMIN_VIEW, name: "Callbacks due", emoji: null, scope: "confirmation", seed_key: "callbacks_due", shared: true, position: 3, layout: "table", config: { queue_slice: "callbacks_due" } }];
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-29T23:30:00Z"));
    try {
      await ConfirmationPage({ searchParams: Promise.resolve({ view: ADMIN_VIEW }) });
      expect(calls).toContain("eq:delivery_status=wait_for_deposit");
      expect(calls).toContain("is:zr=null");
      expect(calls).toContain("not:callback_at=is=null");
      expect(calls).toContain("lte:callback_at=2026-12-29T23:30:00.000Z");
      expect(calls.findIndex(call => call.startsWith("order:callback_at="))).toBeLessThan(calls.findIndex(call => call.startsWith("order:id=")));
      expect(calls.at(-1)).toBe("limit:1000");
      const tableRead = [...calls]; calls.length = 0;
      await ConfirmationPage({ searchParams: Promise.resolve({ view: ADMIN_VIEW, layout: "kanban" }) });
      expect(calls).toEqual(tableRead);
    } finally { vi.useRealTimers(); }
  });
  test("today confirmed replaces the actionable gate and applies one Algiers history existence filter", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-29T23:30:00Z"));
    try {
      await ConfirmationPage({ searchParams: Promise.resolve({ queue_slice: "confirmed_today" }) });
      expect(calls).toContain("eq:confirmation_status=confirmed");
      expect(calls).toContain("not:confirmed_history=is=null");
      expect(calls).toContain("not:confirmed_history.from_status=is=null");
      expect(calls).toContain("gte:confirmed_history.created_at=2026-12-29T23:00:00.000Z");
      expect(calls).toContain("lt:confirmed_history.created_at=2026-12-30T23:00:00.000Z");
      expect(calls.some(call => call.startsWith("in:confirmation_status="))).toBe(false);
      expect(calls.filter(call => call.startsWith("select:") && call.includes("confirmed_history"))).toHaveLength(1);
    } finally { vi.useRealTimers(); }
  });
  test("Confirmation uses the seeded board and a URL table override without changing its orders query", async () => {
    views = [{
      id: ADMIN_VIEW, name: "Kanban by status", emoji: null, scope: "confirmation",
      seed_key: "kanban_by_status", shared: true, position: 2, layout: "kanban", config: {},
    }];
    const Page = ConfirmationPage;
    const board = await Page({ searchParams: Promise.resolve({ view: ADMIN_VIEW }) });
    expect(hasType(board, "OrderKanban")).toBe(true);
    const boardRead = [...calls];
    calls.length = 0;
    const table = await Page({ searchParams: Promise.resolve({ view: ADMIN_VIEW, layout: "table" }) });
    expect(hasType(table, "ConfirmationTable")).toBe(true);
    expect(calls).toEqual(boardRead);
  });

  test("Shipping accepts the old board address and keeps non-admins read-only", async () => {
    const Page = ShippingPage;
    const board = await Page({ searchParams: Promise.resolve({ view: "kanban" }) });
    expect(hasType(board, "InvalidViewNotice")).toBe(false);
    expect(findProps(board, "OrderKanban")).toMatchObject({ scope: "shipping", isAdmin: false });
  });
  test("a confirmation-only queue slice cannot replace Shipping or All page boundaries", async () => {
    await ShippingPage({ searchParams: Promise.resolve({ queue_slice: "confirmed_today" }) });
    expect(calls).toContain("eq:confirmation_status=confirmed");
    expect(calls.some(call => call.includes("confirmed_history") || call.includes("callback_at"))).toBe(false);
    calls.length = 0;
    await AllOrdersPage({ searchParams: Promise.resolve({ queue_slice: "callbacks_due" }) });
    expect(calls.some(call => call.includes("confirmed_history") || call.includes("callback_at"))).toBe(false);
  });

  test("All board uses the same bounded page read as the table", async () => {
    const Page = AllOrdersPage;
    const board = await Page({ searchParams: Promise.resolve({ layout: "kanban", page: "2" }) });
    expect(hasType(board, "OrderKanban")).toBe(true);
    expect(calls).toContain("range:25=49");
  });

  test("delivery filters confirmed whatever the view says", async () => {
    views = [
      { id: ADMIN_VIEW, name: "V", emoji: null, scope: "shipping", seed_key: null, shared: true, position: 0, layout: "table", config: { confirmation_status: ["no_answer"] } },
    ];
    const Page = ShippingPage;
    await Page({ searchParams: Promise.resolve({ view: ADMIN_VIEW, confirmation_status: "cancelled" }) });
    const conf = calls.map((c, i) => [c, i] as const).filter(([c]) => c.startsWith("eq:confirmation_status="));
    expect(conf.at(-1)?.[0]).toBe("eq:confirmation_status=confirmed");
    // the page filter comes after the view filter, so a view can only narrow
    const viewIn = calls.findIndex((c) => c.startsWith("in:confirmation_status="));
    expect(conf.at(-1)![1]).toBeGreaterThan(viewIn);
  });

  test("agent opening an admin's ?view on all gets no view filter", async () => {
    views = []; // RLS: the agent's list does not contain the admin's private view
    const Page = AllOrdersPage;
    const el = await Page({ searchParams: Promise.resolve({ view: ADMIN_VIEW }) });
    expect(calls.some((c) => /^(in|eq|or|gte|lte):/.test(c))).toBe(false);
    expect(hasType(el, "InvalidViewNotice")).toBe(true);
  });
});

function findProps(node: unknown, name: string): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findProps(n, name);
      if (r) return r;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  const el = node as { type?: { name?: string }; props?: Record<string, unknown> };
  if (el.type?.name === name) return el.props ?? null;
  return findProps(el.props?.children, name);
}

describe("status filter options", () => {
  const values = (el: unknown) => (findProps(el, "QueueFilterBar")!.statusOptions as { value: string }[]).map((o) => o.value);

  test("confirmation offers only actionable statuses unless show=all", async () => {
    const Page = ConfirmationPage;
    const def = values(await Page({ searchParams: Promise.resolve({}) }));
    expect(def).not.toContain("cancelled");
    expect(def).toContain("no_answer");
    expect(values(await Page({ searchParams: Promise.resolve({ show: "all" }) }))).toContain("cancelled");
  });

  test("delivery offers no terminal status unless show=all", async () => {
    const Page = ShippingPage;
    expect(values(await Page({ searchParams: Promise.resolve({}) }))).not.toContain("delivered");
    expect(values(await Page({ searchParams: Promise.resolve({ show: "all" }) }))).toContain("delivered");
  });

  test("delivery without show=all leaves out swap, returned and cancelled", async () => {
    const Page = ShippingPage;
    const v = values(await Page({ searchParams: Promise.resolve({}) }));
    for (const s of ["swap", "returned", "cancelled"]) expect(v).not.toContain(s);
  });

  test("confirmation never lists confirmed", async () => {
    const Page = ConfirmationPage;
    expect(values(await Page({ searchParams: Promise.resolve({}) }))).not.toContain("confirmed");
    expect(values(await Page({ searchParams: Promise.resolve({ show: "all" }) }))).not.toContain("confirmed");
  });
});

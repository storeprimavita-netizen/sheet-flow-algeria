import { beforeEach, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ admin: vi.fn(), client: vi.fn(), from: vi.fn() }));
vi.mock("@/app/(app)/app/store/_lib/data", () => ({ requireStoreAdmin: mocks.admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
import { getEventDiagnostics } from "./data";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.admin.mockResolvedValue({ workspaceId: "workspace" });
  mocks.client.mockResolvedValue({ from: mocks.from });
});

test("authorization runs before the database is accessed", async () => {
  mocks.admin.mockRejectedValue(new Error("NOT_FOUND"));
  await expect(getEventDiagnostics({})).rejects.toThrow("NOT_FOUND");
  expect(mocks.client).not.toHaveBeenCalled();
});

test("malformed pagination and state filters cannot reach the database", async () => {
  for (const input of [{ page: "-1" }, { page: "9999999" }, { status: "unknown" }, { store: "not-an-id" }]) {
    await expect(getEventDiagnostics(input)).rejects.toThrow("NOT_FOUND");
  }
  expect(mocks.client).not.toHaveBeenCalled();
});

test("another store identifier is refused before events are queried", async () => {
  const stores = { eq: vi.fn().mockReturnThis(), order: vi.fn() };
  stores.order.mockReturnValueOnce(stores).mockResolvedValueOnce({ data: [{ id: "mine", name: "Mine" }], error: null });
  mocks.from.mockReturnValue({ select: () => stores });
  await expect(getEventDiagnostics({ store: "00000000-0000-4000-8000-000000000001" })).rejects.toThrow("NOT_FOUND");
  expect(mocks.from).toHaveBeenCalledTimes(1);
  expect(stores.eq).toHaveBeenCalledWith("workspace_id", "workspace");
});

test("events are scoped and pagination retains an extra row only as the next-page indicator", async () => {
  const stores = { eq: vi.fn().mockReturnThis(), order: vi.fn() };
  stores.order.mockReturnValueOnce(stores).mockResolvedValueOnce({ data: [{ id: "mine", name: "Mine" }], error: null });
  const events = { eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range: vi.fn() };
  events.range.mockResolvedValue({ data: Array.from({ length: 51 }, (_, id) => ({ id })), error: null });
  const history = { eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({ data: [], error: null }) };
  mocks.from.mockImplementation((table: string) => ({ select: () =>
    table === "stores" ? stores : table === "tracking_events" ? events : history }));
  const result = await getEventDiagnostics({ page: "2", status: "failed" });
  expect(events.eq).toHaveBeenCalledWith("workspace_id", "workspace");
  expect(events.eq).toHaveBeenCalledWith("status", "failed");
  expect(events.range).toHaveBeenCalledWith(50, 100);
  expect(result.rows).toHaveLength(50);
  expect(result.hasMore).toBe(true);
  expect(history.eq).toHaveBeenCalledWith("workspace_id", "workspace");
  expect(history.in.mock.calls[0][1]).toHaveLength(50);
  expect(result.history).toEqual([]);
});

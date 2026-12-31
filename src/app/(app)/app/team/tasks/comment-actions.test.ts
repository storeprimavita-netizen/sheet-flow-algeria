import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), client: vi.fn(), from: vi.fn(), rpc: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/rbac", () => ({ requireAdminProfile: mocks.admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
import { addTaskComment, getTaskComments } from "./comment-actions";

const workspace = "11111111-1111-4111-8111-111111111111";
const task = "22222222-2222-4222-8222-222222222222";
const id = "33333333-3333-4333-8333-333333333333";
const actor = "44444444-4444-4444-8444-444444444444";
const at = "2026-12-01T10:00:00.000Z";
type Call = [string, ...unknown[]];
let calls: Call[] = [];
let taskExists = true;
function query(table: string) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order", "limit", "or", "in"]) {
    chain[method] = (...args: unknown[]) => { calls.push([table + "." + method, ...args]); return chain; };
  }
  const response = () => table === "tasks" ? { data: taskExists ? { id: task } : null, error: null }
    : table === "profiles" ? { data: [{ user_id: actor, display_name: "Synthetic member" }], error: null }
      : { data: [{ id, body: "Comment", created_at: at, author_id: actor }], error: null };
  chain.maybeSingle = async () => response();
  chain.then = (resolve: (result: unknown) => void) => resolve(response());
  return chain;
}
describe("task comment server action boundaries", () => {
  beforeEach(() => {
    calls = []; taskExists = true;
    mocks.admin.mockReset().mockResolvedValue({ workspaceId: workspace });
    mocks.from.mockReset().mockImplementation(query);
    mocks.rpc.mockReset().mockResolvedValue({ data: id, error: null });
    mocks.client.mockReset().mockResolvedValue({ from: mocks.from, rpc: mocks.rpc });
    mocks.revalidate.mockReset();
  });
  test("authorizes before parsing or accessing the database", async () => {
    mocks.admin.mockRejectedValue(new Error("Forbidden"));
    await expect(getTaskComments({ task })).rejects.toThrow("Forbidden");
    await expect(addTaskComment({ task, id, body: "Comment" })).rejects.toThrow("Forbidden");
    expect(mocks.client).not.toHaveBeenCalled();
  });
  test("rejects forged identity fields, control characters and malformed pagination before querying", async () => {
    expect(await addTaskComment({ task, id, body: "Comment", author_id: actor })).toEqual({ ok: false, error: "invalid" });
    expect(await addTaskComment({ task, id, body: "bad\u202etext" })).toEqual({ ok: false, error: "invalid" });
    expect(await getTaskComments({ task, cursor: { at: "2026-01-01),id.gt.anything", id } })).toEqual({ ok: false, error: "invalid" });
    expect(mocks.client).not.toHaveBeenCalled();
  });
  test("rejects a missing or foreign parent before reading comments or profiles", async () => {
    taskExists = false;
    expect(await getTaskComments({ task })).toEqual({ ok: false, error: "unavailable" });
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith("tasks");
    expect(calls).toContainEqual(["tasks.eq", "workspace_id", workspace]);
  });
  test("scopes every query, bounds results and returns display names without contact fields", async () => {
    expect(await getTaskComments({ task, cursor: { at, id } })).toEqual({ ok: true,
      rows: [{ id, body: "Comment", createdAt: at, authorName: "Synthetic member" }], cursor: null });
    expect(calls).toContainEqual(["task_comments.eq", "workspace_id", workspace]);
    expect(calls).toContainEqual(["task_comments.eq", "task_id", task]);
    expect(calls).toContainEqual(["task_comments.limit", 31]);
    expect(calls).toContainEqual(["task_comments.or", `created_at.lt.${at},and(created_at.eq.${at},id.lt.${id})`]);
    expect(calls).toContainEqual(["profiles.eq", "workspace_id", workspace]);
    expect(calls).toContainEqual(["profiles.select", "user_id,display_name"]);
  });
  test("sends only stable request identity, task and trimmed body to the authorized RPC", async () => {
    expect(await addTaskComment({ task, id, body: "  Comment  " })).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("add_task_comment", { p_id: id, p_task: task, p_body: "Comment" });
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/team/tasks");
  });
  test("does not expose backend errors or revalidate a failed save", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "sensitive" } });
    expect(await addTaskComment({ task, id, body: "Comment" })).toEqual({ ok: false, error: "unavailable" });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});

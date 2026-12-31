import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { otherWorkspaceAdmin } from "@/lib/integrations/carrier-test-fixtures";

const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;
describe.skipIf(!url || !service || !anon || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("task comment ownership and notification source", () => {
  let db: SupabaseClient<Database>;
  let owner: Awaited<ReturnType<typeof otherWorkspaceAdmin>>;
  let foreign: typeof owner;
  let agent: typeof owner;
  let task: string;
  let author: string;
  let assignee: string;
  beforeAll(async () => {
    db = createClient<Database>(url!, service!, { auth: { persistSession: false } });
    owner = await otherWorkspaceAdmin(db, url!, anon!);
    foreign = await otherWorkspaceAdmin(db, url!, anon!);
    agent = await otherWorkspaceAdmin(db, url!, anon!);
    author = (await owner.client.auth.getUser()).data.user!.id;
    assignee = (await agent.client.auth.getUser()).data.user!.id;
    expect((await db.from("profiles").update({ role: "confirmation_agent", workspace_id: owner.workspaceId }).eq("user_id", assignee)).error).toBeNull();
    const created = await db.from("tasks").insert({ workspace_id: owner.workspaceId, title: "Synthetic comment task", owner: assignee, created_by: author }).select("id").single();
    expect(created.error).toBeNull(); task = created.data!.id;
  });
  afterAll(async () => {
    // Tasks retain owner/creator FKs to auth.users. Remove this suite's parent
    // before disposing identities so a failed user deletion cannot leave an orphan.
    if (task) expect((await db.from("tasks").delete().eq("id", task).eq("workspace_id", owner.workspaceId)).error).toBeNull();
    if (agent) await agent.dispose();
    if (foreign) await foreign.dispose();
    if (owner) await owner.dispose();
    if (author) expect((await db.auth.admin.getUserById(author)).data.user).toBeNull();
    if (assignee) expect((await db.auth.admin.getUserById(assignee)).data.user).toBeNull();
  });

  test("persists one immutable comment under concurrent retry and emits no comment content", async () => {
    const id = crypto.randomUUID();
    const input = { p_id: id, p_task: task, p_body: "  Private internal text <script>untrusted</script>  " };
    const replies = await Promise.all([1, 2].map(() => owner.client.rpc("add_task_comment", input)));
    expect(replies.map(reply => reply.error)).toEqual([null, null]);
    expect(replies.map(reply => reply.data)).toEqual([id, id]);
    const comments = await owner.client.from("task_comments").select("id,body,author_id,workspace_id,task_id").eq("id", id);
    expect(comments.data).toEqual([{ id, body: input.p_body.trim(), author_id: author, workspace_id: owner.workspaceId, task_id: task }]);
    const events = await db.from("notifications").select("user_id,data").eq("workspace_id", owner.workspaceId).eq("event_key", "task-comment:" + id);
    expect(events.error).toBeNull();
    expect(events.data?.map(event => event.user_id).sort()).toEqual([author, assignee].sort());
    expect(events.data?.map(event => event.data)).toEqual([
      { kind: "taskComment", taskId: task }, { kind: "taskComment", taskId: task },
    ]);
    expect((await owner.client.rpc("add_task_comment", { ...input, p_body: "Altered retry" })).error?.code).toBe("23505");
    expect((await owner.client.from("task_comments").update({ body: "Changed" }).eq("id", id)).error).toBeTruthy();
    expect((await owner.client.from("task_comments").delete().eq("id", id)).error).toBeTruthy();
    expect((await foreign.client.from("task_comments").select("id").eq("id", id)).data).toEqual([]);
    expect((await agent.client.from("task_comments").select("id").eq("id", id)).data).toEqual([]);
  });
  test("rejects foreign resources, agents, anonymous callers and forged direct inserts", async () => {
    const input = { p_id: crypto.randomUUID(), p_task: task, p_body: "Denied" };
    expect((await foreign.client.rpc("add_task_comment", input)).error?.code).toBe("42501");
    expect((await agent.client.rpc("add_task_comment", input)).error?.code).toBe("42501");
    expect((await createClient<Database>(url!, anon!).rpc("add_task_comment", input)).error).toBeTruthy();
    expect((await db.rpc("add_task_comment", input)).error).toBeTruthy();
    expect((await owner.client.from("task_comments").insert({ id: input.p_id, task_id: task, workspace_id: owner.workspaceId, author_id: assignee, body: input.p_body })).error).toBeTruthy();
    expect((await db.from("task_comments").select("id").eq("id", input.p_id)).data).toEqual([]);
  });
  test("validates blank, excessive and hidden-control content transactionally", async () => {
    for (const body of ["  ", "x".repeat(4001), "bad\u0001text", "hidden\u202etext"]) {
      const id = crypto.randomUUID();
      expect((await owner.client.rpc("add_task_comment", { p_id: id, p_task: task, p_body: body })).error).toBeTruthy();
      expect((await db.from("task_comments").select("id").eq("id", id)).data).toEqual([]);
      expect((await db.from("notifications").select("id").eq("event_key", "task-comment:" + id)).data).toEqual([]);
    }
  });
  test("enforces the parent workspace even for privileged writes and preserves the task on failure", async () => {
    const row = { id: crypto.randomUUID(), task_id: task, workspace_id: foreign.workspaceId, author_id: author, body: "Wrong parent" };
    expect((await db.from("task_comments").insert(row)).error?.code).toBe("23503");
    expect((await owner.client.from("tasks").select("id,status,owner").eq("id", task).single()).data).toEqual({ id: task, status: "todo", owner: assignee });
  });
});

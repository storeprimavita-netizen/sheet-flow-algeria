import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { otherWorkspaceAdmin } from "./carrier-test-fixtures";

const url = process.env.LOCAL_SUPABASE_URL;
const service = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const anon = process.env.LOCAL_SUPABASE_ANON_KEY;
test.skipIf(!url || !service || !anon || !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url))("fixture cleanup removes task foreign keys before deleting its exact auth identity", async () => {
  const db = createClient(url!, service!, { auth: { persistSession: false } });
  const fixture = await otherWorkspaceAdmin(db, url!, anon!);
  const user = (await fixture.client.auth.getUser()).data.user!;
  try {
    const task = await db.from("tasks").insert({ workspace_id: fixture.workspaceId, title: "Synthetic cleanup", owner: user.id, created_by: user.id });
    expect(task.error).toBeNull();
  } finally { await fixture.dispose(); }
  expect((await db.from("workspaces").select("id").eq("id", fixture.workspaceId)).data).toEqual([]);
  expect((await db.from("profiles").select("user_id").eq("user_id", user.id)).data).toEqual([]);
  expect((await db.auth.admin.getUserById(user.id)).data.user).toBeNull();
});

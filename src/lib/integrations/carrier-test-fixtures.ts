import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteWorkspaces } from "@/lib/test-cleanup";

/** Explicit isolated identity; never depends on a previous test's seed user. */
export async function otherWorkspaceAdmin(svc: SupabaseClient, url: string, anonKey: string) {
  const email = `carrier-${crypto.randomUUID()}@test.mnw`;
  const workspace = await svc.from("workspaces").insert({ name: email }).select("id").single();
  if (workspace.error) throw workspace.error;
  const created = await svc.auth.admin.createUser({ email, password: "SeedDev!2026", email_confirm: true });
  if (created.error) {
    await deleteWorkspaces(svc, [workspace.data.id]);
    throw created.error;
  }
  const dispose = async () => {
    await svc.auth.admin.deleteUser(created.data.user.id);
    const { error } = await deleteWorkspaces(svc, [workspace.data.id]);
    if (error) throw error;
  };
  try {
    const { error } = await svc.from("profiles").update({ workspace_id: workspace.data.id, role: "admin", is_active: true }).eq("user_id", created.data.user.id);
    if (error) throw error;
    const client = createClient(url, anonKey, { auth: { persistSession: false } });
    const login = await client.auth.signInWithPassword({ email, password: "SeedDev!2026" });
    if (login.error) throw login.error;
    return { client, workspaceId: workspace.data.id as string, dispose };
  } catch (error) { await dispose(); throw error; }
}

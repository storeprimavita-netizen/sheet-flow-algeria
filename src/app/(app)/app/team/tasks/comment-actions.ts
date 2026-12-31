"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminProfile } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";

const cursorSchema = z.object({ at: z.iso.datetime({ offset: true }), id: z.uuid() }).strict();
const readSchema = z.object({ task: z.uuid(), cursor: cursorSchema.nullable().optional() }).strict();
const addSchema = z.object({
  task: z.uuid(), id: z.uuid(), body: z.string().trim().min(1).max(4000)
    .refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(value)),
}).strict();
export type TaskCommentView = { id: string; body: string; createdAt: string; authorName: string | null };
export type TaskCommentsResult = { ok: true; rows: TaskCommentView[]; cursor: { at: string; id: string } | null }
  | { ok: false; error: "invalid" | "unavailable" };

export async function getTaskComments(input: unknown): Promise<TaskCommentsResult> {
  const { workspaceId } = await requireAdminProfile();
  const parsed = readSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const db = await createClient();
  const task = await db.from("tasks").select("id").eq("workspace_id", workspaceId).eq("id", parsed.data.task).maybeSingle();
  if (task.error || !task.data) return { ok: false, error: "unavailable" };
  let query = db.from("task_comments").select("id,body,created_at,author_id")
    .eq("workspace_id", workspaceId).eq("task_id", parsed.data.task)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(31);
  if (parsed.data.cursor) {
    const { at, id } = parsed.data.cursor;
    query = query.or(`created_at.lt.${at},and(created_at.eq.${at},id.lt.${id})`);
  }
  const result = await query;
  if (result.error) return { ok: false, error: "unavailable" };
  const rows = result.data.slice(0, 30);
  const authors = [...new Set(rows.flatMap(row => row.author_id ? [row.author_id] : []))];
  const profiles = authors.length ? await db.from("profiles").select("user_id,display_name")
    .eq("workspace_id", workspaceId).in("user_id", authors) : { data: [], error: null };
  if (profiles.error) return { ok: false, error: "unavailable" };
  const names = new Map(profiles.data.map(profile => [profile.user_id, profile.display_name]));
  const last = rows.at(-1);
  return { ok: true, rows: rows.map(row => ({ id: row.id, body: row.body, createdAt: row.created_at,
    authorName: row.author_id ? names.get(row.author_id) ?? null : null })),
  cursor: result.data.length > 30 && last ? { at: last.created_at, id: last.id } : null };
}

export async function addTaskComment(input: unknown): Promise<{ ok: boolean; error?: "invalid" | "unavailable" }> {
  await requireAdminProfile();
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const db = await createClient();
  const result = await db.rpc("add_task_comment", { p_id: parsed.data.id, p_task: parsed.data.task, p_body: parsed.data.body });
  if (result.error || result.data !== parsed.data.id) return { ok: false, error: "unavailable" };
  revalidatePath("/app/team/tasks");
  return { ok: true };
}

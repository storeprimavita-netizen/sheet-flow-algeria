"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { AutoTextarea } from "@/components/fields/auto-textarea";
import { formatDateTime } from "@/lib/format";
import { addTaskComment, getTaskComments, type TaskCommentView } from "./comment-actions";

type Cursor = { at: string; id: string } | null;
export function TaskComments({ taskId }: { taskId: string }) {
  const t = useTranslations("taskComments");
  const [rows, setRows] = useState<TaskCommentView[]>([]);
  const [cursor, setCursor] = useState<Cursor>(null);
  const [retryCursor, setRetryCursor] = useState<Cursor>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<"saved" | "invalid" | "unavailable" | null>(null);
  const mutation = useRef<{ id: string; body: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const title = `task-comments-${taskId}`;
  const bodyId = `task-comment-body-${taskId}`;
  const load = useCallback(async (before: Cursor) => {
    setLoading(true); setFailed(false); setRetryCursor(before);
    try {
      const result = await getTaskComments({ task: taskId, cursor: before });
      if (!result.ok) { setFailed(true); return; }
      setRows(previous => before ? [...previous, ...result.rows] : result.rows);
      setCursor(result.cursor);
    } catch { setFailed(true); }
    finally { setLoading(false); }
  }, [taskId]);
  useEffect(() => { void load(null); }, [load]);

  async function submit(form: FormData) {
    if (submitting.current) return;
    submitting.current = true; setPending(true); setMessage(null);
    const body = String(form.get("body") ?? "").trim();
    if (!mutation.current || mutation.current.body !== body) mutation.current = { id: crypto.randomUUID(), body };
    try {
      const result = await addTaskComment({ task: taskId, ...mutation.current });
      if (!result.ok) { setMessage(result.error ?? "unavailable"); return; }
      mutation.current = null; setMessage("saved");
      formRef.current?.reset();
      await load(null);
    } catch { setMessage("unavailable"); }
    finally { submitting.current = false; setPending(false); }
  }

  return (
    <section className="mt-6 space-y-4 border-t border-border pt-5" aria-labelledby={title}>
      <h3 id={title} className="flex items-center gap-2 text-sm font-semibold"><MessageSquare className="h-4 w-4" />{t("title")}</h3>
      <div aria-busy={loading}>
        {loading && <div className="h-16 animate-pulse rounded-lg bg-surface-raised" role="status"><span className="sr-only">{t("loading")}</span></div>}
        {failed && <div role="alert" className="space-y-2"><p>{t("unavailable")}</p><Button type="button" variant="outline" size="sm" onClick={() => void load(retryCursor)}>{t("retry")}</Button></div>}
        {!loading && !failed && rows.length === 0 && <p className="text-sm text-muted-foreground">{t("empty")}</p>}
        <ol className="space-y-3">
          {rows.map(row => <li key={row.id} className="rounded-lg border border-border p-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>{row.authorName ?? t("unknownAuthor")}</span><time dateTime={row.createdAt}>{formatDateTime(row.createdAt)}</time></div>
            <p className="mt-2 whitespace-pre-wrap break-words" dir="auto">{row.body}</p>
          </li>)}
        </ol>
        {cursor && !loading && !failed && <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void load(cursor)}>{t("more")}</Button>}
      </div>
      <form ref={formRef} onSubmit={event => { event.preventDefault(); void submit(new FormData(event.currentTarget)); }} className="space-y-3" aria-labelledby={title} aria-busy={pending}>
        <Field htmlFor={bodyId} label={t("body")} hint={t("limit")}>
          <AutoTextarea id={bodyId} name="body" required maxLength={4000} disabled={pending} />
        </Field>
        <Button type="submit" size="sm" disabled={pending}>{pending ? t("saving") : t("add")}</Button>
        <p role="status" className="text-sm">{message ? t(message) : ""}</p>
      </form>
    </section>
  );
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Role } from "@/lib/roles";
import type { NotificationEvent } from "@/lib/notification-message";

type Context = { workspace: string; recipient: string; role: Role; eventKey: string; now?: number };
function sameCallback(eventKey: string, order: string, timestamp: string) {
  const prefix = `callback-due:${order}:`;
  const epoch = eventKey.startsWith(prefix) ? /^(\d+)(?:\.(\d{1,6}))?$/.exec(eventKey.slice(prefix.length)) : null;
  const time = Date.parse(timestamp);
  if (!epoch || !Number.isFinite(time)) return false;
  const fraction = /\.(\d{1,6})(?:Z|[+-]\d{2}:?\d{2})$/.exec(timestamp)?.[1] ?? "";
  const expected = BigInt(epoch[1]) * BigInt(1000000) + BigInt((epoch[2] ?? "").padEnd(6, "0"));
  const current = BigInt(Math.floor(time / 1000)) * BigInt(1000000) + BigInt(fraction.padEnd(6, "0"));
  return expected === current;
}

/** Re-check resource visibility immediately before sending a personal external notice.
 * A queued notice is evidence of an earlier event, never an authorization grant.
 */
export async function notificationResourceVisible(db: SupabaseClient<Database>, event: NotificationEvent, context: Context) {
  const { workspace, recipient, role, eventKey } = context;
  const now = context.now ?? Date.now();
  if ("taskId" in event) {
    const { data: task } = await db.from("tasks").select("owner,created_by,status,due_date")
      .eq("workspace_id", workspace).eq("id", event.taskId).maybeSingle().throwOnError();
    if (!task || (task.owner !== recipient && !(role === "admin" && task.created_by === recipient))) return false;
    if (event.kind === "taskAssigned") return task.owner === recipient;
    if (event.kind === "taskDue" || event.kind === "taskOverdue") {
      const today = new Date(now + 3600000).toISOString().slice(0, 10);
      return eventKey === `task-due:${event.taskId}:${today}`
        && task.owner === recipient && task.status !== "done" && task.due_date !== null
        && (event.kind === "taskDue" ? task.due_date === today : task.due_date < today);
    }
    return true;
  }
  if ("meetingId" in event) {
    const { data: meeting } = await db.from("meetings").select("attendees,status,scheduled_at")
      .eq("workspace_id", workspace).eq("id", event.meetingId).maybeSingle().throwOnError();
    if (!meeting || !meeting.attendees?.includes(recipient) || meeting.status !== "planned") return false;
    if (event.kind === "meetingScheduled") return true;
    const scheduled = Date.parse(meeting.scheduled_at);
    const prefix = `${event.kind === "meetingDay" ? "meeting-day" : event.kind === "meetingHour" ? "meeting-hour" : "meeting-objectives"}:${event.meetingId}:`;
    if (!eventKey.startsWith(prefix) || Date.parse(eventKey.slice(prefix.length)) !== scheduled
      || scheduled <= now || scheduled > now + (event.kind === "meetingDay" ? 86400000 : 3600000)) return false;
    if (event.kind === "objectivesMissing") {
      const { data: objectives } = await db.from("meeting_objectives").select("id").eq("meeting_id", event.meetingId).limit(1).throwOnError();
      return objectives.length === 0;
    }
    return true;
  }
  if (event.kind === "orderAssigned" || event.kind === "callbackDue") {
    if (role !== "admin" && role !== "confirmation_agent") return false;
    const { data: order } = await db.from("orders").select("assigned_confirmation_agent,confirmation_status,delivery_status,callback_at")
      .eq("workspace_id", workspace).eq("id", event.orderId).maybeSingle().throwOnError();
    if (!order || order.assigned_confirmation_agent !== recipient) return false;
    if (event.kind === "orderAssigned") return true;
    if (!order.callback_at || Date.parse(order.callback_at) > now || !sameCallback(eventKey, event.orderId, order.callback_at)
      || !["wait_for_confirmation", "no_answer", "closed_phone"].includes(order.confirmation_status)
      || order.delivery_status !== "wait_for_deposit") return false;
    const { data: shipments } = await db.from("zr_shipments").select("order_id")
      .eq("workspace_id", workspace).eq("order_id", event.orderId).limit(1).throwOnError();
    return shipments.length === 0;
  }
  return true;
}

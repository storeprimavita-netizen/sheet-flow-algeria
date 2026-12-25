import { z } from "zod";
import en from "@/messages/en.json";
import ar from "@/messages/ar.json";

const task = z.enum(["taskAssigned","taskChanged","taskComment","taskDue","taskOverdue"]);
const meeting = z.enum(["meetingScheduled","meetingDay","meetingHour","objectivesMissing"]);
const counters = z.enum(["ordersWaiting","stuckOrders","lowStock","stopShipping","syncFailed","lowBalance","payout"]);
const count = z.number().int().nonnegative().safe();
export const personalEvent = z.union([
  z.object({kind:task, taskId:z.uuid()}).strict(),
  z.object({kind:meeting, meetingId:z.uuid()}).strict(),
  z.object({kind:z.enum(["orderAssigned","callbackDue"]), orderId:z.uuid()}).strict(),
  z.object({kind:z.literal("ordersWaiting"), count}).strict(),
]);
export const adminEvent = z.union([
  z.object({kind:counters,count}).strict(),
  z.object({kind:z.literal("dailySummary"),orders:count,confirmationPercent:z.number().min(0).max(100),delivered:count}).strict(),
  z.object({kind:z.literal("newOrder"),orderId:z.uuid(),number:z.string().min(1).max(48).regex(/^[\w-]+$/),
    product:z.string().trim().min(1).max(200),wilaya:z.number().int().min(1).max(58),totalDzd:z.number().nonnegative().finite()}).strict(),
  z.object({kind:z.literal("test")}).strict(),
]);
export type PersonalEvent=z.infer<typeof personalEvent>;
export type AdminEvent=z.infer<typeof adminEvent>;
export type NotificationEvent=PersonalEvent|AdminEvent;

export function notificationMessage(event:NotificationEvent,locale:"ar"|"en") {
  const titles=(locale==="ar"?ar:en).teamNotifications;
  const title=titles[event.kind];
  if("taskId" in event) return {title,body:"",link:"/app/team/tasks"};
  if("meetingId" in event) return {title,body:"",link:"/app/team/meetings/"+event.meetingId};
  if(event.kind==="newOrder") return {title,body:`#${event.number} · ${event.product} · ${event.wilaya} · ${event.totalDzd} DZD`,link:"/app/sell/orders/"+event.orderId};
  if("orderId" in event) return {title,body:"",link:"/app/sell/orders/"+event.orderId};
  if(event.kind==="dailySummary") return {title,body:`${event.orders} · ${event.confirmationPercent}% · ${event.delivered}`,link:"/app/statistics"};
  if(event.kind==="test") return {title,body:"",link:"/app/settings"};
  const links={ordersWaiting:"/app/sell/orders",stuckOrders:"/app/sell/orders",lowStock:"/app/catalog/stock",
    stopShipping:"/app/settings",syncFailed:"/app/settings",lowBalance:"/app/money/accounts",payout:"/app/money/courier-cash"};
  return {title,body:String(event.count),link:links[event.kind]};
}

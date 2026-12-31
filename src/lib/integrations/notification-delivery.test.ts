import { afterEach, describe, expect, it, vi } from "vitest";
import { adminEvent, personalEvent, notificationMessage } from "@/lib/notification-message";
import { deliverNotification, newNtfyTopic, telegramHeaderMatches } from "./notification-delivery";

afterEach(()=>vi.unstubAllEnvs());
const destination={channel:"ntfy" as const,server:"https://ntfy.sh",topic:newNtfyTopic()};
const order={kind:"newOrder" as const,orderId:crypto.randomUUID(),number:"17",product:"Test",wilaya:16,totalDzd:4500};
function fixtureProduction(){vi.stubEnv("NODE_ENV","production");vi.stubEnv("VERCEL_ENV","production");vi.stubEnv("APP_URL","https://example.invalid");}
describe("notification delivery boundaries",()=>{
  it("rejects financial data on personal events and customer fields on workspace alerts",()=>{
    expect(personalEvent.safeParse(order).success).toBe(false);
    expect(personalEvent.safeParse({kind:"taskAssigned",taskId:crypto.randomUUID(),profit:4}).success).toBe(false);
    expect(adminEvent.safeParse({...order,phone:"customer data"}).success).toBe(false);
  });
  it("disables development and preview before network access",async()=>{
    const http=vi.fn();
    expect(await deliverNotification(destination,order,"en",http)).toEqual({status:"disabled"});
    fixtureProduction();vi.stubEnv("VERCEL_ENV","preview");
    expect(await deliverNotification(destination,order,"en",http)).toEqual({status:"disabled"});
    expect(http).not.toHaveBeenCalled();
  });
  it("enforces allowed server origins and suppresses personal events on ntfy",async()=>{
    fixtureProduction();const http=vi.fn();
    expect(await deliverNotification({...destination,server:"https://foreign.invalid"},order,"en",http)).toEqual({status:"invalid"});
    expect(await deliverNotification(destination,{kind:"taskAssigned",taskId:crypto.randomUUID()},"en",http)).toEqual({status:"invalid"});
    expect(http).not.toHaveBeenCalled();
  });
  it("refuses admin payloads for agent recipients before network access",async()=>{
    fixtureProduction(); const http=vi.fn();
    const target={channel:"telegram" as const,botToken:"123456:"+"a".repeat(30),chatId:"1234"};
    expect(await deliverNotification(target,order,"en",http,"confirmation_agent")).toEqual({status:"invalid"});
    expect(await deliverNotification(target,{kind:"lowBalance",count:1},"en",http,"delivery_agent")).toEqual({status:"invalid"});
    expect(http).not.toHaveBeenCalled();
  });
  it("publishes only the workspace summary and validates the returned topic",async()=>{
    fixtureProduction();
    const http=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({id:"one",event:"message",topic:destination.topic})).mockResolvedValueOnce(Response.json({id:"two",event:"message",topic:"wrong"}));
    expect(await deliverNotification(destination,order,"en",http)).toEqual({status:"sent",httpStatus:200});
    expect(JSON.parse(String(http.mock.calls[0][1]?.body))).toEqual({topic:destination.topic,title:"New order",message:"#17 \u00b7 Test \u00b7 16 \u00b7 4500 DZD",click:"https://example.invalid/app/sell/orders/"+order.orderId});
    expect(await deliverNotification(destination,order,"ar",http)).toEqual({status:"retry",httpStatus:200});
  });
  it("preserves Telegram's retry delay without storing the error message",async()=>{
    fixtureProduction();
    const http=vi.fn().mockResolvedValue(Response.json({ok:false,description:"sensitive",parameters:{retry_after:63}},{status:429}));
    const token="123456:"+crypto.randomUUID();
    expect(await deliverNotification({channel:"telegram",botToken:token,chatId:"128"},{kind:"callbackDue",orderId:order.orderId},"en",http)).toEqual({status:"retry",httpStatus:429,retryAfter:63});
    expect(telegramHeaderMatches("expected","expected")).toBe(true);
    expect(telegramHeaderMatches(null,"")).toBe(false);
    expect(telegramHeaderMatches("other","expected")).toBe(false);
  });
});

it("keeps agent links inside the authorized daily workspace and handles undefined KPI denominators",()=>{
 const task={kind:"taskAssigned" as const,taskId:crypto.randomUUID()};
 expect(notificationMessage(task,"en","confirmation_agent").link).toBe("/app/my-day");
 expect(notificationMessage(task,"en","admin").link).toBe("/app/team/tasks");
 expect(notificationMessage({kind:"dailySummary",orders:0,delivered:0,confirmationPercent:null},"en").body).toBe("0 \u00b7 \u2014 \u00b7 0");
});
it("uses the recipient role when rendering a Telegram delivery",async()=>{
 fixtureProduction();const http=vi.fn().mockResolvedValue(Response.json({ok:true,result:{message_id:1}}));
 const outcome=await deliverNotification({channel:"telegram",botToken:"123456:"+"a".repeat(30),chatId:"128"},{kind:"taskDue",taskId:crypto.randomUUID()},"en",http,"delivery_agent");
 expect(outcome.status).toBe("sent");
 expect(JSON.parse(String(http.mock.calls[0][1].body)).text).toContain("https://example.invalid/app/my-day");
 expect(JSON.parse(String(http.mock.calls[0][1].body)).text).not.toContain("/app/team/tasks");
});
it("classifies transport exceptions as retryable without exposing exception details",async()=>{
 fixtureProduction();const http=vi.fn().mockRejectedValue(new Error("secret-token"));
 expect(await deliverNotification(destination,order,"en",http)).toEqual({status:"retry"});
});

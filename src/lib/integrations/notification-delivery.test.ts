import { afterEach, describe, expect, it, vi } from "vitest";
import { adminEvent, personalEvent } from "@/lib/notification-message";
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
  it("publishes only the workspace summary and validates the returned topic",async()=>{
    fixtureProduction();
    const http=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({id:"one",event:"message",topic:destination.topic})).mockResolvedValueOnce(Response.json({id:"two",event:"message",topic:"wrong"}));
    expect(await deliverNotification(destination,order,"en",http)).toEqual({status:"sent",httpStatus:200});
    expect(JSON.parse(String(http.mock.calls[0][1]?.body))).toEqual({topic:destination.topic,title:"New order",message:"#17 · Test · 16 · 4500 DZD",click:"https://example.invalid/app/sell/orders/"+order.orderId});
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

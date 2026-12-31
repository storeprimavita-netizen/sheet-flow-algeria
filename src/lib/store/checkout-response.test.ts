import { describe, expect, test } from "vitest";
import { checkoutContact, checkoutWhatsApp } from "./checkout-response";

describe("blocked checkout contact privacy",()=>{
  test("builds the configured public merchant contact without buyer or tracking parameters",()=>{
    expect(checkoutWhatsApp({whatsapp:"213550000000",unrelated:{invalid:true}})).toBe("https://wa.me/213550000000");
    expect(checkoutContact("https://wa.me/213550000000")).toBe("https://wa.me/213550000000");
  });
  test("missing, malformed and hostile configuration never creates a fallback destination",()=>{
    for(const value of [null,{},[],{whatsapp:""},{whatsapp:"javascript:alert(1)"},{whatsapp:"https://wa.me/213550000000"},{whatsapp:123},{whatsapp:"123"}]) expect(checkoutWhatsApp(value)).toBeNull();
  });
  test("renderer boundary rejects alternate origins, credentials, query data and fragments",()=>{
    for(const value of [undefined,null,"javascript:alert(1)","https://wa.me.evil.invalid/213550000000","https://evil@wa.me/213550000000","http://wa.me/213550000000","https://wa.me/213550000000?text=customer","https://wa.me/213550000000#phone","https://wa.me/213550000000/"]) expect(checkoutContact(value)).toBeNull();
  });
});

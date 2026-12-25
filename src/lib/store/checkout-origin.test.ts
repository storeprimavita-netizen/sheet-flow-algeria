import { afterEach, expect, test, vi } from "vitest";
import { checkoutOriginAllowed } from "./checkout-origin";
afterEach(()=>vi.unstubAllEnvs());
test("development accepts equivalent loopback origins on the same port",()=>{
  vi.stubEnv("NODE_ENV","development");
  const request=(origin:string)=>new Request("http://localhost:47371/api/store/order",{headers:{origin}});
  expect(checkoutOriginAllowed(request("http://127.0.0.1:47371"))).toBe(true);
  expect(checkoutOriginAllowed(request("http://127.0.0.1:47372"))).toBe(false);
  expect(checkoutOriginAllowed(request("https://evil.invalid"))).toBe(false);
});
test("production uses configured origin and refuses missing or cross-site origins",()=>{
  vi.stubEnv("NODE_ENV","production");
  vi.stubEnv("APP_URL","https://shop.example");
  const request=(headers:Record<string,string>)=>new Request("http://localhost:3000/api/store/order",{headers});
  expect(checkoutOriginAllowed(request({origin:"https://shop.example"}))).toBe(true);
  expect(checkoutOriginAllowed(request({origin:"https://evil.invalid"}))).toBe(false);
  expect(checkoutOriginAllowed(request({}))).toBe(false);
  expect(checkoutOriginAllowed(request({origin:"https://shop.example","sec-fetch-site":"cross-site"}))).toBe(false);
});

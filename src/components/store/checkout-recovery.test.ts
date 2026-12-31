import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { markPending, recoverPending } from "./checkout-recovery";

const fetcher=vi.fn();
const values=new Map<string,string>();
beforeEach(()=>{
  values.clear(); fetcher.mockReset();
  vi.stubGlobal("fetch",fetcher);
  vi.stubGlobal("sessionStorage",{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value),removeItem:(key:string)=>values.delete(key)});
});
afterEach(()=>vi.unstubAllGlobals());
describe("browser recovery of definite blocked submissions",()=>{
  test("retains the same pending identity and never treats blocking as a purchase receipt",async()=>{
    const request=crypto.randomUUID(); markPending("shop","item",request);
    fetcher.mockResolvedValueOnce(Response.json({status:"blocked",whatsappUrl:"https://wa.me/213550000000"}));
    expect(await recoverPending("shop","item")).toEqual({status:"blocked",whatsappUrl:"https://wa.me/213550000000"});
    const [path,options]=fetcher.mock.calls[0];
    expect(path).toBe("/api/store/order/recover");
    expect(JSON.parse(options.body)).toEqual({store:"shop",page:"item",requestId:request});
    expect(values.get("checkout-pending:shop/item")).toBe(request);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  test("sanitizes recovered contacts and preserves uncertain transport failures for explicit retry",async()=>{
    markPending("shop","item",crypto.randomUUID());
    fetcher.mockResolvedValueOnce(Response.json({status:"blocked",whatsappUrl:"https://evil.invalid?phone=private"}));
    expect(await recoverPending("shop","item")).toEqual({status:"blocked",whatsappUrl:null});
    fetcher.mockRejectedValueOnce(Error("Connection lost"));
    await expect(recoverPending("shop","item")).rejects.toThrow("Connection lost");
    expect(values.get("checkout-pending:shop/item")).toEqual(expect.any(String));
  });
});

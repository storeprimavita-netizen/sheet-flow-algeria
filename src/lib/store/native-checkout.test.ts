import { beforeEach, describe, expect, it, vi } from "vitest";
import { nativeCheckout } from "./native-checkout";

const {lookup,checkout}=vi.hoisted(()=>({lookup:vi.fn(),checkout:vi.fn()}));
vi.mock("./data",()=>({getPublicProductPage:lookup}));
vi.mock("./checkout-http",()=>({handleCheckout:checkout}));
const url="https://shop.invalid/s/shop/item/order";
const params={store:"shop",slug:"item"};
const post=(entries:Record<string,string>,origin="https://shop.invalid")=>new Request(url,{
  method:"POST",headers:{origin,cookie:"store-checkout-session=fixture"},body:new URLSearchParams(entries)
});
beforeEach(()=>{
  vi.clearAllMocks();
  lookup.mockResolvedValue({product:{name:"<sample>"},offers:[],variants:[],
    form:{fields:[{key:"name",type:"core",enabled:true,required:true}],deliveryMethods:["home"]}});
});
describe("native checkout",()=>{
  it("shows a definite blocked result with a safe contact link and retained retry identity",async()=>{
    const requestId=crypto.randomUUID();
    checkout.mockResolvedValueOnce(Response.json({status:"blocked",whatsappUrl:"https://wa.me/213550000000"}));
    const response=await nativeCheckout(post({stage:"submit",requestId,token:"fixture",name:"<Buyer>"}),params);
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    const html=await response.text();
    expect(html).toContain('role="status"');
    expect(html).toContain('href="https://wa.me/213550000000"');
    expect(html).toContain(`name="requestId" value="${requestId}"`);
    expect(html).not.toContain("<Buyer>");
    expect(html).not.toContain("/thanks/");
    checkout.mockResolvedValueOnce(Response.json({status:"blocked",whatsappUrl:"https://evil.invalid/?phone=0551234567"}));
    expect(await (await nativeCheckout(post({stage:"submit",requestId}),params)).text()).not.toContain("evil.invalid");
  });
  it("offers an ordinary HTML form, escapes catalogue text and disables caching",async()=>{
    const res=await nativeCheckout(new Request(url),params), html=await res.text();
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(html).toContain("&lt;sample&gt;");
    expect(html).toContain('method="post"');
    expect(html).not.toContain("<script");
  });
  it("rejects cross-origin forms and oversized bodies before product lookup",async()=>{
    expect((await nativeCheckout(post({stage:"quote"},"https://foreign.invalid"),params)).status).toBe(403);
    expect((await nativeCheckout(post({stage:"quote",extra:"a".repeat(34000)}),params)).status).toBe(400);
    expect(lookup).not.toHaveBeenCalled();
    expect(checkout).not.toHaveBeenCalled();
  });
  it("retains the request identity for an explicit retry after an uncertain save",async()=>{
    checkout.mockResolvedValueOnce(Response.json({status:"unavailable"},{status:503}));
    const id=crypto.randomUUID();
    const result=await nativeCheckout(post({stage:"submit",requestId:id,token:"signed.fixture",name:"<Buyer>"}),params);
    expect(result.status).toBe(503);
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    const html=await result.text();
    expect(html).toContain(`name="requestId" value="${id}"`);
    expect(html).toContain("&lt;Buyer&gt;");
    expect(html).not.toContain("<Buyer>");
  });
  it("uses the signed backend quote then carries the proof cookie into a private receipt redirect",async()=>{
    const receipt=crypto.randomUUID();
    checkout.mockResolvedValueOnce(Response.json({status:"quoted",token:"signed.fixture",total:4000},{headers:{"set-cookie":"store-checkout-session=fixture; HttpOnly"}}));
    const base={offer:"",piece:"",wilaya:"16",delivery:"home"};
    const res=await nativeCheckout(post({...base,stage:"quote"}),params), html=await res.text();
    expect(res.headers.get("set-cookie")).toContain("HttpOnly");
    const id=html.match(/name="requestId" value="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain('value="signed.fixture"');
    expect(html).toContain('name="name"');
    lookup.mockResolvedValue(null);
    checkout.mockResolvedValueOnce(Response.json({status:"accepted",receipt},{headers:{"set-cookie":"receipt=proof; HttpOnly"}}));
    const done=await nativeCheckout(post({...base,stage:"submit",requestId:id!,token:"signed.fixture",name:"Buyer",phone:"0551234567",commune:"Centre",c1:"option"}),params);
    expect(done.status).toBe(303);
    expect(done.headers.get("location")).toBe("/s/shop/thanks/"+receipt);
    expect(done.headers.get("set-cookie")).toContain("receipt=proof");
    expect(done.headers.get("referrer-policy")).toBe("no-referrer");
    const [req,mode]=checkout.mock.calls[1];
    expect(mode).toBe("submit");
    expect(await req.json()).toMatchObject({requestId:id,token:"signed.fixture",store:"shop",page:"item",consent:false,fields:{c1:"option"}});
    expect(lookup).toHaveBeenCalledTimes(1);
  });
});

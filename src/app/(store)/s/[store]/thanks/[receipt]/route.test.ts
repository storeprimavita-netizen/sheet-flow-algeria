import { afterEach, expect, test, vi } from "vitest";
const read = vi.hoisted(()=>vi.fn());
vi.mock("@/lib/store/checkout-http",()=>({readCheckoutReceipt:read,checkoutReceiptCookieName:(id:string)=>"receipt-"+id}));
import { GET } from "./route";
afterEach(()=>vi.clearAllMocks());
const context={params:Promise.resolve({store:"shop",receipt:"fixture"})};
test("unsigned receipts return a real private 404",async()=>{
  read.mockResolvedValue(null);
  const response=await GET(new Request("https://example.invalid/s/shop/thanks/fixture"),context);
  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
});
test("authorized receipt escapes customer selection and contains no scripts",async()=>{
  read.mockResolvedValue({reference:"#0001",selection:[{label:"<script>bad</script>",quantity:1}],total:4000});
  const response=await GET(new Request("https://example.invalid/s/shop/thanks/fixture",{headers:{cookie:"receipt-fixture=proof"}}),context);
  expect(read).toHaveBeenCalledWith("shop","fixture","proof");
  expect(response.status).toBe(200);
  const html=await response.text();
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script");
  expect(html).toContain("#0001");
});

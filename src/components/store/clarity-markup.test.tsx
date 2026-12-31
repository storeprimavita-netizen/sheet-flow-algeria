import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { OrderForm } from "./order-form";
import { orderFormStrings } from "./order-form-strings";
import { defaultFormFields } from "@/lib/store/form-fields";
import { WILAYAS } from "@/lib/store/wilayas";
vi.mock("next/navigation", () => ({ usePathname: () => "/s/synthetic/item" }));
import { ClarityTracking } from "./clarity-tracking";

describe("Clarity public markup", () => {
  test("masks the entire customer-input form, including custom fields and order notes", () => {
    const html = renderToStaticMarkup(<OrderForm action="/api/store/order" strings={orderFormStrings()}
      variants={[]} basePrice={5000} offers={[]} bump={null}
      fields={defaultFormFields().filter(field => field.enabled)} deliveryMethods={["home", "stopdesk"]}
      wilayas={WILAYAS} pricingMode="uniform" />);
    expect(html).toMatch(/<form[^>]*data-clarity-mask="true"[^>]*class="store-form"/);
    expect(html).toMatch(/name="name"/);
    expect(html).toMatch(/name="phone"/);
    expect(html).not.toContain("data-clarity-unmask");
  });
  test("renders an unchecked, optional independent choice and never server-renders a remote script", () => {
    const html = renderToStaticMarkup(<ClarityTracking store="synthetic" project="abc1234567" production={false} />);
    expect(html).toContain('type="checkbox"');
    expect(html).not.toContain("checked");
    expect(html).not.toContain("<script");
    expect(html).toContain("Microsoft Clarity");
    expect(html).toContain("ميتا");
    expect(html).toContain('data-clarity-mask="true"');
  });
});

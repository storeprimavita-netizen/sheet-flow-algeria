import { checkoutReceiptCookieName, readCheckoutReceipt } from "@/lib/store/checkout-http";
import { formatCurrency } from "@/lib/format";
import { st } from "@/components/store/t";

export const dynamic = "force-dynamic";

const escape = (value: string | number) => String(value).replace(/[&<>"']/g, character =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

export async function GET(request: Request, context: { params: Promise<{store: string; receipt: string}> }) {
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "Content-Security-Policy": "default-src 'none'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'",
  };
  try {
    const { store, receipt } = await context.params;
    const name = checkoutReceiptCookieName(receipt);
    const proof = request.headers.get("cookie")?.split(";").map(part => part.trim())
      .find(part => part.startsWith(name + "="))?.slice(name.length + 1);
    const dto = await readCheckoutReceipt(store, receipt, proof);
    if (!dto) return new Response(escape(st("checkout.missing")), {status: 404, headers});
    const lines = dto.selection.map(line => "<li>" + escape(line.label) + " × " + line.quantity + "</li>").join("");
    const body = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
      escape(st("checkout.thanks")) + '</title><link rel="stylesheet" href="/store-checkout.css"></head><body class="store-root"><main class="store-wrap store-native"><section class="store-form"><h1 class="store-title">' +
      escape(st("checkout.thanks")) + "</h1><p>" + escape(st("checkout.next")) + "</p><p><bdi>" + escape(dto.reference) +
      "</bdi></p><ul>" + lines + "</ul><p>" + escape(st("checkout.total")) + " <bdi>" +
      escape(formatCurrency(dto.total, st("currency"))) + "</bdi></p></section></main></body></html>";
    return new Response(body, {headers});
  } catch {
    return new Response(escape(st("checkout.unavailable")), {status: 503, headers});
  }
}

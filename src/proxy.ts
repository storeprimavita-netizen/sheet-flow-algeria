import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { appHost, domainHostname, resolveDomain } from "@/lib/store/domains";

const forbidden = () =>
  new NextResponse(null, {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
const apiPaths = new Set([
  "/api/store/order",
  "/api/store/order/quote",
  "/api/store/order/recover",
  "/api/store/browse",
  "/api/store/pixel-frame",
]);
const staticAsset = (path: string) =>
  path.startsWith("/_next/static/") ||
  path === "/_next/image" ||
  path === "/meta-pixel-frame.js" ||
  path === "/store-checkout.css";

export async function proxy(request: NextRequest) {
  const raw = request.headers.get("host") ?? request.nextUrl.host;
  if (!/^(?:[a-zA-Z0-9.\-]+|\[::1\])(?::[0-9]{1,5})?$/.test(raw))
    return forbidden();
  let host: string;
  try {
    host = new URL("https://" + raw).hostname;
  } catch {
    return forbidden();
  }
  const path = request.nextUrl.pathname;
  if (appHost(host)) {
    // Remove internal routing metadata even when a caller provides those headers.
    request.headers.delete("x-mnw-domain-store");
    request.headers.delete("x-mnw-domain-host");
    if (
      path === "/s" ||
      path.startsWith("/s/") ||
      path === "/api/webhooks" ||
      path.startsWith("/api/webhooks/") ||
      staticAsset(path) ||
      path === "/favicon.ico"
    ) {
      return NextResponse.next({ request: { headers: request.headers } });
    }
    return updateSession(request);
  }
  if (!domainHostname(host)) return forbidden();
  if (staticAsset(path)) return NextResponse.next();
  if (
    path.includes("%") ||
    path.includes("//") ||
    path.includes("\\") ||
    /\.(?:js|css|map|json|html)$/i.test(path)
  )
    return forbidden();
  // An approved hostname never serves authenticated app routes, webhooks or administrative jobs.
  if (
    (path.startsWith("/api/") && !apiPaths.has(path)) ||
    /^\/(?:app|login|auth|_next)(?:\/|$)/.test(path)
  )
    return forbidden();
  let slug: string | null;
  try {
    slug = await resolveDomain(await createAdminClient(), host);
  } catch {
    return new NextResponse(null, { status: 503 });
  }
  if (!slug) return forbidden();
  if (process.env.NODE_ENV === "production" && request.nextUrl.protocol !== "https:") {
    if (request.method !== "GET" && request.method !== "HEAD") return forbidden();
    return NextResponse.redirect(new URL(path + request.nextUrl.search, "https://" + host), 308);
  }
  const headers = new Headers(request.headers);
  headers.set("x-mnw-domain-host", host);
  headers.set("x-mnw-domain-store", slug);
  if (apiPaths.has(path)) return NextResponse.next({ request: { headers } });
  const base = "/s/" + slug;
  if (path === "/s" || path.startsWith("/s/"))
    return path === base || path.startsWith(base + "/")
      ? NextResponse.next({ request: { headers } })
      : forbidden();
  const next = request.nextUrl.clone();
  next.pathname = base + (path === "/" ? "" : path);
  return NextResponse.rewrite(next, { request: { headers } });
}

export const config = {
  matcher: [
    "/((?!s(?:/|$)|api/webhooks(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    // Hosted requests must enforce the custom-domain boundary even on normally public paths.
    {
      source: "/:path*",
      has: [
        {
          type: "header",
          key: "host",
          value: "[a-zA-Z0-9-]+(?:\\.[a-zA-Z0-9-]+)+(?::[0-9]+)?",
        },
      ],
    },
  ],
};

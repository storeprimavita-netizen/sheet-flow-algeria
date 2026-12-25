/** Deployment origin is explicit. Development additionally permits equivalent loopback names. */
export function checkoutOriginAllowed(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const incoming = request.headers.get("origin");
  if (!incoming) return process.env.NODE_ENV !== "production";
  try {
    const origin = new URL(incoming);
    const custom=request.headers.get("x-mnw-domain-host");
    if(custom) return origin.origin==="https://"+custom && request.headers.get("host")?.toLowerCase()===custom;
    const expected = new URL(process.env.NODE_ENV === "production" ? (process.env.APP_URL || request.url) : request.url);
    if (origin.origin === expected.origin) return true;
    const loopback = (host: string) => host === "localhost" || host === "127.0.0.1" || host === "[::1]";
    return process.env.NODE_ENV !== "production" && loopback(origin.hostname) && loopback(expected.hostname)
      && origin.protocol === expected.protocol && origin.port === expected.port;
  } catch { return false; }
}

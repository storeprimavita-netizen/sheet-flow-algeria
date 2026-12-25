import { randomUUID } from "node:crypto";

export function GET() {
  if (process.env.VERCEL !== "1" || process.env.VERCEL_ENV !== "production") return new Response(null,{status:404});
  const nonce = randomUUID();
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Meta Pixel</title></head><body><script nonce="${nonce}" src="/meta-pixel-frame.js"></script></body></html>`,{
    headers:{
      "Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer",
      "Content-Security-Policy":`default-src 'none'; script-src 'nonce-${nonce}' https://connect.facebook.net; connect-src https://*.facebook.com https://connect.facebook.net; img-src https://*.facebook.com https://connect.facebook.net; frame-ancestors 'self'; base-uri 'none'; form-action 'none'; sandbox allow-scripts`,
    },
  });
}

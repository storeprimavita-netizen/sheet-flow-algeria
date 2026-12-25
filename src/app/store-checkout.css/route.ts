import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Native HTML responses cannot import a Next component stylesheet. Emit the same
// storefront bundle at build time so both paths use the same RTL and theme rules.
export const dynamic = "force-static";
export async function GET() {
  const base=join(process.cwd(),"src","components","store");
  const [tokens,styles]=await Promise.all([
    readFile(join(base,"theme.css"),"utf8"),readFile(join(base,"store.css"),"utf8"),
  ]);
  return new Response(styles.replace('@import "./theme.css";',()=>tokens),{
    headers:{"Content-Type":"text/css; charset=utf-8"},
  });
}

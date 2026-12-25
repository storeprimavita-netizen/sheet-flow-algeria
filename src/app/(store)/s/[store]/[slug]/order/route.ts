import { nativeCheckout } from "@/lib/store/native-checkout";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{store:string;slug:string}> }) {
  return nativeCheckout(request, await context.params);
}

export const POST = GET;

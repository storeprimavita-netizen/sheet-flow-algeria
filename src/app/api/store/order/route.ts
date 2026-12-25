import { handleCheckout } from "@/lib/store/checkout-http";
export const POST = (request: Request) => handleCheckout(request, "submit");

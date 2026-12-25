"use client";

export type PixelMessage = {
  datasetId: string; eventId: string; name: "ViewContent" | "InitiateCheckout" | "Purchase" | "Lead"; valueDzd?: number;
};

/** The only external script runs in a sandbox without access to the storefront DOM or URL. */
export function isolatedPixel(message: PixelMessage, ready?: () => void) {
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.setAttribute("sandbox","allow-scripts");
  frame.setAttribute("aria-hidden","true");
  frame.tabIndex = -1;
  frame.referrerPolicy = "no-referrer";
  frame.src = "/api/store/pixel-frame";
  frame.onload = () => frame.contentWindow?.postMessage(message,"*"); // Opaque sandbox origin.
  function acknowledge(event: MessageEvent) {
    if (event.origin === "null" && event.source === frame.contentWindow && event.data?.pixelReady === message.eventId) ready?.();
  }
  if (ready) window.addEventListener("message",acknowledge);
  document.body.append(frame);
  return () => {window.removeEventListener("message",acknowledge); frame.remove();};
}

export async function recordCheckoutPixel(store: string, event: {
  datasetId:string; eventId:string; eventName:"Purchase"|"Lead"; valueDzd?:number; consent:boolean;
}) {
  if (!event.consent || (navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl) return;
  try {
    if (sessionStorage.getItem("meta-consent:" + store) !== "yes") return;
    const key = `meta-checkout:${store}:${event.datasetId}:${event.eventId}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key,"1");
    await new Promise<void>(resolve => {
      const finish = () => { clearTimeout(timer); remove(); resolve(); };
      const remove = isolatedPixel({datasetId:event.datasetId,eventId:event.eventId,name:event.eventName,valueDzd:event.valueDzd},finish);
      // The durable server event covers blocked or slow pixels; checkout must still navigate.
      const timer = setTimeout(finish,1000);
    });
  } catch { /* Storage, frame and network failures cannot interrupt checkout. */ }
}

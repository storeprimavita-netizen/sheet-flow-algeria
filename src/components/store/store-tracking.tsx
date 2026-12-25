"use client";

import { useEffect, useState } from "react";
import { st } from "./t";
import { isolatedPixel } from "./receipt-tracking";

export function StoreTracking({store,page}:{store:string;page:string}) {
  const [consent,setConsent] = useState(false);
  const key = "meta-consent:" + store;
  useEffect(() => {
    try { setConsent(sessionStorage.getItem(key) === "yes"); } catch { /* Storage is optional. */ }
  }, [key]);
  useEffect(() => {
    if (!consent || (navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl) return;
    const controller = new AbortController();
    const sent = new Set<string>();
    const frames: Array<() => void> = [];
    async function record(name:"ViewContent" | "InitiateCheckout") {
      if (sent.has(name)) return;
      sent.add(name);
      try {
        if (sessionStorage.getItem("meta-consent:" + store) !== "yes") return;
        const sessionKey = "meta-session:" + store;
        let session = sessionStorage.getItem(sessionKey);
        if (!session) {
          session = crypto.randomUUID();
          sessionStorage.setItem(sessionKey,session);
        }
        const response = await fetch("/api/store/browse", {method:"POST",signal:controller.signal,
          headers:{"x-store-event":JSON.stringify({store,page,session,name,consent:"yes"})}, referrerPolicy:"origin"});
        if (response.status !== 200 || controller.signal.aborted) return;
        const ack = await response.json();
        if (!controller.signal.aborted && sessionStorage.getItem("meta-consent:" + store) === "yes" &&
            /^[0-9]{1,32}$/.test(ack.datasetId) &&
            ack.eventId === `${session}:${name}:${page}`) {
          frames.push(isolatedPixel({datasetId:ack.datasetId,name,eventId:ack.eventId}));
        }
      } catch { /* Checkout is independent of analytics and browser storage. */ }
    }
    void record("ViewContent");
    function checkout(e: Event) {
      if (e.target instanceof Element && e.target.closest("form.store-form")) void record("InitiateCheckout");
    }
    document.addEventListener("focusin",checkout);
    document.addEventListener("click",checkout);
    return () => {
      controller.abort();
      for (const remove of frames) remove();
      document.removeEventListener("focusin",checkout);
      document.removeEventListener("click",checkout);
    };
  },[store,page,consent]);
  return <label className="store-field"><input type="checkbox" checked={consent} onChange={e => {
    const enabled = e.currentTarget.checked;
    try {
      if (enabled) sessionStorage.setItem(key,"yes");
      else { sessionStorage.removeItem(key); sessionStorage.removeItem("meta-session:" + store); }
    } catch { /* Storage is optional. */ }
    setConsent(enabled);
  }} /> {st("browseConsent")}</label>;
}

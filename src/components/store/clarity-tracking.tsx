"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { st } from "./t";
import { clarityAllowed, mountClarity } from "./clarity-runtime";

export function ClarityTracking({ store, project, production }: { store: string; project: string; production: boolean }) {
  const pathname = usePathname();
  const [consent, setConsent] = useState(false);
  const key = "clarity-consent:" + store;
  const gpc = () => !!(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
  useEffect(() => {
    try { setConsent(!gpc() && sessionStorage.getItem(key) === "yes"); } catch { /* Optional analytics stays off. */ }
  }, [key]);
  useEffect(() => {
    if (!clarityAllowed({ production, consent, gpc: gpc(), project, pathname })) return;
    return mountClarity(project);
  }, [production, consent, project, pathname]);
  return <aside className="store-wrap" data-clarity-mask="true">
    <label className="store-field"><input type="checkbox" checked={consent} onChange={event => {
      const allowed = event.currentTarget.checked && !gpc();
      try { if (allowed) sessionStorage.setItem(key, "yes"); else sessionStorage.removeItem(key); } catch { /* Consent is page-local if storage is blocked. */ }
      setConsent(allowed);
    }} />{st("clarityConsent")}</label>
    <p className="store-muted">{st("clarityPrivacy")}</p>
  </aside>;
}

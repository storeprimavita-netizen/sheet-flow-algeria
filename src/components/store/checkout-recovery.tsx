"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { st } from "./t";
import { checkoutContact } from "@/lib/store/checkout-response";

const pendingKey = (store:string,page:string) => `checkout-pending:${store}/${page}`;

export async function checkoutPost(path:string,body:unknown,timeout:number) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  try {
    const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify(body),signal:controller.signal});
    return {response,result:await response.json()};
  } finally {clearTimeout(timer);}
}

export function markPending(store:string,page:string,requestId:string) {
  try { sessionStorage.setItem(pendingKey(store,page),requestId); } catch { /* Same-page retry retains the in-memory request ID. */ }
}
export function clearCheckout(store:string,page:string) {
  try {
    sessionStorage.removeItem(pendingKey(store,page));
    sessionStorage.removeItem(`checkout-request:${store}/${page}`);
  } catch { /* Storage is optional. */ }
}
export async function recoverPending(store:string,page:string) {
  let requestId: string|null;
  try { requestId=sessionStorage.getItem(pendingKey(store,page)); } catch { return "none"; }
  if (!requestId) return "none";
  const {response,result}=await checkoutPost("/api/store/order/recover",{store,page,requestId},12000);
  if (response.ok && result.status==="accepted" && /^[a-f0-9-]{36}$/.test(result.receipt)) {
    return "/s/"+store+"/thanks/"+result.receipt;
  }
  if (response.ok && result.status==="blocked") return {status:"blocked" as const,whatsappUrl:checkoutContact(result.whatsappUrl)};
  return response.status===404 && result.status==="unknown" ? "unknown" : "unavailable";
}

/** Mounted above the product's 404 boundary, so an unpublished page can recover a committed order. */
export function CheckoutRecovery() {
  const path=usePathname();
  const [retry,setRetry]=useState(0);
  const [problem,setProblem]=useState(false);
  const [blocked,setBlocked]=useState<string|null|undefined>(undefined);
  useEffect(()=>{
    setProblem(false);
    setBlocked(undefined);
    const match=/^\/s\/([a-z0-9-]{2,40})\/([a-z0-9-]{2,40})\/?$/.exec(path);
    if(!match) return;
    const [,store,page]=match;
    let active=true;
    void recoverPending(store,page).then(result=>{
      if (!active) return;
      if(typeof result!=="string") {setBlocked(result.whatsappUrl); return;}
      if(result.startsWith("/s/")) {clearCheckout(store,page); window.location.replace(result);}
      else setProblem(result==="unavailable" || result==="unknown");
    }).catch(()=>{if(active)setProblem(true);});
    return ()=>{active=false;};
  },[path,retry]);
  if (blocked!==undefined) return <aside role="status" className="store-wrap"><p>{st("checkout.blocked")}</p>{blocked && <a href={blocked} rel="noreferrer">{st("checkout.contact")}</a>}</aside>;
  return problem ? <aside role="status" className="store-wrap">
    <p>{st("recoveryPending")}</p>
    <button type="button" className="store-btn" onClick={()=>setRetry(n=>n+1)}>{st("recoveryCheck")}</button>
  </aside> : null;
}

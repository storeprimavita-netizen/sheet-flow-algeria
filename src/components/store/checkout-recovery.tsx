"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { st } from "./t";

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
  return response.status===404 && result.status==="unknown" ? "unknown" : "unavailable";
}

/** Mounted above the product's 404 boundary, so an unpublished page can recover a committed order. */
export function CheckoutRecovery() {
  const path=usePathname();
  const [retry,setRetry]=useState(0);
  const [problem,setProblem]=useState(false);
  useEffect(()=>{
    setProblem(false);
    const match=/^\/s\/([a-z0-9-]{2,40})\/([a-z0-9-]{2,40})\/?$/.exec(path);
    if(!match) return;
    const [,store,page]=match;
    let active=true;
    void recoverPending(store,page).then(result=>{
      if (!active) return;
      if(result.startsWith("/s/")) {clearCheckout(store,page); window.location.replace(result);}
      else setProblem(result==="unavailable" || result==="unknown");
    }).catch(()=>{if(active)setProblem(true);});
    return ()=>{active=false;};
  },[path,retry]);
  return problem ? <aside role="status" className="store-wrap">
    <p>{st("recoveryPending")}</p>
    <button type="button" className="store-btn" onClick={()=>setRetry(n=>n+1)}>{st("recoveryCheck")}</button>
  </aside> : null;
}

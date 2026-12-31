import "server-only";
import { checkoutOriginAllowed } from "./checkout-origin";
import { randomUUID } from "node:crypto";
import { orderFormStrings } from "@/components/store/order-form-strings";
import { formatCurrency } from "@/lib/format";
import { handleCheckout } from "./checkout-http";
import { getPublicProductPage, type PublicProductPage } from "./data";
import { slugSchema, storeSlugSchema } from "./url";
import { WILAYAS } from "./wilayas";
import { checkoutContact } from "./checkout-response";

const s = orderFormStrings();
const escape = (value: string | number) => String(value).replace(/[&<>"']/g, c =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]!);
const hidden = (key: string, value: string) => `<input type="hidden" name="${escape(key)}" value="${escape(value)}">`;
const option = (value: string | number, label: string) => `<option value="${escape(value)}">${escape(label)}</option>`;
const headers = {
  "Cache-Control":"private, no-store", "Referrer-Policy":"no-referrer", "X-Robots-Tag":"noindex, nofollow",
  "Content-Security-Policy":"default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "Content-Type":"text/html; charset=utf-8",
};
function screen(body: string, status = 200) {
  return new Response(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(s.title)}</title><link rel="stylesheet" href="/store-checkout.css"></head><body class="store-root"><main class="store-wrap store-native"><section class="store-form"><h1 class="store-title">${escape(s.title)}</h1>${body}</section></main></body></html>`, {status,headers});
}
function buyerFields(dto: PublicProductPage) {
  const fields = dto.form.fields.filter(f=>f.enabled && !["wilaya","delivery"].includes(f.key));
  return fields.map(f => {
    const label = f.label || (f.type === "core" ? s.fields[f.key] : f.key);
    const attrs = `name="${escape(f.key)}" ${f.required ? "required" : ""}`;
    if (f.type === "select") return `<p><label>${escape(label)} <select ${attrs}>${option("",s.fields.choose)}${f.options.map(o=>option(o,o)).join("")}</select></label></p>`;
    const type = f.key==="email" ? "email" : f.key==="phone" ? "tel" : "text";
    return `<p><label>${escape(label)} <input ${attrs} type="${type}" maxlength="${f.key==="phone"?32:f.key==="name"?120:f.key==="commune"?100:500}"></label></p>`;
  }).join("") + `<p><label>${escape(s.checkout.address)} <input name="address" maxlength="300"></label></p>`;
}

async function readForm(req:Request) {
  if (req.headers.get("content-type")?.split(";")[0]!=="application/x-www-form-urlencoded" || !req.body) return null;
  const reader=req.body.getReader(), chunks:Uint8Array[]=[]; let size=0;
  try {
    for (;;) {
      const {value,done}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>32768) {await reader.cancel();return null;}
      chunks.push(value);
    }
    return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
  } finally {reader.releaseLock();}
}

export async function nativeCheckout(req: Request, {store,slug}: {store:string;slug:string}) {
  const url=new URL(req.url);
  if (!storeSlugSchema.safeParse(store).success || !slugSchema.safeParse(slug).success) return screen("",404);
  const path=`/s/${store}/${slug}/order`;
  const back=`<p><a href="${path}">${escape(s.checkout.retry)}</a></p>`;
  if(req.method==="POST" && !checkoutOriginAllowed(req)) return screen("",403);
  try {
    const form=req.method==="POST" ? await readForm(req) : null;
    if(req.method==="POST" && !form) return screen(back,400);
    const stage=form?.get("stage");
    const dto=stage==="submit" ? null : await getPublicProductPage(store,slug);
    if(stage!=="submit" && !dto) return screen("",404);
    const offerId=(form?.get("offer") ?? url.searchParams.get("offer")) || null;
    const offer=dto?.offers.find(o=>o.id===offerId);
    if (stage !== "submit" && offerId && !offer) return screen(back,409);
    if (!stage && dto) {
      const choose=`<form method="get" action="${path}"><label>${escape(s.offersTitle)} <select name="offer">${option("",s.single)}${dto.offers.map(o=>`<option value="${escape(o.id)}" ${o.id===offerId?"selected":""}>${escape(o.label)}</option>`).join("")}</select></label> <button>${escape(s.fields.choose)}</button></form>`;
      const pieces=Array.from({length:Math.min(offer?.qty??1,50)},(_,i)=> dto.variants.length ?
        `<p><label>${escape(s.combinationLabel)} ${i+1} <select required name="piece">${option("",s.chooseSize)}${dto.variants.filter(v=>v.inStock).map(v=>option(v.id,v.label)).join("")}</select></label></p>` : hidden("piece",""));
      return screen(`<h2>${escape(dto.product.name)}</h2>${choose}<form method="post" action="${path}">${hidden("stage","quote")}${hidden("offer",offerId??"")}${pieces.join("")}<p><label>${escape(s.fields.wilaya)} <select required name="wilaya">${option("",s.fields.chooseWilaya)}${WILAYAS.map(w=>option(w.code,w.name)).join("")}</select></label></p><p><label>${escape(s.fields.delivery)} <select required name="delivery">${dto.form.deliveryMethods.map(m=>option(m,s.fields[m])).join("")}</select></label></p><button>${escape(s.checkout.review)}</button></form>`);
    }
    if(!form || !["quote","submit"].includes(stage ?? "")) return screen(back,400);
    const requestId=stage==="quote" ? randomUUID() : form.get("requestId");
    const pieces=form.getAll("piece").map(v=>v || null);
    const wilaya=Number(form.get("wilaya")), delivery=form.get("delivery");
    const selection={store,page:slug,requestId,pieces,offerId,wilaya,delivery};
    const extra=Object.fromEntries(Array.from(form.entries()).filter(([key])=>/^(note|email|c[1-5])$/.test(key)));
    const body=stage==="quote" ? selection : {...selection,token:form.get("token"),name:form.get("name"),phone:form.get("phone"),commune:form.get("commune"),address:form.get("address")??"",trap:form.get("website")??"",fields:extra,consent:false};
    const forwarded=new Headers(req.headers);
    forwarded.set("content-type","application/json"); forwarded.delete("content-length");
    const response=await handleCheckout(new Request(req.url,{method:"POST",headers:forwarded,body:JSON.stringify(body)}),stage==="quote"?"quote":"submit");
    const result=await response.json();
    if(!response.ok) {
      // A temporary backend error may follow a committed order. Keep the same
      // request identity and normalized buyer fields for the next explicit retry.
      if(stage==="submit" && response.status>=500) {
        const retained=Array.from(form,([key,value])=>hidden(key,value)).join("");
        return screen(`<p>${escape(s.checkout.unavailable)}</p><form method="post" action="${path}">${retained}<button>${escape(s.checkout.retry)}</button></form>`,response.status);
      }
      return screen(`<p>${escape(s.checkout.unavailable)}</p>${back}`,response.status);
    }
    let next:Response;
    if(dto && stage==="quote" && result.status==="quoted" && typeof result.token==="string" && Number.isFinite(result.total)) {
      const inputs=[hidden("stage","submit"),hidden("requestId",requestId!),hidden("offer",offerId??""),hidden("wilaya",String(wilaya)),hidden("delivery",delivery??""),hidden("token",result.token),...pieces.map(v=>hidden("piece",v??""))].join("");
      next=screen(`<p>${escape(dto.product.name)} · ${escape(offer?.label??s.single)}</p><p>${escape(s.checkout.total)} <bdi>${escape(formatCurrency(result.total,s.currency))}</bdi></p><form method="post" action="${path}">${inputs}<div hidden><input name="website" tabindex="-1" autocomplete="off"></div>${buyerFields(dto)}<button>${escape(s.submit)}</button></form>`);
    } else if(stage==="submit" && result.status==="blocked") {
      const contact=checkoutContact(result.whatsappUrl);
      const retained=Array.from(form,([key,value])=>hidden(key,value)).join("");
      next=screen(`<p role="status">${escape(s.checkout.blocked)}</p>${contact?`<p><a href="${escape(contact)}" rel="noreferrer">${escape(s.checkout.contact)}</a></p>`:""}<form method="post" action="${path}">${retained}<button>${escape(s.checkout.retry)}</button></form>`);
    } else if(stage==="submit" && result.status==="accepted" && /^[\da-f-]{36}$/i.test(result.receipt)) {
      next=new Response(null,{status:303,headers:{...headers,Location:`/s/${store}/thanks/${result.receipt}`}});
    } else return screen(back,503);
    for(const cookie of response.headers.getSetCookie()) next.headers.append("Set-Cookie",cookie);
    return next;
  } catch {return screen(`<p>${escape(s.checkout.unavailable)}</p>${back}`,503);}
}

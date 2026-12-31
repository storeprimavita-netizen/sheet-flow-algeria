import "server-only";
import { formatOrderNo } from "@/lib/format";
import { checkoutOriginAllowed } from "./checkout-origin";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeDzPhone } from "@/lib/customers";
import { browserTrackingEnabled, publicDatasetId } from "@/lib/integrations/meta-outbox";
import { prepareMetaCheckout } from "@/lib/integrations/meta-checkout";
import { deliveryFeeFor } from "@/lib/pricing-delivery";
import { loadEffectivePrice } from "./product-pricing";
import { quoteStoreBasket } from "./checkout-quote";
import { parseFormFields } from "./form-fields";
import { slugSchema, storeSlugSchema } from "./url";
import { checkoutWhatsApp } from "./checkout-response";

const choice = z.object({
  store:storeSlugSchema, page:slugSchema, requestId:z.uuid(), pieces:z.array(z.uuid().nullable()).min(1).max(50),
  offerId:z.uuid().nullable(), wilaya:z.number().int().min(1).max(58), delivery:z.enum(["home","stopdesk"]),
});
const order = choice.extend({
  token:z.string().max(128), trap:z.literal(""), consent:z.boolean().default(false),
  name:z.string().trim().min(1).max(120), phone:z.string().max(32).transform(normalizeDzPhone).pipe(z.string().regex(/^0[567]\d{8}$/)),
  commune:z.string().trim().min(1).max(100), address:z.string().trim().max(300).optional(),
  fields:z.record(z.string().max(12),z.string().trim().max(500)).default({}),
}).strict();

type Choice=z.infer<typeof choice>;
type Db=Awaited<ReturnType<typeof createAdminClient>>;
const sessionName="store-checkout-session";
function checkoutSession(req:Request) {
  const raw=req.headers.get("cookie")?.split(";").map(v=>v.trim()).find(v=>v.startsWith(sessionName+"="))?.slice(sessionName.length+1);
  return z.uuid().safeParse(raw).success ? raw : undefined;
}
export const checkoutReceiptCookieName=(receipt:string)=>"store-receipt-"+receipt;
function mac(domain:string,payload:unknown) {
  const key=process.env.STORE_CHECKOUT_SIGNING_KEY;
  if (!key || Buffer.byteLength(key)<32) throw new Error("Checkout signing unavailable");
  return createHmac("sha256",key).update(domain).update("\0").update(JSON.stringify(payload)).digest("hex");
}
function same(left:string,right:string) {
  const a=Buffer.from(left),b=Buffer.from(right);
  return a.length===b.length && timingSafeEqual(a,b);
}
function cookie(name:string,value:string,age:number) {
  return name+"="+value+"; Path=/; HttpOnly; SameSite=Strict; Max-Age="+age+(process.env.NODE_ENV==="production"?"; Secure":"");
}
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
async function accepted(db:Db,store:{slug:string;id:string;workspace_id:string},id:string,consent:boolean) {
  let tracking;
  if (consent && await browserTrackingEnabled(db,store.workspace_id,store.id)) {
    try {
      const saved=await db.from("store_checkout_receipts").select("order_id,merchandise,delivery_fee")
        .eq("store_id",store.id).eq("receipt_id",id).maybeSingle();
      if (saved.data) {
        const snapshot=await db.from("order_tracking").select("public_event_key,dataset_id,purchase_trigger,consent")
          .eq("workspace_id",store.workspace_id).eq("store_id",store.id).eq("order_id",saved.data.order_id).maybeSingle();
        const entry=snapshot.data;
        if(entry?.consent && entry.dataset_id===await publicDatasetId(db,store.workspace_id,store.id)) {
          const eventName=entry.purchase_trigger==="submit"?"Purchase":"Lead";
          tracking={datasetId:entry.dataset_id,eventName,eventId:entry.public_event_key+":"+eventName,
            valueDzd:eventName==="Purchase"?saved.data.merchandise+saved.data.delivery_fee:null,consent:true};
        }
      }
    } catch { /* Tracking availability cannot block a committed order. */ }
  }
  const res=reply({status:"accepted",receipt:id,...(tracking?{tracking}:{})});
  res.headers.append("Set-Cookie",cookie(checkoutReceiptCookieName(id),mac("receipt",[store.slug,id]),2592000));
  return res;
}
async function read(req:Request) {
  if(req.headers.get("content-type")?.split(";")[0]!=="application/json" || !req.body) return null;
  const reader=req.body.getReader(),chunks:Uint8Array[]=[]; let size=0;
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>16384) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch { return null; } finally { reader.releaseLock(); }
}
async function currentQuote(db:Db,storeId:string,workspace:string,data:Choice) {
  const page=await db.from("store_pages").select("product_id").eq("store_id",storeId).eq("slug",data.page)
    .eq("status","published").eq("kind","product").maybeSingle();
  if(page.error) throw page.error;
  const id=page.data?.product_id;
  if(!id) return null;
  const [product,stock,offers,fee,form]=await Promise.all([
    db.from("products").select("id,name,sale_price,compare_at_price,pricing_mode,stock").eq("workspace_id",workspace).eq("id",id).eq("is_active",true).maybeSingle(),
    db.from("product_variants").select("id,stock,is_active").eq("product_id",id),
    db.from("product_offers").select("id,label,qty,total_price,active_from,active_to").eq("product_id",id).eq("kind","quantity").eq("is_active",true),
    db.from("wilaya_fees").select("home_fee,stopdesk_fee,stopdesk_available,priced,stop_shipping").eq("workspace_id",workspace).eq("wilaya_code",data.wilaya).maybeSingle(),
    db.from("product_forms").select("fields,delivery_methods").eq("product_id",id).maybeSingle(),
  ]);
  if([product,stock,offers,fee,form].some(r=>r.error)) throw new Error("Checkout lookup failed");
  if(!product.data || fee.data?.stop_shipping || (form.data && !form.data.delivery_methods.includes(data.delivery))) return null;
  const prices=await loadEffectivePrice(db,product.data);
  const lookup=new Map(prices.variants.list.map(v=>[v.id,v]));
  const now=Date.now();
  const quote=quoteStoreBasket({
    product:{label:product.data.name,stock:product.data.stock,price:prices.unit},
    variants:(stock.data??[]).map(v=>({...v,label:lookup.get(v.id)?.label??"",price:lookup.get(v.id)?.price??0})),
    offers:(offers.data??[]).flatMap(o=>o.qty && o.total_price && (!o.active_from||Date.parse(o.active_from)<=now) && (!o.active_to||Date.parse(o.active_to)>now)
      ? [{id:o.id,label:o.label,qty:o.qty,total:o.total_price}]:[]),pieces:data.pieces,offerId:data.offerId,
    deliveryFee:deliveryFeeFor(fee.data,data.delivery)??0,
  });
  return quote && {...quote,fields:form.data?.fields??[]};
}

export async function handleCheckout(req:Request,mode:"quote"|"submit") {
  try {
    if (!checkoutOriginAllowed(req))
      return reply({status:"forbidden"},403);
    const raw=await read(req);
    const parsed=choice.safeParse(raw),buyer=order.safeParse(raw);
    if(!parsed.success || (mode==="quote" && !choice.strict().safeParse(raw).success) || (mode==="submit"&&!buyer.success)) return reply({status:"invalid"},400);
    const d=parsed.data;
    if(req.headers.has("x-mnw-domain-store") && req.headers.get("x-mnw-domain-store")!==d.store) return reply({status:"forbidden"},403);
    const db=await createAdminClient();
    const {data:st,error}=await db.from("stores").select("id,workspace_id,status,slug,settings").eq("slug",d.store).maybeSingle();
    if(error) throw error;
    if(!st) return reply({status:"unavailable"},404);
    let session=checkoutSession(req);
    let fingerprint="";
    if(mode==="submit" && buyer.success) {
      if(!session) return reply({status:"requote"},409);
      const b=buyer.data;
      fingerprint=mac("request",[session,d,b.name,b.phone,b.commune,b.address??"",Object.entries(b.fields).sort(),b.consent]);
      const prior=await db.from("store_checkout_receipts").select("request_digest,receipt_id,expires_at").eq("store_id",st.id).eq("request_id",d.requestId).maybeSingle();
      if(prior.error) throw prior.error;
      if(prior.data) {
        if(!same(prior.data.request_digest.split(".")[0],fingerprint)) return reply({status:"conflict"},409);
        if(Date.parse(prior.data.expires_at)<=Date.now()) return reply({status:"expired"},410);
        return accepted(db,st,prior.data.receipt_id,b.consent && req.headers.get("sec-gpc")!=="1");
      }
    }
    if(st.status!=="live") return reply({status:"unavailable"},404);
    const ip=process.env.VERCEL==="1"?req.headers.get("x-vercel-forwarded-for")?.trim():process.env.NODE_ENV==="production"?null:"127.0.0.1";
    if(!ip||!isIP(ip)) return reply({status:"unavailable"},503);
    // Reuse the service-only, bounded 60/hour counter with a separate digest namespace.
    const slot=await db.rpc("reserve_tracking_browse_slot",{p_workspace:st.workspace_id,p_store:st.id,p_bucket:mac("checkout-read",[st.id,ip])});
    if(slot.error) throw slot.error;
    if(!slot.data) return reply({status:"limited"},429);
    const quote=await currentQuote(db,st.id,st.workspace_id,d);
    if(!quote) return reply({status:"unavailable"},409);
    const now=Date.now();
    if(mode==="quote") {
      session??=randomUUID();
      const res=reply({status:"quoted",merchandise:quote.merchandise,deliveryFee:quote.deliveryFee,total:quote.total,
        token:now+"."+mac("quote",[session,d,quote,now])});
      res.headers.append("Set-Cookie",cookie(sessionName,session,2592000));
      return res;
    }
    if(!buyer.success) return reply({status:"invalid"},400);
    const b=buyer.data, issued=Number(b.token.split(".")[0]);
    if(!Number.isSafeInteger(issued)||now-issued<2000||now-issued>900000||!same(issued+"."+mac("quote",[session,d,quote,issued]),b.token))
      return reply({status:"requote"},409);
    const fields=parseFormFields(quote.fields).filter(f=>f.enabled&&!["name","phone","wilaya","commune","delivery"].includes(f.key));
    if(Object.keys(b.fields).some(k=>!fields.some(f=>f.key===k)) || fields.some(f=>{
      const val=b.fields[f.key]??"";
      return (f.required&&!val)||(!!val&&((f.type==="select"&&!f.options.includes(val))||(f.key==="email"&&!z.email().safeParse(val).success)));
    })) return reply({status:"invalid"},400);

    const attribution=await prepareMetaCheckout(db,st.workspace_id,st.id,b.consent && req.headers.get("sec-gpc")!=="1",b.phone,(req.headers.get("x-mnw-domain-host")?"https://"+req.headers.get("x-mnw-domain-host"):(process.env.APP_URL??""))+"/s/"+d.store+"/"+d.page);
    const saved=await db.rpc("submit_store_checkout",{
      p_store:d.store,p_page:d.page,p_request:d.requestId,p_digest:fingerprint+"."+mac("recover",[session,st.id,d.page,d.requestId]),p_ip_digest:mac("ip",[st.id,ip]),p_phone_digest:mac("phone",[st.id,b.phone]),
      p_buyer:{name:b.name,phone:b.phone,wilaya:d.wilaya,delivery:d.delivery,commune:b.commune,address:b.address,fields:b.fields},
      p_quote:quote,p_context:{ip},...(attribution?{p_attribution:attribution}:{}),
    });
    if(saved.error) throw saved.error;
    const outcome=z.object({status:z.string(),receipt:z.uuid().optional()}).parse(saved.data);
    if(outcome.status==="accepted"&&outcome.receipt) return accepted(db,st,outcome.receipt,b.consent && req.headers.get("sec-gpc")!=="1");
    if(outcome.status==="blocked") return reply({status:"blocked",whatsappUrl:checkoutWhatsApp(st.settings)});
    return reply({status:outcome.status},outcome.status==="limited"?429:409);
  } catch { return reply({status:"unavailable"},503); }
}

/** Read-only recovery. No quote, catalog price or buyer fields are needed after commit. */
export async function recoverCheckout(req:Request) {
  try {
    if(!checkoutOriginAllowed(req)) return reply({status:"forbidden"},403);
    const input=choice.pick({store:true,page:true,requestId:true}).strict().safeParse(await read(req));
    if(!input.success) return reply({status:"invalid"},400);
    if(req.headers.has("x-mnw-domain-store") && req.headers.get("x-mnw-domain-store")!==input.data.store) return reply({status:"forbidden"},403);
    const session=checkoutSession(req);
    if(!session) return reply({status:"session_expired"},401);
    const {store,page,requestId}=input.data;
    const db=await createAdminClient();
    const st=await db.from("stores").select("id,workspace_id,slug,settings").eq("slug",store).maybeSingle();
    if(st.error) throw st.error;
    if(!st.data) return reply({status:"unknown"},404);
    const ip=process.env.VERCEL==="1"?req.headers.get("x-vercel-forwarded-for")?.trim():process.env.NODE_ENV==="production"?null:"127.0.0.1";
    if(!ip||!isIP(ip)) return reply({status:"unavailable"},503);
    const slot=await db.rpc("reserve_tracking_browse_slot",{p_workspace:st.data.workspace_id,p_store:st.data.id,p_bucket:mac("recover-read",[st.data.id,ip])});
    if(slot.error) throw slot.error;
    if(!slot.data) return reply({status:"limited"},429);
    const saved=await db.from("store_checkout_receipts").select("request_digest,receipt_id,expires_at")
      .eq("store_id",st.data.id).eq("request_id",requestId).maybeSingle();
    if(saved.error) throw saved.error;
    const binding=saved.data?.request_digest.split(".")[1];
    if(!saved.data) {
      const captured=await db.from("checkout_sessions").select("request_digest,status")
        .eq("store_id",st.data.id).eq("workspace_id",st.data.workspace_id).eq("page_slug",page).eq("request_id",requestId).maybeSingle();
      if(captured.error) throw captured.error;
      const proof=captured.data?.request_digest.split(".")[1];
      if(captured.data && captured.data.status!=="converted" && proof && same(proof,mac("recover",[session,st.data.id,page,requestId])))
        return reply({status:"blocked",whatsappUrl:checkoutWhatsApp(st.data.settings)});
      return reply({status:"unknown"},404);
    }
    if(!binding || !same(binding,mac("recover",[session,st.data.id,page,requestId]))) return reply({status:"unknown"},404);
    if(Date.parse(saved.data.expires_at)<=Date.now()) return reply({status:"expired"},410);
    return accepted(db,st.data,saved.data.receipt_id,false);
  } catch { return reply({status:"unavailable"},503); }
}

export async function readCheckoutReceipt(store:string,receipt:string,cookieValue?:string) {
  if(!storeSlugSchema.safeParse(store).success||!z.uuid().safeParse(receipt).success||!cookieValue) return null;
  try { if(!same(cookieValue,mac("receipt",[store,receipt]))) return null; } catch { return null; }
  const db=await createAdminClient();
  const st=await db.from("stores").select("id").eq("slug",store).maybeSingle();
  if(st.error) throw new Error("Receipt unavailable");
  if(!st.data) return null;
  const rc=await db.from("store_checkout_receipts").select("selection,merchandise,delivery_fee,order:orders!receipt_parent_scope(order_seq)")
    .eq("store_id",st.data.id).eq("receipt_id",receipt).gt("expires_at",new Date().toISOString()).maybeSingle();
  if(rc.error) throw new Error("Receipt unavailable");
  if(!rc.data) return null;
  const selection=z.array(z.object({label:z.string(),quantity:z.number(),unitPrice:z.number()})).parse(rc.data.selection);
  return {reference:formatOrderNo(rc.data.order?.order_seq),selection,merchandise:rc.data.merchandise,deliveryFee:rc.data.delivery_fee,total:rc.data.merchandise+rc.data.delivery_fee};
}

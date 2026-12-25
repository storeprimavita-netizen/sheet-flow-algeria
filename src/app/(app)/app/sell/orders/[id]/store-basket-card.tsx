"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Select,SelectTrigger,SelectContent,SelectItem,SelectValue } from "@/components/ui/select";
import { formatCurrency } from "@/lib/format";
import { requoteStoreBasket } from "../actions";

type Size = {id:string;label:string;isActive:boolean};
type Line = {variant_id:string|null;selection_label:string;quantity:number};
export function StoreBasketCard({orderId,sizes,lines}:{orderId:string;sizes:Size[];lines:Line[]}) {
  const t=useTranslations("orders");
  const router=useRouter();
  const [pieces,setPieces]=useState<(string|null)[]>(()=>lines.flatMap(line=>Array<string|null>(line.quantity).fill(line.variant_id)));
  const [preview,setPreview]=useState<{oldTotal:number;newTotal:number;snapshot:string}|null>(null);
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState<"failed"|"saved"|null>(null);
  const choose=(next:(string|null)[])=>{setPieces(next);setPreview(null);setFeedback(null);};
  async function save() {
    setBusy(true);
    try {
      const result=await requoteStoreBasket(orderId,pieces,preview?.snapshot);
      if(!result.ok) {setPreview(null);setFeedback("failed");return;}
      if(!preview) {setPreview(result);setFeedback(null);return;}
      setPreview(null);setFeedback("saved");router.refresh();
    } catch {setPreview(null);setFeedback("failed");}
    finally {setBusy(false);}
  }
  const active=sizes.filter(s=>s.isActive);
  return <section className="card-surface space-y-3 rounded-xl p-5" aria-busy={busy}>
    <h2 className="text-sm font-semibold">{t("basketTitle")}</h2>
    {pieces.map((v,i)=><div key={i} className="flex items-center gap-2">
      {sizes.length ? <Select value={v??""} disabled={busy} onValueChange={id=>choose(pieces.map((old,j)=>i===j?id:old))}>
        <SelectTrigger aria-label={t("basketPiece",{n:i+1})}><SelectValue/></SelectTrigger>
        <SelectContent>{sizes.filter(s=>s.isActive||s.id===v).map(s=><SelectItem disabled={!s.isActive} key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
      </Select> : <span>{t("basketPiece",{n:i+1})}</span>}
      <Button type="button" variant="outline" disabled={busy||pieces.length===1} onClick={()=>choose(pieces.filter((_,j)=>j!==i))}>{t("basketRemove")}</Button>
    </div>)}
    <Button type="button" variant="outline" disabled={busy||pieces.length>=50||(sizes.length>0&&!active.length)} onClick={()=>choose([...pieces,active[0]?.id??null])}>{t("basketAdd")}</Button>
    {preview && <p role="status">{t("basketChangeAmounts",{before:formatCurrency(preview.oldTotal),after:formatCurrency(preview.newTotal)})}</p>}
    <Button type="button" disabled={busy} onClick={save}>{t(preview?"basketConfirm":"basketQuote")}</Button>
    {feedback && <p role={feedback==="failed"?"alert":"status"}>{t(feedback==="failed"?"basketQuoteUnavailable":"sizeSaved")}</p>}
  </section>;
}

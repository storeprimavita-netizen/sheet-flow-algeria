-- Admin edits a line-backed basket only while the parcel is undispatched. Preview and commit
-- run the same project price/offer rules. Client input contains a choice and the last preview.
create function public.change_store_order_variant(p_order uuid,p_line uuid,p_variant uuid,p_expected jsonb default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  o public.orders; pr public.products; deal public.product_offers; line public.order_lines;
  size public.product_variants; vid uuid; label text; unit numeric; subtotal numeric:=0; next_total numeric;
  before_lines jsonb:='[]'; after_lines jsonb:='[]'; offer jsonb:=null; preview jsonb; found_line boolean:=false;
  deficit bigint; pool bigint;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into strict o from public.orders where id=p_order and workspace_id=public.current_workspace_id() for update;
  if o.exact_merchandise is null or o.delivery_status<>'wait_for_deposit' or o.confirmation_status='cancelled'
    or o.swapped_to_order_id is not null or exists(select from public.orders where swapped_to_order_id=o.id)
    or exists(select from public.shipment_dispatch_claims where order_id=o.id)
    or exists(select from public.shipments where order_id=o.id)
    then raise exception 'Order cannot be edited'; end if;
  select * into strict pr from public.products where id=o.product_id and workspace_id=o.workspace_id and is_active for update;
  perform 1 from public.product_variants where product_id=pr.id order by id for update;
  perform 1 from public.product_option_values where product_id=pr.id order by id for share;
  for line in select * from public.order_lines where order_id=o.id order by position for update loop
    found_line:=found_line or line.id=p_line;
    vid:=case when line.id=p_line then p_variant else line.variant_id end;
    select * into strict size from public.product_variants where id=vid and product_id=pr.id and is_active;
    label:=public.variant_label(vid);
    unit:=case when pr.pricing_mode='per_value' then round(pr.sale_price)+coalesce((
      select sum(ov.price_delta) from public.product_variant_values vv join public.product_option_values ov on ov.id=vv.value_id
      where vv.variant_id=vid),0)
      when pr.pricing_mode='per_variant' then coalesce(size.price_override,round(pr.sale_price)) else round(pr.sale_price) end;
    if label is null or unit is null or unit<=0 then raise exception 'Selection unavailable'; end if;
    before_lines:=before_lines||jsonb_build_array(jsonb_build_object('id',line.id,'variant',line.variant_id,'qty',line.quantity,'unit',line.unit_price));
    after_lines:=after_lines||jsonb_build_array(jsonb_build_object('id',line.id,'variant',vid,'qty',line.quantity,'unit',unit,'label',label));
    subtotal:=subtotal+unit*line.quantity;
  end loop;
  if not found_line then raise exception 'Order line not found'; end if;
  with held as (
    select variant_id,-sum(delta) as n from public.stock_movements where order_id=o.id and product_id=pr.id
      and reason=any(public.stock_order_reasons()) group by variant_id
  ), demand as (
    select (j->>'variant')::uuid id,sum((j->>'qty')::int) n from jsonb_array_elements(after_lines) j group by 1
  )
  select coalesce(sum(greatest(0,d.n-(v.stock+coalesce(h.n,0)))) filter(where d.n is not null),0),
    greatest(0,pr.stock-coalesce(sum(v.stock),0)+coalesce((select n from held where variant_id is null),0))
    into deficit,pool from public.product_variants v left join held h on h.variant_id=v.id left join demand d on d.id=v.id where v.product_id=pr.id;
  if deficit>pool then raise exception 'Selected stock unavailable'; end if;
  next_total:=subtotal;
  if o.quantity>1 then
    select * into deal from public.product_offers where product_id=pr.id and kind='quantity' and qty=o.quantity and is_active
      and (active_from is null or active_from<=statement_timestamp()) and (active_to is null or active_to>statement_timestamp())
      order by total_price,position,id limit 1 for share;
    if found then
      next_total:=least(subtotal,deal.total_price);
      offer:=jsonb_build_object('id',deal.id,'label',deal.label,'qty',deal.qty,'total',deal.total_price);
    end if;
  end if;
  preview:=jsonb_build_object('before',before_lines,'after',after_lines,'oldTotal',o.exact_merchandise,'newTotal',next_total,'offer',offer);
  if p_expected is null then return preview; end if;
  if p_expected is distinct from preview then raise exception 'Basket quote changed'; end if;
  update public.order_lines l set variant_id=(j->>'variant')::uuid,unit_price=(j->>'unit')::numeric,selection_label=j->>'label'
    from jsonb_array_elements(after_lines) j where l.order_id=o.id and l.id=(j->>'id')::uuid;
  update public.orders set exact_merchandise=next_total,offer_snapshot=offer where id=o.id;
  perform public.stock_reconcile_order(o.id,null,'order_stock_sync',null);
  return preview;
end $$;
revoke all on function public.change_store_order_variant(uuid,uuid,uuid,jsonb) from public,anon;
grant execute on function public.change_store_order_variant(uuid,uuid,uuid,jsonb) to authenticated;

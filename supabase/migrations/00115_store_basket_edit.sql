-- D102. Reuse checkout's size pricing and stock rules for a proposed replacement basket.
-- Admin preview produces the exact snapshot the save must match after acquiring the order lock.
create function public.requote_store_basket(p_order uuid,p_pieces jsonb,p_expected jsonb default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  o public.orders; pr public.products; deal public.product_offers; piece record; size public.product_variants;
  qty integer; label text; unit numeric; subtotal numeric:=0; next_total numeric; offer jsonb;
  before_lines jsonb; after_lines jsonb:='[]'; preview jsonb; deficit bigint; pool bigint;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into strict o from public.orders where id=p_order and workspace_id=public.current_workspace_id() for update;
  if o.exact_merchandise is null or o.delivery_status<>'wait_for_deposit' or o.confirmation_status='cancelled'
    or o.swapped_to_order_id is not null or exists(select from public.orders where swapped_to_order_id=o.id)
    or exists(select from public.shipment_dispatch_claims where order_id=o.id)
    or exists(select from public.shipments where order_id=o.id)
    then raise exception 'Order cannot be edited'; end if;
  if jsonb_typeof(p_pieces) is distinct from 'array' or jsonb_array_length(p_pieces) not between 1 and 50 then raise exception 'Invalid basket'; end if;
  if exists(select from jsonb_array_elements(p_pieces) j where jsonb_typeof(j) not in ('string','null')) then raise exception 'Invalid selection'; end if;
  select * into strict pr from public.products where id=o.product_id and workspace_id=o.workspace_id and is_active for update;
  perform 1 from public.product_variants where product_id=pr.id order by id for update;
  perform 1 from public.product_option_values where product_id=pr.id order by id for share;
  select jsonb_agg(jsonb_build_object('id',id,'variant',variant_id,'qty',quantity,'label',selection_label,'unit',unit_price) order by position)
    into before_lines from public.order_lines where order_id=o.id;
  for piece in select val::uuid as vid,count(*)::integer as n from jsonb_array_elements_text(p_pieces) with ordinality x(val,pos)
    group by val::uuid order by min(pos) loop
    if piece.vid is null then
      if exists(select from public.product_variants where product_id=pr.id) then raise exception 'A size is required'; end if;
      label:=pr.name; unit:=round(pr.sale_price);
    else
      select * into strict size from public.product_variants where id=piece.vid and product_id=pr.id and is_active;
      label:=public.variant_label(piece.vid);
      unit:=case when pr.pricing_mode='per_value' then round(pr.sale_price)+coalesce((
        select sum(ov.price_delta) from public.product_variant_values vv join public.product_option_values ov on ov.id=vv.value_id where vv.variant_id=piece.vid),0)
        when pr.pricing_mode='per_variant' then coalesce(size.price_override,round(pr.sale_price)) else round(pr.sale_price) end;
    end if;
    if label is null or unit is null or unit<=0 then raise exception 'Selection unavailable'; end if;
    subtotal:=subtotal+unit*piece.n;
    after_lines:=after_lines||jsonb_build_array(jsonb_build_object('variant',piece.vid,'qty',piece.n,'unit',unit,'label',label));
  end loop;
  qty:=jsonb_array_length(p_pieces);
  with held as (
    select variant_id,-sum(delta) as n from public.stock_movements where order_id=o.id and product_id=pr.id
      and reason=any(public.stock_order_reasons()) group by variant_id
  ), demand as (
    select (j->>'variant')::uuid id,(j->>'qty')::integer n from jsonb_array_elements(after_lines) j
  )
  select coalesce(sum(greatest(0,d.n-(v.stock+coalesce(h.n,0)))) filter(where d.n is not null),0)
      +coalesce((select n from demand where id is null),0),
    greatest(0,pr.stock-coalesce(sum(v.stock),0)+coalesce((select n from held where variant_id is null),0))
    into deficit,pool from public.product_variants v left join held h on h.variant_id=v.id left join demand d on d.id=v.id where v.product_id=pr.id;
  if deficit>pool then raise exception 'Selected stock unavailable'; end if;
  next_total:=subtotal;
  select * into deal from public.product_offers po where po.product_id=pr.id and po.kind='quantity' and po.qty=jsonb_array_length(p_pieces) and po.is_active
    and (po.active_from is null or po.active_from<=statement_timestamp()) and (po.active_to is null or po.active_to>statement_timestamp())
    order by po.total_price,po.position,po.id limit 1 for share;
  if found then
    next_total:=least(subtotal,deal.total_price);
    offer:=jsonb_build_object('id',deal.id,'label',deal.label,'qty',deal.qty,'total',deal.total_price);
  end if;
  preview:=jsonb_build_object('before',before_lines,'after',after_lines,'oldTotal',o.exact_merchandise,'newTotal',next_total,'offer',offer);
  if p_expected is null then return preview; end if;
  if p_expected is distinct from preview then raise exception 'Basket quote changed'; end if;
  delete from public.order_lines where order_id=o.id;
  insert into public.order_lines(workspace_id,order_id,product_id,position,variant_id,selection_label,quantity,unit_price)
    select o.workspace_id,o.id,pr.id,pos-1,(j->>'variant')::uuid,j->>'label',(j->>'qty')::integer,(j->>'unit')::numeric
    from jsonb_array_elements(after_lines) with ordinality x(j,pos);
  update public.orders set exact_merchandise=next_total,offer_snapshot=offer,quantity=qty where id=o.id;
  perform public.stock_reconcile_order(o.id,null,'order_stock_sync',null);
  insert into public.audit_log(workspace_id,actor,table_name,row_id,action,old_row,new_row) values
    (o.workspace_id,auth.uid(),'orders',o.id::text,'UPDATE',
      jsonb_build_object('lines',before_lines,'merchandise',o.exact_merchandise),
      jsonb_build_object('lines',after_lines,'merchandise',next_total,'offer',offer));
  return preview;
end $$;
revoke all on function public.requote_store_basket(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.requote_store_basket(uuid,jsonb,jsonb) to authenticated;

-- Keep variant-only API backwards compatible through the same reprice / audit transaction.
create or replace function public.change_store_order_variant(p_order uuid,p_line uuid,p_variant uuid,p_expected jsonb default null)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare pieces jsonb;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  perform 1 from public.orders where id=p_order and workspace_id=public.current_workspace_id() for update;
  if not found or not exists(select from public.order_lines where order_id=p_order and id=p_line) then raise exception 'Order line not found'; end if;
  select jsonb_agg(case when l.id=p_line then p_variant else l.variant_id end order by l.position,n)
    into pieces from public.order_lines l cross join lateral generate_series(1,l.quantity) n where l.order_id=p_order;
  return public.requote_store_basket(p_order,pieces,p_expected);
end $$;

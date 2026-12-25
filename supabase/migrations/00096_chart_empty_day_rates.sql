-- Reuse the identical empty-day result instead of re-running KPI/RLS queries per empty day.
-- No change to date ranges, financial calculations, rate formulas, or authorization.
create or replace function public.kpi_daily(
  p_from date default null, p_to date default null, p_product uuid[] default null,
  p_filters jsonb default null
) returns table (day date, rates jsonb, money jsonb, immature boolean)
language plpgsql stable security invoker set search_path = public as $$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Africa/Algiers')::date;
  v_has_filters boolean := p_filters is not null and p_filters <> '{}'::jsonb;
  v_ids uuid[]; v_pnl jsonb; v_from date; v_to date; v_days int;
  v_empty_rates jsonb; v_fixed numeric; v_fee numeric; v_cents bigint; v_base bigint; v_extra bigint;
begin
  if not public.is_admin() then return; end if;
  perform public.chart_range_ok(p_from, p_to);
  v_ids := array(select k.id from public.kpi_order_set(p_from, p_to, p_product, p_filters) k);
  v_pnl := public.pnl_lines(v_ids, p_from, p_to, p_product, v_has_filters);
  v_from := (v_pnl->>'period_from')::date;
  v_to := (v_pnl->>'period_to')::date;
  v_days := (v_pnl->>'days')::int;
  if v_days > 366 then
    -- longer than 366 days: the series is the LAST 366 days and every money figure is
    -- pnl_lines of that same window, so the days still sum exactly to a period total
    v_from := v_to - 365;
    v_ids := array(select k.id from public.kpi_order_set(v_from, v_to, p_product, p_filters) k);
    v_pnl := public.pnl_lines(v_ids, v_from, v_to, p_product, v_has_filters);
    v_days := (v_pnl->>'days')::int;
  end if;
  v_fixed := (v_pnl->>'fixed_fees')::numeric;
  v_fee := (v_pnl->>'return_fee_unit')::numeric;
  v_cents := round(v_fixed * 100)::bigint;
  v_base := v_cents / greatest(v_days, 1);
  v_extra := v_cents % greatest(v_days, 1);

  v_empty_rates := public.kpi_rates('{}'::uuid[]);
  return query
  with od as (
    select (coalesce(o.placed_at, o.created_at) at time zone 'Africa/Algiers')::date as day,
           array_agg(o.id) as ids,
           coalesce(sum(o.sale_price * o.quantity) filter (where o.delivery_status = 'delivered' and o.swapped_to_order_id is null), 0) as revenue,
           coalesce(sum(pc.sourcing_cost_dzd * o.quantity) filter (where o.delivery_status = 'delivered' and o.swapped_to_order_id is null), 0) as cogs,
           count(*) filter (where o.delivery_status = 'returned' and o.swapped_to_order_id is null) as returned
      from public.orders o
      left join public.product_costs pc on pc.product_id = o.product_id
     where o.id = any (v_ids)
     group by 1
  ), ad as (
    select a.spent_on as day, sum(a.amount_dzd) as amt
      from public.ad_spend_daily a
     where a.workspace_id = public.current_workspace_id() and a.spent_on between v_from and v_to
       and (p_product is null or a.product_id = any (p_product))
     group by 1
  ), ex as (
    select e.spent_on as day, sum(e.amount_dzd) as amt
      from public.expenses e
     where e.workspace_id = public.current_workspace_id() and e.spent_on between v_from and v_to
       and (p_product is null or e.product_id = any (p_product))
     group by 1
  ), m as (
    select g.day,
           coalesce(od.ids, '{}'::uuid[]) as ids,
           coalesce(od.revenue, 0) as revenue,
           coalesce(od.cogs, 0) as cogs,
           coalesce(od.returned, 0) * v_fee as return_fees,
           coalesce(ad.amt, 0) as ads,
           coalesce(ex.amt, 0) as expenses,
           case when g.day > v_to then 0
                else (v_base + case when (g.day - v_from) < v_extra then 1 else 0 end)::numeric / 100 end as fixed
      -- the series runs to the last order day too, so a future-dated order is in the days
      -- exactly as it is in pnl_lines (the order set has no end date when p_to is null)
      from (select x::date as day from generate_series(v_from, greatest(v_to, coalesce((select max(od.day) from od), v_to)), interval '1 day') x) g
      left join od on od.day = g.day
      left join ad on ad.day = g.day
      left join ex on ex.day = g.day
  )
  select m.day,
         case when cardinality(m.ids) = 0 then v_empty_rates else public.kpi_rates(m.ids) end,
         case when v_has_filters then null else jsonb_build_object(
           'revenue', m.revenue, 'cogs', m.cogs, 'return_fees', m.return_fees,
           'ad_spend', m.ads, 'expenses', m.expenses, 'fixed', m.fixed,
           'costs', m.cogs + m.return_fees + m.ads + m.expenses + m.fixed,
           'net_profit', m.revenue - (m.cogs + m.return_fees + m.ads + m.expenses + m.fixed)) end,
         m.day > v_today - 7
    from m
   order by m.day;
end; $$;


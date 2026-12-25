
-- D99. Preserve historical null semantics and all recognition, scope and fee predicates.
create function public.order_merchandise(p_exact numeric, p_unit numeric, p_quantity integer)
returns numeric language sql immutable parallel safe set search_path = pg_catalog
as $$ select coalesce(p_exact, p_unit * p_quantity) $$;
revoke all on function public.order_merchandise(numeric,numeric,integer) from public,anon;
grant execute on function public.order_merchandise(numeric,numeric,integer) to authenticated,service_role;


create or replace function public.pnl_lines(
  p_order_ids uuid[],
  p_from      date,
  p_to        date,
  p_product   uuid[],
  p_filtered  boolean
) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare
  v_ws uuid := public.current_workspace_id();
  v_from date; v_to date; v_days int;
  v_received int; v_confirmed int; v_delivered int; v_returned int; v_cancelled int;
  v_revenue numeric; v_cogs numeric; v_cash numeric;
  v_return_fee numeric; v_ad_test numeric; v_ad_scaling numeric; v_expenses numeric;
  v_fixed_month numeric; v_ws_delivered int; v_share numeric; v_fixed numeric;
  v_net numeric;
begin
  if not public.is_admin() then return null; end if;

  v_from := coalesce(p_from,
    (select min((coalesce(placed_at, created_at) at time zone 'Africa/Algiers')::date) from public.orders where workspace_id = v_ws),
    (now() at time zone 'Africa/Algiers')::date);
  v_to   := coalesce(p_to, (now() at time zone 'Africa/Algiers')::date);
  v_days := greatest(v_to - v_from + 1, 1);

  select count(*),
         count(*) filter (where o.confirmation_status = 'confirmed'),
         count(*) filter (where o.delivery_status = 'delivered' and o.swapped_to_order_id is null),
         count(*) filter (where o.delivery_status = 'returned' and o.swapped_to_order_id is null),
         count(*) filter (where o.confirmation_status = 'cancelled' or o.delivery_status = 'cancelled'),
         coalesce(sum(public.order_merchandise(o.exact_merchandise, o.sale_price, o.quantity)) filter (where o.delivery_status = 'delivered' and o.swapped_to_order_id is null), 0),
         coalesce(sum(pc.sourcing_cost_dzd * o.quantity) filter (where o.delivery_status = 'delivered' and o.swapped_to_order_id is null), 0),
         coalesce(sum(public.order_merchandise(o.exact_merchandise, o.sale_price, o.quantity)) filter (
           where o.delivery_status = 'delivered' and o.swapped_to_order_id is null
             and not exists (select 1 from public.cash_collections c where c.order_id = o.id)), 0)
    into v_received, v_confirmed, v_delivered, v_returned, v_cancelled, v_revenue, v_cogs, v_cash
    from public.orders o
    left join public.product_costs pc on pc.product_id = o.product_id
   where o.id = any (p_order_ids);

  select coalesce((value->>'amount')::numeric, 150) into v_return_fee
    from public.settings where workspace_id = v_ws and key = 'return_fee';
  v_return_fee := coalesce(v_return_fee, 150);

  select coalesce(sum(a.amount_dzd) filter (where a.kind = 'test'), 0),
         coalesce(sum(a.amount_dzd) filter (where a.kind <> 'test'), 0)
    into v_ad_test, v_ad_scaling
    from public.ad_spend_daily a
   where a.workspace_id = v_ws and a.spent_on between v_from and v_to
     and (p_product is null or a.product_id = any (p_product));

  select coalesce(sum(e.amount_dzd), 0) into v_expenses
    from public.expenses e
   where e.workspace_id = v_ws and e.spent_on between v_from and v_to
     and (p_product is null or e.product_id = any (p_product));

  select coalesce(sum(amount_dzd), 0) into v_fixed_month
    from public.fixed_fees where workspace_id = v_ws and is_active;

  if p_filtered or p_product is not null then
    select count(*) into v_ws_delivered from public.orders o
     where o.id in (select k.id from public.kpi_order_set(v_from, v_to, null) k)
       and o.delivery_status = 'delivered' and o.swapped_to_order_id is null;
    v_share := case when v_ws_delivered = 0 then 0 else v_delivered::numeric / v_ws_delivered end;
  else
    v_share := 1;
  end if;
  v_fixed := round(v_fixed_month * v_days / 30.0 * v_share, 2);

  v_net := v_revenue - v_cogs - v_returned * v_return_fee
           - v_ad_test - v_ad_scaling - v_expenses - v_fixed;

  return jsonb_build_object(
    'period_from', v_from, 'period_to', v_to, 'days', v_days,
    'orders_received', v_received, 'orders_confirmed', v_confirmed,
    'orders_delivered', v_delivered, 'orders_returned', v_returned,
    'orders_cancelled', v_cancelled,
    'revenue', v_revenue,
    'cogs', v_cogs,
    'return_fee_unit', v_return_fee,
    'return_fees', v_returned * v_return_fee,
    'ad_spend_test', v_ad_test,
    'ad_spend_scaling', v_ad_scaling,
    'ad_spend', v_ad_test + v_ad_scaling,
    'expenses', v_expenses,
    'fixed_fees_monthly', v_fixed_month,
    'fixed_share', v_share,
    'fixed_fees', v_fixed,
    'net_profit', v_net,
    'cash_to_collect', v_cash
  );
end; $$;

create or replace function public.dashboard_stats(
  p_from                date default null,
  p_to                  date default null,
  p_product             uuid[] default null,
  p_wilaya              int[] default null,
  p_source              order_source[] default null,
  p_conf_agent          uuid[] default null,
  p_deliv_agent         uuid[] default null,
  p_confirmation_status confirmation_status[] default null,
  p_delivery_status     delivery_status[] default null,
  p_agent               uuid[] default null
) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare
  v_ws    uuid := public.current_workspace_id();
  v_admin boolean := public.is_admin();
  v_order_ids uuid[];
  v_received  int; v_confirmed int; v_shipped int; v_delivered int;
  v_cancelled int; v_returned  int;
  v_kpi jsonb; v_filtered boolean;
  v_category  jsonb; v_wilaya jsonb; v_agent jsonb; v_product jsonb;
  v_conf_breakdown jsonb; v_deliv_breakdown jsonb;
  v_pnl jsonb;
  v_min_orders int; v_min_rate numeric;
begin
  select array_agg(o.id) into v_order_ids
  from public.orders o
  where o.workspace_id = v_ws
    and o.id in (select k.id from public.kpi_order_set(p_from, p_to, p_product) k)
    and (p_wilaya      is null or o.wilaya_code = any (p_wilaya))
    and (p_source      is null or o.source = any (p_source))
    and (p_conf_agent  is null or o.assigned_confirmation_agent = any (p_conf_agent))
    and (p_deliv_agent is null or o.assigned_delivery_agent = any (p_deliv_agent))
    and (p_confirmation_status is null or o.confirmation_status = any (p_confirmation_status))
    and (p_delivery_status     is null or o.delivery_status = any (p_delivery_status))
    and (p_agent is null or o.assigned_confirmation_agent = any (p_agent)
                         or o.assigned_delivery_agent = any (p_agent));

  v_filtered := p_wilaya is not null or p_source is not null or p_conf_agent is not null
    or p_deliv_agent is not null or p_confirmation_status is not null
    or p_delivery_status is not null or p_agent is not null;

  -- P1-1: every rate and funnel count comes from kpi_lines (the one KPI source)
  v_kpi := public.kpi_lines(coalesce(v_order_ids, '{}'), p_from, p_to, p_product, v_filtered);
  v_received  := (v_kpi->'counts'->>'received')::int;
  v_confirmed := (v_kpi->'counts'->>'confirmed')::int;
  v_delivered := (v_kpi->'counts'->>'delivered')::int;
  v_returned  := (v_kpi->'counts'->>'returned')::int;
  select count(*) filter (where o.confirmation_status = 'cancelled' or o.delivery_status = 'cancelled'),
         count(*) filter (where o.delivery_status = 'returned'
           or public.order_stock_target(o.delivery_status, o.quantity, o.swapped_to_order_id is not null,
                exists (select 1 from public.orders r
                         where r.swapped_to_order_id = o.id and r.workspace_id = o.workspace_id),
                o.confirmation_status) < 0)
    into v_cancelled, v_shipped
    from public.orders o where o.id = any (coalesce(v_order_ids, '{}'));

  select jsonb_agg(jsonb_build_object('status', b.confirmation_status, 'count', b.n))
  into v_conf_breakdown
  from (
    select o.confirmation_status, count(*) as n
    from public.orders o
    where o.id = any (v_order_ids)
    group by o.confirmation_status
  ) b;

  select jsonb_agg(jsonb_build_object('status', b.delivery_status, 'count', b.n))
  into v_deliv_breakdown
  from (
    select o.delivery_status, count(*) as n
    from public.orders o
    where o.id = any (v_order_ids)
    group by o.delivery_status
  ) b;

  if v_admin then
    -- 15b: every money line comes from pnl_lines() — the one P&L formula.
    v_pnl := v_kpi->'pnl';

    select jsonb_agg(jsonb_build_object('category', c.category, 'amount_dzd', c.amount_dzd))
    into v_category
    from (
      select e.category, sum(e.amount_dzd) as amount_dzd
      from public.expenses e
      where e.workspace_id = v_ws
        and (p_from is null or e.spent_on >= p_from)
        and (p_to   is null or e.spent_on <= p_to)
        and (p_product is null or e.product_id = any (p_product))
      group by e.category
    ) c;

    select coalesce((s.value->>'min_orders')::int, 10),
           coalesce((s.value->>'min_delivery_rate')::numeric, 40)
      into v_min_orders, v_min_rate
      from public.settings s
      where s.workspace_id = v_ws and s.key = 'stop_shipping_rule';
    v_min_orders := coalesce(v_min_orders, 10);
    v_min_rate   := coalesce(v_min_rate, 40);

    -- delivery rate and the auto stop-shipping flag come from kpi_rates; the
    -- flag needs matured data (den >= 10, little still in flight) and the rule
    select jsonb_agg(to_jsonb(w) order by w.total_orders desc) into v_wilaya
    from (
      select g.wilaya_code, g.wilaya_name, g.total_orders,
             (k->'counts'->>'confirmed')::int as confirmed_orders,
             (k->'counts'->>'delivered')::int as delivered_orders,
             (k->'counts'->>'returned')::int  as returned_orders,
             round(100 * (k->'delivery'->>'value')::numeric, 1) as delivery_rate,
             coalesce(wf.stop_shipping, false) as stop_shipping_manual,
             coalesce((k->'delivery'->>'matured')::boolean
                      and (k->'delivery'->>'den')::int >= v_min_orders
                      and 100 * (k->'delivery'->>'value')::numeric < v_min_rate, false)
               as stop_shipping_auto
      from (
        select o.wilaya_code, wl.name as wilaya_name, count(*) as total_orders,
               array_agg(o.id) as ids
        from public.orders o
        left join public.wilayas wl on wl.code = o.wilaya_code
        where o.id = any (v_order_ids)
        group by o.wilaya_code, wl.name
      ) g
      cross join lateral public.kpi_rates(g.ids, p_from, p_to) k
      left join public.wilaya_fees wf
        on wf.workspace_id = v_ws and wf.wilaya_code = g.wilaya_code
    ) w;

    select jsonb_agg(to_jsonb(a)) into v_agent
    from (
      select h.actor as user_id, pr.display_name, h.stage,
             count(distinct h.order_id) as orders_handled,
             count(*) filter (where h.to_status = 'confirmed') as confirmed,
             count(*) filter (where h.to_status = 'delivered') as delivered,
             count(*) filter (where h.to_status in ('cancelled', 'returned')) as lost,
             extract(epoch from avg(h.created_at - o.created_at)
               filter (where h.to_status in ('confirmed', 'cancelled'))) as avg_decision_seconds
      from public.order_status_history h
      join public.orders o on o.id = h.order_id
      left join public.profiles pr on pr.user_id = h.actor
      where o.id = any (v_order_ids) and h.actor is not null
      group by h.actor, pr.display_name, h.stage
    ) a;

    select jsonb_agg(to_jsonb(p)) into v_product
    from (
      select o.product_id, pd.name,
             count(*) as orders_received,
             count(*) filter (where o.confirmation_status = 'confirmed') as orders_confirmed,
             count(*) filter (where o.delivery_status = 'delivered' and o.swapped_to_order_id is null)     as orders_delivered,
             count(*) filter (where o.delivery_status = 'returned' and o.swapped_to_order_id is null)      as orders_returned,
             round(100 * (public.kpi_rates(array_agg(o.id), p_from, p_to)->'confirmation'->>'value')::numeric, 1)
               as confirmation_rate,
             round(100 * (public.kpi_rates(array_agg(o.id), p_from, p_to)->'delivery'->>'value')::numeric, 1)
               as delivery_rate,
             coalesce(sum(public.order_merchandise(o.exact_merchandise, o.sale_price, o.quantity)) filter (where o.delivery_status = 'delivered' and o.swapped_to_order_id is null), 0)
               as revenue_dzd
      from public.orders o
      join public.products pd on pd.id = o.product_id
      where o.id = any (v_order_ids)
      group by o.product_id, pd.name
    ) p;

  end if;

  return jsonb_build_object(
    'is_admin', v_admin,
    'stage_counts', jsonb_build_object(
      'received', v_received, 'confirmed', v_confirmed, 'shipped', v_shipped,
      'delivered', v_delivered, 'cancelled', v_cancelled, 'returned', v_returned
    ),
    'funnel', jsonb_build_array(
      jsonb_build_object('stage', 'received',  'count', v_received),
      jsonb_build_object('stage', 'confirmed', 'count', v_confirmed),
      jsonb_build_object('stage', 'shipped',   'count', v_shipped),
      jsonb_build_object('stage', 'delivered', 'count', v_delivered)
    ),
    'kpis', jsonb_build_object(
      'revenue_dzd',     (v_pnl->>'revenue')::numeric,
      'invested_dzd',    (v_pnl->>'revenue')::numeric - (v_pnl->>'net_profit')::numeric,
      'net_profit_dzd',  (v_pnl->>'net_profit')::numeric,
      'confirmation_rate', round(100 * (v_kpi->'confirmation'->>'value')::numeric, 1),
      'delivery_rate',     round(100 * (v_kpi->'delivery'->>'value')::numeric, 1)
    ),
    'pnl',               v_pnl,
    'kpi',               v_kpi,
    'category_spending', coalesce(v_category, '[]'::jsonb),
    'per_wilaya',        coalesce(v_wilaya, '[]'::jsonb),
    'per_agent',         coalesce(v_agent, '[]'::jsonb),
    'per_product',       coalesce(v_product, '[]'::jsonb),
    'stop_shipping_min_orders', v_min_orders,
    'confirmation_breakdown', coalesce(v_conf_breakdown, '[]'::jsonb),
    'delivery_breakdown',     coalesce(v_deliv_breakdown, '[]'::jsonb)
  );
end; $$;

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
           coalesce(sum(public.order_merchandise(o.exact_merchandise, o.sale_price, o.quantity)) filter (where o.delivery_status = 'delivered' and o.swapped_to_order_id is null), 0) as revenue,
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

create or replace view public.product_stats
with (security_invoker = true) as
select p.id, p.workspace_id, p.name, p.status, p.stock,
       (k.r->'counts'->>'received')::bigint  as orders_received,
       (k.r->'counts'->>'confirmed')::bigint as orders_confirmed,
       (k.r->'counts'->>'delivered')::bigint as orders_delivered,
       (k.r->'counts'->>'returned')::bigint  as orders_returned,
       round(100 * (k.r->'confirmation'->>'value')::numeric, 1) as confirmation_rate,
       round(100 * (k.r->'delivery'->>'value')::numeric, 1)     as delivery_rate,
       (select sum(public.order_merchandise(o.exact_merchandise, o.sale_price, o.quantity)) from public.orders o
         where o.id = any (g.ids) and o.delivery_status = 'delivered' and o.swapped_to_order_id is null) as revenue_dzd,
       (select sum(e.amount_dzd) from public.expenses e where e.product_id = p.id)   as expenses_dzd,
       (select sum(a.amount_dzd) from public.ad_spend_daily a where a.product_id = p.id) as ad_spend_dzd,
       (select pc.sourcing_cost_dzd from public.product_costs pc where pc.product_id = p.id) as sourcing_cost_dzd
from public.products p
cross join lateral (
  select coalesce(array_agg(o.id), '{}'::uuid[]) as ids
  from public.orders o
  where o.product_id = p.id
    and o.id in (select s.id from public.kpi_order_set(null, null, null, null) s)
) g
cross join lateral (select public.kpi_rates(g.ids) as r) k;

create or replace view public.customer_delivery_stats
with (security_invoker = true) as
with cohort as materialized (
  select id from public.kpi_order_set(null, null, null, null)
), eligible as (
  select c.workspace_id, c.id as customer_id, array_agg(o.id) filter (where o.id is not null) as ids,
         sum(public.order_merchandise(o.exact_merchandise, o.sale_price, o.quantity)) filter (where (select public.is_admin())
           and o.delivery_status = 'delivered' and o.swapped_to_order_id is null) as delivered_value
  from public.customers c
  left join public.orders o on o.customer_id = c.id and o.workspace_id = c.workspace_id
    and o.id in (select id from cohort)
  group by c.id
)
select e.workspace_id, e.customer_id,
       (k.rates->'delivery'->>'num')::int as delivery_numerator,
       (k.rates->'delivery'->>'den')::int as delivery_denominator,
       case when (k.rates->'delivery'->>'matured')::boolean
            then (k.rates->'delivery'->>'value')::numeric end as delivery_value,
       (k.rates->'delivery'->>'matured')::boolean as delivery_matured,
       case when (select public.is_admin()) then coalesce(e.delivered_value, 0) end as lifetime_delivered_value_dzd
from eligible e
cross join lateral public.kpi_rates(coalesce(e.ids, '{}'::uuid[])) k(rates);

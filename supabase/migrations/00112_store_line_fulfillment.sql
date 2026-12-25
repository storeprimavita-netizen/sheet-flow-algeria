create or replace function public.stock_reconcile_order(
  p_order_id uuid, p_product uuid, p_reason public.stock_reason, p_old_status public.delivery_status,
  p_old_confirmation public.confirmation_status default null)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.orders%rowtype;
  g record;
  v_linked boolean;
  v_repl boolean;
  v_piece_count integer;
  v_target integer;
  v_old_target integer;
  v_current integer;
  v_reason public.stock_reason;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then return; end if;

  v_linked := o.swapped_to_order_id is not null;
  v_repl := exists (select 1 from public.orders r where r.swapped_to_order_id = o.id and r.workspace_id = o.workspace_id);

  for g in
    select x.product_id, x.variant_id from (
      select m.product_id, m.variant_id from public.stock_movements m
        where m.order_id = o.id and m.reason = any(public.stock_order_reasons())
      union
      select o.product_id, o.variant_id where o.product_id is not null and o.exact_merchandise is null
      union select l.product_id,l.variant_id from public.order_lines l where l.order_id=o.id
    ) x
    where p_product is null or x.product_id = p_product order by x.product_id,x.variant_id
  loop
    if o.exact_merchandise is not null then
      select coalesce(sum(l.quantity),0)::integer into v_piece_count from public.order_lines l
        where l.order_id=o.id and l.product_id=g.product_id and l.variant_id is not distinct from g.variant_id;
    else
      v_piece_count:=case when g.product_id=o.product_id and g.variant_id is not distinct from o.variant_id then o.quantity else 0 end;
    end if;
    v_target:=public.order_stock_target(o.delivery_status,v_piece_count,v_linked,v_repl,o.confirmation_status);
    select coalesce(sum(delta), 0) into v_current from public.stock_movements
      where order_id = o.id and product_id = g.product_id and variant_id is not distinct from g.variant_id
        and reason = any(public.stock_order_reasons());
    continue when v_target = v_current;

    v_reason := p_reason;
    if v_reason is null then
      v_old_target := case when p_old_status is null then null
                           else public.order_stock_target(p_old_status, v_piece_count, v_linked, v_repl, coalesce(p_old_confirmation, o.confirmation_status)) end;
      v_reason := case
        when v_old_target is not distinct from v_current and v_target < v_current then 'order_shipped'
        when v_old_target is not distinct from v_current and v_target > v_current then 'order_returned'
        else 'order_stock_sync' end;
    end if;
    insert into public.stock_movements(workspace_id, product_id, variant_id, delta, reason, order_id, created_by)
    values (o.workspace_id, g.product_id, g.variant_id, v_target - v_current, v_reason, o.id, auth.uid());
  end loop;
end; $$;
create or replace function public.swap_order(
  p_order_id uuid,
  p_customer_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_wilaya_code smallint,
  p_commune text,
  p_address text
)
returns uuid
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  a public.orders%rowtype;
  v_b uuid;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into a from public.orders
    where id = p_order_id and workspace_id = public.current_workspace_id() for update;
  if not found then raise exception 'order not found'; end if;
  if a.swapped_to_order_id is not null then return a.swapped_to_order_id; end if;  -- double submit
  if a.product_id is null then raise exception 'order has no product'; end if;
  if a.delivery_status not in ('returning', 'returned') then
    raise exception 'swap not allowed from status %', a.delivery_status;
  end if;
  if p_customer_id is not null
     and not exists (select 1 from public.customers where id = p_customer_id and workspace_id = a.workspace_id) then
    raise exception 'customer must belong to the order''s workspace';
  end if;

  -- P1-7: refuse a delivery type the destination wilaya cannot ship (no fee row = no rule)
  if exists (
    select 1 from public.wilaya_fees wf
    where wf.workspace_id = a.workspace_id and wf.wilaya_code = p_wilaya_code
      and (wf.stop_shipping or public.delivery_fee_for(wf.workspace_id, wf.wilaya_code, a.delivery_type::text) is null)
  ) then
    raise exception 'delivery type % is not available in this wilaya', a.delivery_type;
  end if;

  perform set_config('mnw.swap_variant', '1', true);
  insert into public.orders(workspace_id, source, store_id, exact_merchandise, offer_snapshot, product_id, variant_id, variant, quantity, sale_price, delivery_fee,
      delivery_type, customer_id, customer_name, customer_phone, wilaya_code, commune, address,
      confirmation_status, delivery_status, placed_at)
  values (a.workspace_id, case when a.exact_merchandise is null then 'manual'::public.order_source else 'store'::public.order_source end,
      a.store_id, a.exact_merchandise, a.offer_snapshot, a.product_id, a.variant_id, a.variant, a.quantity, a.sale_price,
      public.delivery_fee_for(a.workspace_id, p_wilaya_code, a.delivery_type::text),
      a.delivery_type, p_customer_id, p_customer_name, p_customer_phone, p_wilaya_code, nullif(p_commune, ''), nullif(p_address, ''),
      'confirmed', 'wait_for_deposit', now())
  returning id into v_b;
  perform set_config('mnw.swap_variant', '', true);

  -- link first (reconciles A -> 0 and B as a replacement on road), then A goes to 'swap' (D42)
  perform set_config('mnw.swap_link', '1', true);
  update public.orders set swapped_to_order_id = v_b where id = p_order_id;
  perform set_config('mnw.swap_link', '', true);
  perform set_config('mnw.swap_status', '1', true);
  perform public.transition_order_status(p_order_id, null, 'swap');
  perform set_config('mnw.swap_status', '', true);
  return v_b;
end; $$;
revoke all on function public.swap_order(uuid, uuid, text, text, smallint, text, text) from public, anon;
grant execute on function public.swap_order(uuid, uuid, text, text, smallint, text, text) to authenticated;

-- The existing admin-only swap service inserts the replacement through session RLS.
-- Clone immutable lines at the guarded link transition, before stock reconciliation.
create function private.copy_store_swap_lines() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare target public.orders;
begin
  if old.swapped_to_order_id is not null or new.swapped_to_order_id is null or old.exact_merchandise is null then return new; end if;
  if not public.is_admin() or old.workspace_id<>public.current_workspace_id()
     or current_setting('mnw.swap_link',true) is distinct from '1' then raise exception 'Use the authorized swap workflow'; end if;
  select * into strict target from public.orders where id=new.swapped_to_order_id for update;
  if target.workspace_id<>old.workspace_id or target.store_id is distinct from old.store_id
    or target.product_id is distinct from old.product_id or target.exact_merchandise is distinct from old.exact_merchandise
    or target.quantity<>old.quantity or exists(select from public.order_lines where order_id=target.id)
    then raise exception 'Invalid store replacement'; end if;
  insert into public.order_lines(workspace_id,order_id,product_id,position,variant_id,selection_label,quantity,unit_price)
    select workspace_id,target.id,product_id,position,variant_id,selection_label,quantity,unit_price
    from public.order_lines where order_id=old.id order by position;
  return new;
end $$;
revoke all on function private.copy_store_swap_lines() from public,anon,authenticated,service_role;
create trigger copy_store_swap_lines before update of swapped_to_order_id on public.orders
  for each row execute function private.copy_store_swap_lines();

-- Optional buyer-entered answers stay server-private and separate from the PII-free receipt.
create table private.store_checkout_answers (
  order_id uuid primary key references public.orders(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store_id uuid not null,
  answers jsonb not null check(jsonb_typeof(answers)='object' and octet_length(answers::text)<=12000),
  created_at timestamptz not null default now(),
  foreign key(order_id,store_id,workspace_id) references public.orders(id,store_id,workspace_id) on delete cascade
);
alter table private.store_checkout_answers enable row level security;
revoke all on private.store_checkout_answers from public,anon,authenticated;
grant insert on private.store_checkout_answers to service_role;

-- D99. Legacy orders stay untouched. Checkout writes parent and lines in one transaction.
alter table public.orders
  add column exact_merchandise numeric(12,2) check (exact_merchandise > 0),
  add column offer_snapshot jsonb,
  add constraint orders_lines_scope_key unique(id, workspace_id, product_id),
  add constraint orders_store_basket_check check (
    (exact_merchandise is null and offer_snapshot is null)
    or (exact_merchandise is not null and source = 'store' and store_id is not null
        and product_id is not null and variant_id is null and sale_price is null)
  );

create table public.order_lines (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  order_id uuid not null,
  product_id uuid not null,
  position integer not null check (position >= 0),
  variant_id uuid,
  selection_label text not null check (length(selection_label) > 0),
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(order_id,position),
  foreign key(order_id,workspace_id,product_id)
    references public.orders(id,workspace_id,product_id) on delete cascade,
  foreign key(product_id,workspace_id) references public.products(id,workspace_id),
  foreign key(variant_id,product_id) references public.product_variants(id,product_id)
);
create index order_lines_ws_product on public.order_lines(workspace_id,product_id);
create index order_lines_variant on public.order_lines(variant_id) where variant_id is not null;
create trigger set_updated_at before update on public.order_lines
  for each row execute function public.set_updated_at();
alter table public.order_lines enable row level security;
revoke all on public.order_lines from public, authenticated, anon;
grant select on public.order_lines to authenticated;
grant select, insert, update, delete on public.order_lines to service_role;
create policy readable_parent on public.order_lines for select to authenticated
using (workspace_id = (select public.current_workspace_id())
  and (select public.current_app_role()) in ('admin','confirmation_agent')
  and exists (select 1 from public.orders o where o.id = order_id));

create function private.assert_order_line_quantity() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  parent_id uuid;
  expected integer;
  exact numeric;
  pieces bigint;
begin
  if tg_table_name = 'orders' then
    parent_id := new.id;
  elsif tg_op = 'DELETE' then
    parent_id := old.order_id;
  else
    parent_id := new.order_id;
    if tg_op = 'UPDATE' and new.order_id <> old.order_id then
      raise exception 'Cannot reassign an order line';
    end if;
  end if;
  select quantity,exact_merchandise into expected,exact from public.orders
    where id = parent_id for update;
  if not found then return null; end if;
  select sum(quantity) into pieces from public.order_lines where order_id = parent_id;
  if (exact is null and pieces is not null)
     or (exact is not null and expected is distinct from pieces) then
    raise exception 'Order quantity and merchandise must match its lines';
  end if;
  return null;
end $$;
revoke all on function private.assert_order_line_quantity() from public, anon, authenticated;
create constraint trigger verify_store_parent after insert or update of exact_merchandise, quantity on public.orders
  deferrable initially deferred for each row when (new.exact_merchandise is not null)
  execute function private.assert_order_line_quantity();
create constraint trigger verify_removed_store_amount after update of exact_merchandise on public.orders
  deferrable initially deferred for each row when (old.exact_merchandise is not null and new.exact_merchandise is null)
  execute function private.assert_order_line_quantity();
create constraint trigger verify_order_line after insert or update or delete on public.order_lines
  deferrable initially deferred for each row execute function private.assert_order_line_quantity();

-- Financial fields introduced here can only be changed by the trusted checkout or basket workflow.
create function private.guard_store_basket_edit() returns trigger
language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  if current_user in ('authenticated','anon') and
     (new.exact_merchandise is distinct from old.exact_merchandise or
      new.offer_snapshot is distinct from old.offer_snapshot or
      (old.exact_merchandise is not null and new.store_id is distinct from old.store_id)) then
    raise exception 'Use the authorized store basket workflow';
  end if;
  return new;
end $$;
create trigger guard_store_basket_edit before update of exact_merchandise,offer_snapshot,store_id on public.orders
  for each row execute function private.guard_store_basket_edit();

-- CONF-4: callbacks are separate from dials and status transitions.
alter table public.orders add column callback_at timestamptz;
alter table public.orders add constraint orders_callback_eligible check (
  callback_at is null or (
    confirmation_status in ('wait_for_confirmation','no_answer','closed_phone')
    and delivery_status = 'wait_for_deposit'
  )
);
create index orders_callback_due_idx on public.orders (workspace_id, callback_at, id)
  where callback_at is not null;

-- Preserve D10's default-deny column guard; only the validated RPC adds this field.
create or replace function public.guard_order_fields()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r text := public.current_app_role();
  allowed text[] := array['updated_at','confirmation_status','confirmation_comment',
                          'confirmation_attempts','cancellation_reason_option_id'];
begin
  if auth.uid() is null then return new; end if;
  if r is null then raise exception 'no active role for current user'; end if;
  if r = 'admin' then return new; end if;
  if r <> 'confirmation_agent' then raise exception 'role % cannot modify orders', r; end if;
  if old.delivery_status <> 'wait_for_deposit'
     or exists (select 1 from public.zr_shipments z where z.order_id = old.id) then
    raise exception 'order already handed to delivery';
  end if;
  if coalesce(current_setting('mnw.assign_self', true), '') = '1' then
    allowed := allowed || array['assigned_confirmation_agent'];
  end if;
  if coalesce(current_setting('mnw.callback_write', true), '') = '1' then
    allowed := allowed || array['callback_at'];
  end if;
  if (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then
    raise exception 'confirmation agents may only change confirmation fields';
  end if;
  return new;
end; $$;

-- Sorts after orders_guard_fields: automatic clearing must not break agent transitions.
create function public.validate_order_callback()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if new.callback_at is not null then
      raise exception 'callbacks must be scheduled through set_order_callback';
    end if;
  elsif new.callback_at is distinct from old.callback_at
    and coalesce(current_setting('mnw.callback_write', true), '') <> '1' then
    raise exception 'callbacks must be scheduled through set_order_callback';
  end if;
  if new.confirmation_status not in ('wait_for_confirmation','no_answer','closed_phone')
     or new.delivery_status <> 'wait_for_deposit' then
    new.callback_at := null;
  end if;
  return new;
end; $$;
revoke execute on function public.validate_order_callback() from public, anon, authenticated;
create trigger orders_validate_callback before insert or update on public.orders
  for each row execute function public.validate_order_callback();

-- Required timestamp argument: explicit NULL clears; omission is never interpreted as clear.
create function public.set_order_callback(p_order_id uuid, p_callback_at timestamptz)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.orders%rowtype;
  r text := public.current_app_role();
  previous_flag text := current_setting('mnw.callback_write', true);
begin
  if auth.uid() is null or r is null or r not in ('admin','confirmation_agent') then
    raise exception 'not authorized to schedule callbacks' using errcode = 'insufficient_privilege';
  end if;
  select * into o from public.orders
    where id = p_order_id and workspace_id = public.current_workspace_id() for update;
  if not found then raise exception 'order not found'; end if;
  -- All eligible rows are already in D10's shared actionable queue, even if assigned to another agent.
  if o.confirmation_status not in ('wait_for_confirmation','no_answer','closed_phone')
     or o.delivery_status <> 'wait_for_deposit'
     or exists (select 1 from public.zr_shipments z
                where z.order_id = o.id and z.workspace_id = o.workspace_id) then
    raise exception 'order is not eligible for callbacks';
  end if;
  if p_callback_at is not null and (not isfinite(p_callback_at) or p_callback_at <= clock_timestamp()) then
    raise exception 'callback must be a finite future time';
  end if;
  perform set_config('mnw.callback_write', '1', true);
  update public.orders set callback_at = p_callback_at where id = o.id;
  perform set_config('mnw.callback_write', coalesce(previous_flag, ''), true);
exception when others then
  perform set_config('mnw.callback_write', coalesce(previous_flag, ''), true);
  raise;
end; $$;
revoke execute on function public.set_order_callback(uuid,timestamptz) from public, anon, service_role;
grant execute on function public.set_order_callback(uuid,timestamptz) to authenticated;

create function public.seed_confirmation_callbacks(ws uuid)
returns void language plpgsql set search_path = public, pg_temp as $$
declare seed record;
begin
  perform pg_advisory_xact_lock(hashtextextended(ws::text || 'confirmationshared', 0));
  for seed in select * from (values
    ('callbacks_due','Callbacks due'), ('confirmed_today','Today confirmed')
  ) as s(key,name) loop
    if exists (select 1 from public.order_views where workspace_id = ws and
      (seed_key = seed.key or (scope = 'confirmation' and owner_id is null and lower(name) = lower(seed.name)))) then
      continue;
    end if;
    insert into public.order_views(workspace_id,seed_key,name,scope,config,position)
      select ws,seed.key,seed.name,'confirmation',jsonb_build_object('queue_slice',seed.key),
        least(coalesce(max(position)::bigint + 1,0),2147483647)::int
      from public.order_views
      where workspace_id = ws and scope = 'confirmation' and owner_id is null
      having count(*) < 20
      on conflict do nothing;
  end loop;
end; $$;
revoke execute on function public.seed_confirmation_callbacks(uuid) from public, anon, authenticated;
grant execute on function public.seed_confirmation_callbacks(uuid) to service_role;

create or replace function public.seed_order_views(ws uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.order_views(workspace_id,owner_id,seed_key,name,scope,config,position) values
    (ws,null,'new','New','confirmation','{"confirmation_status":["wait_for_confirmation"]}',0),
    (ws,null,'no_answer','No answer','confirmation','{"confirmation_status":["no_answer","closed_phone"]}',1),
    (ws,null,'duplicates','Duplicates','all','{"duplicates":"1"}',0)
  on conflict (workspace_id,seed_key) where seed_key is not null do nothing;
  perform public.seed_confirmation_kanban(ws);
  perform public.seed_confirmation_callbacks(ws);
end; $$;
revoke execute on function public.seed_order_views(uuid) from public, anon, authenticated;
-- Backfill only new keys. Do not restore a previously deleted legacy seed.
select public.seed_confirmation_callbacks(id) from public.workspaces;

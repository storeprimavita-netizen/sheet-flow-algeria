-- Admin summaries reuse kpi_metric and the D46 eligibility/replacement cohort.
-- The helper is backend-only, with an explicit workspace instead of session impersonation.
create function private.notification_daily_summary(p_workspace uuid,p_day date) returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 with cohort as (
   select o.*,exists(select from public.orders replacement where replacement.workspace_id=o.workspace_id and replacement.swapped_to_order_id=o.id) as replacement
   from public.orders o where o.workspace_id=p_workspace and o.excluded_reason is null
     and not(o.is_duplicate_suspect and o.confirmation_status<>'confirmed')
     and (coalesce(o.placed_at,o.created_at) at time zone 'Africa/Algiers')::date=p_day
 ), counts as (
   select count(*) filter(where not replacement)::int received,
     count(*) filter(where not replacement and confirmation_status='confirmed')::int confirmed,
     count(*) filter(where not replacement and confirmation_status in ('confirmed','cancelled','no_answer','closed_phone'))::int decided,
     count(*) filter(where not replacement and confirmation_status='wait_for_confirmation')::int unresolved,
     count(*) filter(where delivery_status='delivered' and swapped_to_order_id is null)::int delivered
   from cohort
 )
 select jsonb_build_object('kind','dailySummary','day',p_day,'orders',received,'delivered',delivered,
   'confirmationPercent',round(100*(public.kpi_metric(confirmed,decided,unresolved)->>'value')::numeric,1)) from counts;
$$;
revoke all on function private.notification_daily_summary(uuid,date) from public,anon,authenticated;

create or replace function public.refresh_team_notifications(p_workspace uuid default null) returns void
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare ws uuid; yesterday date:=(now() at time zone 'Africa/Algiers')::date-1;
begin
 for ws in select id from public.workspaces where p_workspace is null or id=p_workspace loop
   perform private.refresh_notification_reminders(ws,null);
   perform private.notify_workspace(ws,'daily-summary:'||yesterday::text,private.notification_daily_summary(ws,yesterday));
 end loop;
end $$;
grant execute on function private.notify_workspace(uuid,text,jsonb),private.notification_daily_summary(uuid,date) to service_role;

create or replace function public.refresh_my_notifications() returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ws uuid:=public.current_workspace_id(); yesterday date:=(now() at time zone 'Africa/Algiers')::date-1;
begin
 if ws is null or auth.uid() is null then raise exception 'Inactive membership'; end if;
 perform private.refresh_notification_reminders(ws,auth.uid());
 if public.is_admin() then
   perform private.notify_recipient(ws,auth.uid(),'daily-summary:'||yesterday::text,private.notification_daily_summary(ws,yesterday),true);
 end if;
end $$;

create function private.notification_admin_changes() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if tg_table_name='account_entries' then
   if new.direction='in' and new.transfer_id is not null
      and exists(select from public.accounts where id=new.account_id and workspace_id=new.workspace_id and kind='dzd')
      and exists(select from public.account_entries e join public.accounts a on a.id=e.account_id and a.workspace_id=e.workspace_id
        where e.workspace_id=new.workspace_id and e.transfer_id=new.transfer_id and e.direction='out' and a.kind='zr') then
     perform private.notify_workspace(new.workspace_id,'payout:'||new.transfer_id::text,jsonb_build_object('kind','payout','count',1));
   end if;
 elsif tg_table_name='products' then
   if new.is_active and new.stock<=new.low_stock_threshold
      and (old.stock>old.low_stock_threshold or not old.is_active) then
     perform private.notify_workspace(new.workspace_id,'stock-change:'||new.id::text||':'||new.updated_at::text,jsonb_build_object('kind','lowStock','count',1));
   end if;
 elsif tg_table_name='wilaya_fees' then
   if new.stop_shipping and not old.stop_shipping then
     perform private.notify_workspace(new.workspace_id,'shipping-change:'||new.wilaya_code::text||':'||new.updated_at::text,jsonb_build_object('kind','stopShipping','count',1));
   end if;
 end if;
 return new;
end $$;
revoke all on function private.notification_admin_changes() from public,anon,authenticated;
create trigger notify_courier_payout after insert on public.account_entries for each row execute function private.notification_admin_changes();
create trigger notify_low_stock after update of stock,is_active on public.products for each row execute function private.notification_admin_changes();
create trigger notify_shipping_pause after update of stop_shipping on public.wilaya_fees for each row execute function private.notification_admin_changes();

create function public.notify_carrier_sync_failure(p_workspace uuid,p_count integer) returns void
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
begin
 if p_count is null or p_count not between 1 and 1000 then raise exception 'Invalid failure count'; end if;
 perform private.notify_workspace(p_workspace,'sync-failure:'||to_char(now() at time zone 'UTC','YYYY-MM-DD-HH24'),
   jsonb_build_object('kind','syncFailed','count',p_count));
end $$;
revoke all on function public.notify_carrier_sync_failure(uuid,integer) from public,anon,authenticated;
grant execute on function public.notify_carrier_sync_failure(uuid,integer) to service_role;

create function public.stop_telegram_chat(p_workspace uuid,p_chat text) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare recipient uuid;
begin
 delete from public.notification_channels where workspace_id=p_workspace and chat_id=p_chat returning user_id into recipient;
 if recipient is not null then delete from private.telegram_link_codes where workspace_id=p_workspace and user_id=recipient; end if;
end $$;
revoke all on function public.stop_telegram_chat(uuid,text) from public,anon,authenticated;
grant execute on function public.stop_telegram_chat(uuid,text) to service_role;

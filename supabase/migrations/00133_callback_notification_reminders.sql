-- CONF-4 -> NOTIF-1: no invented recipient or historical callback times.
create function private.refresh_callback_notifications(p_workspace uuid, p_recipient uuid default null)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare r record;
begin
  for r in select o.id,o.callback_at,o.assigned_confirmation_agent
    from public.orders o join public.profiles p on p.user_id=o.assigned_confirmation_agent
      and p.workspace_id=o.workspace_id and p.is_active and p.role in ('admin','confirmation_agent')
    where o.workspace_id=p_workspace and o.callback_at<=statement_timestamp()
      and o.confirmation_status in ('wait_for_confirmation','no_answer','closed_phone')
      and o.delivery_status='wait_for_deposit'
      and (p_recipient is null or o.assigned_confirmation_agent=p_recipient)
      and not exists(select from public.zr_shipments z where z.workspace_id=o.workspace_id and z.order_id=o.id)
  loop
    perform private.notify_recipient(p_workspace,r.assigned_confirmation_agent,
      'callback-due:'||r.id::text||':'||extract(epoch from r.callback_at)::text,
      jsonb_build_object('kind','callbackDue','orderId',r.id));
  end loop;
end $$;
revoke all on function private.refresh_callback_notifications(uuid,uuid) from public,anon,authenticated;
grant execute on function private.refresh_callback_notifications(uuid,uuid) to service_role;

-- Keep the existing task/meeting/admin reminders and D46 daily summary unchanged.
create or replace function public.refresh_team_notifications(p_workspace uuid default null) returns void
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare ws uuid; yesterday date:=(now() at time zone 'Africa/Algiers')::date-1;
begin
 for ws in select id from public.workspaces where p_workspace is null or id=p_workspace loop
   perform private.refresh_notification_reminders(ws,null);
   perform private.refresh_callback_notifications(ws,null);
   perform private.notify_workspace(ws,'daily-summary:'||yesterday::text,private.notification_daily_summary(ws,yesterday));
 end loop;
end $$;

create or replace function public.refresh_my_notifications() returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ws uuid:=public.current_workspace_id(); yesterday date:=(now() at time zone 'Africa/Algiers')::date-1;
begin
 if ws is null or auth.uid() is null then raise exception 'Inactive membership'; end if;
 perform private.refresh_notification_reminders(ws,auth.uid());
 perform private.refresh_callback_notifications(ws,auth.uid());
 if public.is_admin() then
   perform private.notify_recipient(ws,auth.uid(),'daily-summary:'||yesterday::text,private.notification_daily_summary(ws,yesterday),true);
 end if;
end $$;

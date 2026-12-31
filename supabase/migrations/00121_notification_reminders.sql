-- NOTIF scheduled events reuse stored dates, existing thresholds and the KPI metric helper.
create function private.refresh_notification_reminders(p_workspace uuid, p_recipient uuid default null)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare r record; member uuid; today date := (now() at time zone 'Africa/Algiers')::date;
  bucket text := to_char(now() at time zone 'Africa/Algiers','YYYY-MM-DD'); n integer;
  rates jsonb; ids uuid[]; waiting_minutes integer := 30;
begin
  select case when value->>'waitingMinutes' ~ '^[0-9]{1,4}$' then greatest(1,least(1440,(value->>'waitingMinutes')::integer)) else 30 end
    into waiting_minutes from public.settings where workspace_id=p_workspace and key='notification_rules';
  waiting_minutes:=coalesce(waiting_minutes,30);
  for r in select id,owner,due_date from public.tasks where workspace_id=p_workspace and status<>'done'
    and owner is not null and due_date<=today and (p_recipient is null or owner=p_recipient) loop
    perform private.notify_recipient(p_workspace,r.owner,'task-due:'||r.id||':'||bucket,
      jsonb_build_object('kind',case when r.due_date=today then 'taskDue' else 'taskOverdue' end,'taskId',r.id));
  end loop;
  for r in select id,scheduled_at,attendees from public.meetings where workspace_id=p_workspace and status='planned'
    and scheduled_at>now() and scheduled_at<=now()+interval '1 day' loop
    foreach member in array coalesce(r.attendees,'{}'::uuid[]) loop
      if p_recipient is null or member=p_recipient then
        perform private.notify_recipient(p_workspace,member,'meeting-day:'||r.id||':'||r.scheduled_at::text,
          jsonb_build_object('kind','meetingDay','meetingId',r.id));
        if r.scheduled_at<=now()+interval '1 hour' then
          perform private.notify_recipient(p_workspace,member,'meeting-hour:'||r.id||':'||r.scheduled_at::text,
            jsonb_build_object('kind','meetingHour','meetingId',r.id));
          if not exists(select from public.meeting_objectives where meeting_id=r.id) then
            perform private.notify_recipient(p_workspace,member,'meeting-objectives:'||r.id||':'||r.scheduled_at::text,
              jsonb_build_object('kind','objectivesMissing','meetingId',r.id));
          end if;
        end if;
      end if;
    end loop;
  end loop;
  -- Recipient refreshes cannot fan out to other users or trigger workspace-wide notices.
  if p_recipient is not null then return; end if;
  select count(*) into n from public.orders where workspace_id=p_workspace and confirmation_status='wait_for_confirmation'
    and created_at<=now()-make_interval(mins=>waiting_minutes);
  if n>0 then perform private.notify_workspace(p_workspace,'waiting:'||bucket,jsonb_build_object('kind','ordersWaiting','count',n)); end if;
  select count(*) into n from public.orders where workspace_id=p_workspace
    and delivery_status in ('bureau_deposited','in_transit','out_for_delivery','stop_desk_waiting') and updated_at<now()-interval '5 days';
  if n>0 then perform private.notify_workspace(p_workspace,'stuck:'||bucket,jsonb_build_object('kind','stuckOrders','count',n)); end if;
  select count(*) into n from public.products where workspace_id=p_workspace and is_active and stock<=low_stock_threshold;
  if n>0 then perform private.notify_workspace(p_workspace,'stock:'||bucket,jsonb_build_object('kind','lowStock','count',n)); end if;
  select count(*) into n from public.wilaya_fees where workspace_id=p_workspace and stop_shipping;
  if n>0 then perform private.notify_workspace(p_workspace,'shipping:'||bucket,jsonb_build_object('kind','stopShipping','count',n)); end if;
  select count(*) into n from public.account_balances where workspace_id=p_workspace and is_active and balance<low_balance_threshold;
  if n>0 then perform private.notify_workspace(p_workspace,'balance:'||bucket,jsonb_build_object('kind','lowBalance','count',n)); end if;
end $$;
revoke all on function private.refresh_notification_reminders(uuid,uuid) from public,anon,authenticated;

create function public.refresh_my_notifications() returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ws uuid:=public.current_workspace_id();
begin
 if ws is null or auth.uid() is null then raise exception 'Inactive membership'; end if;
 perform private.refresh_notification_reminders(ws,auth.uid());
end $$;
revoke all on function public.refresh_my_notifications() from public,anon;
grant execute on function public.refresh_my_notifications() to authenticated;

create function public.refresh_team_notifications(p_workspace uuid default null) returns void
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare ws uuid;
begin
 for ws in select id from public.workspaces where p_workspace is null or id=p_workspace loop
   perform private.refresh_notification_reminders(ws,null);
 end loop;
end $$;
revoke all on function public.refresh_team_notifications(uuid) from public,anon,authenticated;
grant execute on function public.refresh_team_notifications(uuid) to service_role;
grant execute on function private.refresh_notification_reminders(uuid,uuid) to service_role;

-- Restrict topic/token configuration to backend code. Generic integration settings never edit these providers.
create function private.guard_notification_config() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
 if current_user in ('authenticated','anon') and ((tg_op <> 'DELETE' and new.provider::text in ('telegram','ntfy')) or (tg_op <> 'INSERT' and old.provider::text in ('telegram','ntfy')))
 then raise exception 'Use the notification configuration action'; end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
create trigger guard_notification_config before insert or update or delete on public.integration_configs
for each row execute function private.guard_notification_config();
revoke all on function private.guard_notification_config() from public,anon,authenticated;

-- Native storefront orders have order_seq; order_number belongs to external import platforms.
create or replace function private.notification_events() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare k text; member uuid; item text; total numeric;
begin
 if tg_table_name='tasks' then
   if tg_op='INSERT' or new.owner is distinct from old.owner then k:='taskAssigned';
   elsif new.status is distinct from old.status then k:='taskChanged'; else return new; end if;
   perform private.notify_recipient(new.workspace_id,new.owner,gen_random_uuid()::text,jsonb_build_object('kind',k,'taskId',new.id));
   if k='taskChanged' and new.created_by is distinct from new.owner then perform private.notify_recipient(new.workspace_id,new.created_by,gen_random_uuid()::text,jsonb_build_object('kind',k,'taskId',new.id)); end if;
 elsif tg_table_name='meetings' then
   if tg_op='INSERT' or new.scheduled_at is distinct from old.scheduled_at or new.attendees is distinct from old.attendees then
     foreach member in array coalesce(new.attendees,'{}'::uuid[]) loop
       perform private.notify_recipient(new.workspace_id,member,gen_random_uuid()::text,jsonb_build_object('kind','meetingScheduled','meetingId',new.id));
     end loop;
   end if;
 elsif tg_table_name='orders' then
   if tg_op='INSERT' and new.product_id is not null then
     select name into item from public.products where id=new.product_id and workspace_id=new.workspace_id;
     total:=public.order_merchandise(new.exact_merchandise,new.sale_price,new.quantity)+new.delivery_fee;
     if item is not null and total is not null and new.wilaya_code between 1 and 58 then
       perform private.notify_workspace(new.workspace_id,'order:'||new.id,jsonb_build_object('kind','newOrder','orderId',new.id,'number',new.order_seq::text,'product',left(item,200),'wilaya',new.wilaya_code,'totalDzd',total));
     end if;
   end if;
   if tg_op='INSERT' or new.assigned_confirmation_agent is distinct from old.assigned_confirmation_agent then
     perform private.notify_recipient(new.workspace_id,new.assigned_confirmation_agent,gen_random_uuid()::text,jsonb_build_object('kind','orderAssigned','orderId',new.id)); end if;
 end if;
 return new;
end $$;

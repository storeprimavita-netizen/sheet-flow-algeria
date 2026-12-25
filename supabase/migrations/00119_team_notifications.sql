-- D17/D100. Event payloads are derived from database rows, never accepted from an end user.
alter type public.integration_provider add value if not exists 'telegram';
alter type public.integration_provider add value if not exists 'ntfy';

create table public.notification_prefs (
 workspace_id uuid not null references public.workspaces on delete cascade,
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 kind text not null check(length(kind) between 1 and 40),
 in_app boolean not null default true, telegram boolean not null default false,
 locale text not null default 'ar' check(locale in ('ar','en')),
 updated_at timestamptz not null default now(), primary key(workspace_id,user_id,kind)
);
create table public.notifications (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade,
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 event_key text not null, data jsonb not null, admin_only boolean not null default false,
 in_app boolean not null, locale text not null check(locale in ('ar','en')),
 read_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(workspace_id,user_id,event_key),unique(workspace_id,id)
);
create index notification_inbox on public.notifications(workspace_id,user_id,read_at,created_at desc) where in_app;
create table public.notification_channels (
 workspace_id uuid not null references public.workspaces on delete cascade,
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 chat_id text not null check(chat_id ~ '^[0-9]{1,16}$'), verified_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), primary key(workspace_id,user_id),unique(workspace_id,chat_id)
);
create table private.telegram_link_codes (
 workspace_id uuid not null references public.workspaces on delete cascade,
 user_id uuid not null references public.profiles(user_id) on delete cascade, digest text not null unique check(digest ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null, primary key(workspace_id,user_id)
);
create table public.notification_deliveries (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade,
 notification_id uuid, event_key text not null, channel text not null check(channel in ('telegram','ntfy')),
 data jsonb not null, locale text not null check(locale in ('ar','en')), status text not null default 'pending' check(status in ('pending','sending','sent','failed','cancelled')),
 attempts int not null default 0, next_attempt timestamptz not null default now(), lease uuid, lease_until timestamptz,
 last_error text check(last_error in ('config','provider','transport','lease_expired')), updated_at timestamptz not null default now(),
 foreign key(workspace_id,notification_id) references public.notifications(workspace_id,id) on delete cascade,
 check((channel='ntfy')=(notification_id is null))
);
create unique index notification_one_personal_delivery on public.notification_deliveries(notification_id,channel);
create unique index notification_one_shared_delivery on public.notification_deliveries(workspace_id,event_key) where channel='ntfy';
create index notification_delivery_due on public.notification_deliveries(next_attempt) where status in ('pending','sending');
alter table public.notifications enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.notification_channels enable row level security;
alter table public.notification_deliveries enable row level security;
alter table private.telegram_link_codes enable row level security;
revoke all on public.notifications,public.notification_prefs,public.notification_channels,public.notification_deliveries,private.telegram_link_codes from public,anon,authenticated;
grant select on public.notifications to authenticated;
grant select,insert,update,delete on public.notification_prefs to authenticated;
grant all on public.notifications,public.notification_prefs,public.notification_channels,public.notification_deliveries to service_role;
create policy notification_recipient on public.notifications for select to authenticated using (
 workspace_id=(select public.current_workspace_id()) and user_id=(select auth.uid()) and in_app
 and (not admin_only or (select public.is_admin())));
create policy notification_preferences on public.notification_prefs for all to authenticated
 using(workspace_id=(select public.current_workspace_id()) and user_id=(select auth.uid()))
 with check(workspace_id=(select public.current_workspace_id()) and user_id=(select auth.uid()));
create trigger notification_pref_updated before update on public.notification_prefs for each row execute function public.set_updated_at();
create trigger notification_updated before update on public.notifications for each row execute function public.set_updated_at();
create trigger notification_channel_updated before update on public.notification_channels for each row execute function public.set_updated_at();
create trigger notification_delivery_updated before update on public.notification_deliveries for each row execute function public.set_updated_at();
create function public.read_notifications(p_id uuid default null) returns void language sql security definer set search_path=pg_catalog,pg_temp as $$
 update public.notifications set read_at=now() where workspace_id=public.current_workspace_id() and user_id=auth.uid() and in_app and read_at is null
 and (not admin_only or public.is_admin()) and (p_id is null or id=p_id);
$$;
revoke all on function public.read_notifications(uuid) from public,anon;
grant execute on function public.read_notifications(uuid) to authenticated;

create function private.notify_recipient(ws uuid, recipient uuid, event_key text, payload jsonb, admin_only boolean default false)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare prefs public.notification_prefs; note uuid;
begin
 if not exists(select from public.profiles p where p.workspace_id=ws and p.user_id=recipient and p.is_active and (not admin_only or p.role='admin')) then return; end if;
 select * into prefs from public.notification_prefs p where p.workspace_id=ws and p.user_id=recipient and p.kind=payload->>'kind';
 if not coalesce(prefs.in_app,true) and not coalesce(prefs.telegram,false) then return; end if;
 insert into public.notifications(workspace_id,user_id,event_key,data,admin_only,in_app,locale)
 values(ws,recipient,event_key,payload,admin_only,coalesce(prefs.in_app,true),coalesce(prefs.locale,'ar'))
 on conflict do nothing returning id into note;
 if note is not null and prefs.telegram and exists(select from public.notification_channels c where c.workspace_id=ws and c.user_id=recipient) then
 insert into public.notification_deliveries(workspace_id,notification_id,event_key,channel,data,locale) values(ws,note,event_key,'telegram',payload,prefs.locale);
 end if;
end $$;
revoke all on function private.notify_recipient(uuid,uuid,text,jsonb,boolean) from public,anon,authenticated;
create function private.notify_workspace(ws uuid,k text,payload jsonb) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare member uuid;
begin
 for member in select user_id from public.profiles where workspace_id=ws and is_active and role='admin' loop
 perform private.notify_recipient(ws,member,k,payload,true); end loop;
 if exists(select from public.integration_configs where workspace_id=ws and provider::text='ntfy' and is_active) then
 insert into public.notification_deliveries(workspace_id,event_key,channel,data,locale) values(ws,k,'ntfy',payload,'ar') on conflict do nothing;
 end if;
end $$;
revoke all on function private.notify_workspace(uuid,text,jsonb) from public,anon,authenticated;

create function private.notification_events() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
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
       perform private.notify_recipient(new.workspace_id,member,gen_random_uuid()::text,jsonb_build_object('kind','meetingScheduled','meetingId',new.id)); end loop;
   end if;
 elsif tg_table_name='orders' then
   if tg_op='INSERT' and new.order_number is not null and new.product_id is not null then
     select name into item from public.products where id=new.product_id and workspace_id=new.workspace_id;
     total:=coalesce(new.exact_merchandise,new.sale_price*new.quantity)+new.delivery_fee;
     if item is not null and total is not null and new.wilaya_code between 1 and 58 then
       perform private.notify_workspace(new.workspace_id,'order:'||new.id,jsonb_build_object('kind','newOrder','orderId',new.id,'number',new.order_number,'product',left(item,200),'wilaya',new.wilaya_code,'totalDzd',total));
     end if;
   end if;
   if tg_op='INSERT' or new.assigned_confirmation_agent is distinct from old.assigned_confirmation_agent then
     perform private.notify_recipient(new.workspace_id,new.assigned_confirmation_agent,gen_random_uuid()::text,jsonb_build_object('kind','orderAssigned','orderId',new.id)); end if;
 end if;
 return new;
end $$;
revoke all on function private.notification_events() from public,anon,authenticated;
create trigger notify_task after insert or update of owner,status on public.tasks for each row execute function private.notification_events();
create trigger notify_meeting after insert or update of attendees,scheduled_at on public.meetings for each row execute function private.notification_events();
create trigger notify_order after insert or update of assigned_confirmation_agent on public.orders for each row execute function private.notification_events();

create function public.issue_telegram_link(p_digest text) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if public.current_workspace_id() is null then raise exception 'Inactive membership'; end if;
 insert into private.telegram_link_codes values(public.current_workspace_id(),auth.uid(),p_digest,now()+interval '10 minutes')
 on conflict(workspace_id,user_id) do update set digest=excluded.digest,expires_at=excluded.expires_at;
end $$;
create function public.consume_telegram_link(p_workspace uuid,p_digest text,p_chat text) returns boolean language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare member uuid;
begin
 delete from private.telegram_link_codes where workspace_id=p_workspace and digest=p_digest and expires_at>now() returning user_id into member;
 if member is null or not exists(select from public.profiles where user_id=member and workspace_id=p_workspace and is_active) then return false; end if;
 insert into public.notification_channels(workspace_id,user_id,chat_id) values(p_workspace,member,p_chat)
 on conflict(workspace_id,user_id) do update set chat_id=excluded.chat_id,verified_at=now();
 return true;
end $$;
create function public.unlink_telegram() returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 delete from private.telegram_link_codes where workspace_id=public.current_workspace_id() and user_id=auth.uid();
 delete from public.notification_channels where workspace_id=public.current_workspace_id() and user_id=auth.uid();
end $$;
revoke all on function public.issue_telegram_link(text),public.unlink_telegram() from public,anon;
grant execute on function public.issue_telegram_link(text),public.unlink_telegram() to authenticated;
revoke all on function public.consume_telegram_link(uuid,text,text) from public,anon,authenticated;
grant execute on function public.consume_telegram_link(uuid,text,text) to service_role;

create function public.claim_notification_deliveries(p_limit integer default 12,p_workspace uuid default null)
returns setof public.notification_deliveries language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare d public.notification_deliveries;
begin
 for d in select * from public.notification_deliveries
 where (p_workspace is null or workspace_id=p_workspace) and ((status='pending' and next_attempt<=now()) or (status='sending' and lease_until<=now()))
 order by next_attempt,id limit greatest(0,least(p_limit,40)) for update skip locked loop
   if d.attempts>=5 then update public.notification_deliveries set status='failed',last_error='lease_expired',lease=null,lease_until=null where id=d.id;
   elsif d.channel='telegram' and not exists(
     select from public.notifications n join public.profiles p on p.user_id=n.user_id and p.workspace_id=n.workspace_id and p.is_active
     join public.notification_channels c on c.workspace_id=n.workspace_id and c.user_id=n.user_id
     join public.notification_prefs pref on pref.workspace_id=n.workspace_id and pref.user_id=n.user_id and pref.kind=n.data->>'kind' and pref.telegram
     where n.id=d.notification_id and n.workspace_id=d.workspace_id and (not n.admin_only or p.role='admin')
   ) then update public.notification_deliveries set status='cancelled',lease=null,lease_until=null where id=d.id;
   else
    update public.notification_deliveries set status='sending',attempts=attempts+1,lease=gen_random_uuid(),lease_until=now()+interval '45 seconds'
    where id=d.id returning * into d;return next d;
   end if;
 end loop;
end $$;
create function public.finish_notification_delivery(p_id uuid,p_lease uuid,p_outcome text,p_error text default null,p_delay int default 0)
returns boolean language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
begin
 if p_outcome not in ('sent','retry','failed','cancelled') then raise exception 'Invalid outcome'; end if;
 update public.notification_deliveries set status=case when p_outcome='retry' and attempts<5 then 'pending' when p_outcome='retry' then 'failed' else p_outcome end,
 next_attempt=now()+make_interval(secs=>greatest(30*(2^(attempts-1))::integer,greatest(0,p_delay))),last_error=p_error,lease=null,lease_until=null
 where id=p_id and lease=p_lease and status='sending';
 return found;
end $$;
revoke all on function public.claim_notification_deliveries(int,uuid),public.finish_notification_delivery(uuid,uuid,text,text,int) from public,anon,authenticated;
grant execute on function public.claim_notification_deliveries(int,uuid),public.finish_notification_delivery(uuid,uuid,text,text,int) to service_role;

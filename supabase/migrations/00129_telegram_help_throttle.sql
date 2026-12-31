alter table public.notification_channels add column last_help_at timestamptz;
create function public.claim_telegram_help(p_workspace uuid,p_chat text) returns boolean
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
begin
 update public.notification_channels set last_help_at=statement_timestamp()
 where workspace_id=p_workspace and chat_id=p_chat
 and (last_help_at is null or last_help_at<=statement_timestamp()-interval '1 minute')
 and exists(select from public.profiles p where p.workspace_id=p_workspace
 and p.user_id=notification_channels.user_id and p.is_active);
 return found;
end;
$$;
revoke all on function public.claim_telegram_help(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_telegram_help(uuid,text) to service_role;

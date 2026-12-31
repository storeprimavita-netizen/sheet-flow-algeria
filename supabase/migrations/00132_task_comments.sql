-- NOTIF-1's task-comment source. Task management remains workspace-admin only.
create unique index tasks_workspace_identity on public.tasks(workspace_id,id);
create table public.task_comments (
  id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid not null,
  author_id uuid references public.profiles(user_id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 4000
    and body !~ E'[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]'
    and body !~ E'[\u200B-\u200F\u202A-\u202E\u2066-\u2069]'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(workspace_id,task_id) references public.tasks(workspace_id,id) on delete cascade
);
create index task_comments_timeline on public.task_comments(workspace_id,task_id,created_at,id);
create trigger set_updated_at before update on public.task_comments
  for each row execute function public.set_updated_at();
alter table public.task_comments enable row level security;
revoke all on public.task_comments from public,anon,authenticated,service_role;
grant select on public.task_comments to authenticated;
grant select,insert,update,delete on public.task_comments to service_role;
create policy task_comments_admin_read on public.task_comments for select to authenticated
  using(workspace_id=(select public.current_workspace_id()) and (select public.is_admin()));

create function private.notify_task_comment() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare recipient uuid;
begin
  for recipient in select distinct member from public.tasks t,
    lateral unnest(array[t.owner,t.created_by]) as recipients(member)
    where t.id=new.task_id and t.workspace_id=new.workspace_id and member is not null loop
    perform private.notify_recipient(new.workspace_id,recipient,'task-comment:'||new.id,
      jsonb_build_object('kind','taskComment','taskId',new.task_id));
  end loop;
  return null;
end; $$;
revoke all on function private.notify_task_comment() from public,anon,authenticated,service_role;
create trigger notify_comment after insert on public.task_comments
  for each row execute function private.notify_task_comment();

-- The caller supplies a stable UUID so a response-loss retry cannot add a second comment.
-- Author, workspace and time come from the authenticated transaction, never from form fields.
create function public.add_task_comment(p_id uuid,p_task uuid,p_body text) returns uuid
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ws uuid := public.current_workspace_id(); saved public.task_comments;
begin
  if ws is null or auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  if p_id is null or p_task is null or p_body is null or char_length(btrim(p_body)) not between 1 and 4000 then
    raise exception 'Invalid comment' using errcode='22023';
  end if;
  perform 1 from public.tasks where id=p_task and workspace_id=ws for key share;
  if not found then raise exception 'Task unavailable' using errcode='42501'; end if;
  insert into public.task_comments(id,workspace_id,task_id,author_id,body)
    values(p_id,ws,p_task,auth.uid(),btrim(p_body)) on conflict(id) do nothing returning * into saved;
  if saved.id is null then
    select * into saved from public.task_comments where id=p_id;
    if saved.id is null or saved.workspace_id<>ws or saved.task_id<>p_task
       or saved.author_id is distinct from auth.uid() or saved.body<>btrim(p_body) then
      raise exception 'Comment request conflict' using errcode='23505';
    end if;
  end if;
  return saved.id;
end; $$;
revoke all on function public.add_task_comment(uuid,uuid,text) from public,anon,service_role;
grant execute on function public.add_task_comment(uuid,uuid,text) to authenticated;

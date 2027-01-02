-- For the admin's backup and reset. Only the server may call these, after it has
-- checked the admin's own code.

create function public.data_counts() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'members', (select count(*) from public.profiles),
    'chats', (select count(*) from public.chats),
    'messages', (select count(*) from public.messages),
    'files', (select count(*) from public.messages where file_path is not null)
  );
$$;

-- Deletes every chat and every member but p_keep. With p_backup (the counts in the
-- backup just made) it refuses if anything has come in since.
create function public.reset_all(p_keep uuid, p_backup jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  lock table public.profiles, public.chats, public.messages in share row exclusive mode;
  if not exists (
    select 1 from public.profiles where id = p_keep and role = 'admin' and active
  ) then
    raise exception 'Not an admin';
  end if;
  if p_backup is not null and p_backup <> public.data_counts() then
    raise exception 'Backup is out of date' using errcode = 'PT409';
  end if;
  delete from public.chats where true; -- with their members and messages
  delete from public.profiles where id <> p_keep; -- with their codes and sessions
end;
$$;

-- Files no message points at: after a reset, all of them.
create function public.unused_files() returns setof text
language sql stable security invoker set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'chat-files'
    and not exists (select 1 from public.messages m where m.file_path = o.name)
  limit 1000;
$$;

revoke execute on function
  public.data_counts(), public.reset_all(uuid, jsonb), public.unused_files()
  from public, anon, authenticated;
grant execute on function
  public.data_counts(), public.reset_all(uuid, jsonb), public.unused_files()
  to service_role;

-- Everything the chat needs in one request, under the caller's own RLS:
-- the newest 200 messages of each chat. Older ones are read page by page.
create function public.chat_sync() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'users', (select coalesce(jsonb_agg(p order by p.name), '[]') from public.profiles p),
    'chats', (select coalesce(jsonb_agg(c), '[]') from public.chats c),
    'members', (select coalesce(jsonb_agg(m), '[]') from public.chat_members m),
    'messages', (select coalesce(jsonb_agg(x order by x.created_at), '[]')
      from public.chats c cross join lateral (
        select * from public.messages where chat_id = c.id
        order by created_at desc limit 200) x)
  );
$$;
revoke execute on function public.chat_sync() from public, anon;
grant execute on function public.chat_sync() to authenticated;

-- foreign keys without an index
create index messages_sender_idx on public.messages (sender_id);
create index messages_reply_idx on public.messages (reply_to, chat_id) where reply_to is not null;

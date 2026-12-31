-- Private team chat. Writes go through RLS or the functions below;
-- accounts are managed only by server actions using the secret key.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  uname text not null unique check (uname ~ '^[a-z0-9._-]{3,24}$'),
  name text not null check (char_length(trim(name)) between 1 and 40),
  role text not null default 'member' check (role in ('admin', 'member')),
  active boolean not null default true,
  must_change boolean not null default true,
  code_reset_at timestamptz, -- tokens issued before this are refused
  created_at timestamptz not null default now()
);

create table public.chats (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('dm', 'group')),
  name text check (type = 'dm' or char_length(trim(name)) between 1 and 40),
  dm_key text unique,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.chat_members (
  chat_id uuid not null references public.chats (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default 'epoch',
  primary key (chat_id, user_id)
);
create index chat_members_user_idx on public.chat_members (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats (id) on delete cascade,
  sender_id uuid references public.profiles (id), -- null: system message
  text text not null check (char_length(trim(text)) between 1 and 4000),
  reply_to uuid,
  created_at timestamptz not null default clock_timestamp(),
  unique (id, chat_id),
  -- a reply can only quote a message of the same chat
  foreign key (reply_to, chat_id) references public.messages (id, chat_id)
);
create index messages_chat_idx on public.messages (chat_id, created_at desc);

-- Helpers (security definer so policies do not recurse).
create function public.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active and (
      code_reset_at is null
      or to_timestamp((auth.jwt() ->> 'iat')::bigint) >= date_trunc('second', code_reset_at)
    )
  );
$$;

-- Active and past the forced first-login code change: required for anything chat related.
create function public.is_ready() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_active()
    and exists (select 1 from public.profiles where id = auth.uid() and not must_change);
$$;

create function public.is_member(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chat_members where chat_id = target and user_id = auth.uid()
  ) and public.is_ready();
$$;

alter table public.profiles enable row level security;
alter table public.chats enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;

revoke all on public.profiles, public.chats, public.chat_members, public.messages
  from anon, authenticated;
grant select on public.profiles, public.chats, public.chat_members, public.messages
  to authenticated;
grant insert (chat_id, sender_id, text, reply_to) on public.messages to authenticated;
grant all on public.profiles, public.chats, public.chat_members, public.messages
  to service_role;

-- A disabled user can still read their own row, so the app learns it was disabled.
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_active());
create policy chats_read on public.chats for select to authenticated
  using (public.is_member(id));
create policy chat_members_read on public.chat_members for select to authenticated
  using (public.is_member(chat_id));
create policy messages_read on public.messages for select to authenticated
  using (public.is_member(chat_id));
create policy messages_send on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and public.is_member(chat_id));

create function public.open_dm(other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  key text;
  result uuid;
begin
  if not public.is_ready() or other = me
     or not exists (select 1 from public.profiles where id = other and active) then
    raise exception 'Not allowed';
  end if;
  key := least(me, other)::text || ':' || greatest(me, other)::text;
  insert into public.chats (type, dm_key, created_by) values ('dm', key, me)
    on conflict (dm_key) do nothing returning id into result;
  if result is null then
    select id into result from public.chats where dm_key = key;
  else
    insert into public.chat_members (chat_id, user_id) values (result, me), (result, other);
  end if;
  return result;
end;
$$;

create function public.create_group(group_name text, member_ids uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result uuid;
  others uuid[];
begin
  if not public.is_ready() then raise exception 'Not allowed'; end if;
  select array_agg(id) into others from public.profiles
    where id = any (member_ids) and active and id <> me;
  if others is null then raise exception 'Pick at least one member'; end if;
  insert into public.chats (type, name, created_by) values ('group', trim(group_name), me)
    returning id into result;
  insert into public.chat_members (chat_id, user_id)
    select result, unnest(array_append(others, me));
  insert into public.messages (chat_id, text)
    select result, name || ' ne group "' || trim(group_name) || '" banaya'
    from public.profiles where id = me;
  return result;
end;
$$;

create function public.add_members(target uuid, member_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  added text;
begin
  if not public.is_member(target)
     or not exists (select 1 from public.chats where id = target and type = 'group') then
    raise exception 'Not allowed';
  end if;
  with inserted as (
    insert into public.chat_members (chat_id, user_id)
      select target, id from public.profiles where id = any (member_ids) and active
      on conflict do nothing
      returning user_id
  )
  select string_agg(p.name, ', ') into added
  from inserted i join public.profiles p on p.id = i.user_id;
  if added is not null then
    insert into public.messages (chat_id, text)
      select target, name || ' ne ' || added || ' ko joda'
      from public.profiles where id = auth.uid();
  end if;
end;
$$;

create function public.mark_read(target uuid) returns void
language sql security definer set search_path = '' as $$
  update public.chat_members set last_read_at = clock_timestamp()
  where chat_id = target and user_id = auth.uid() and public.is_ready();
$$;

revoke execute on function
  public.is_active(), public.is_ready(), public.is_member(uuid), public.open_dm(uuid),
  public.create_group(text, uuid[]), public.add_members(uuid, uuid[]), public.mark_read(uuid)
  from public, anon;
grant execute on function
  public.is_active(), public.is_ready(), public.is_member(uuid), public.open_dm(uuid),
  public.create_group(text, uuid[]), public.add_members(uuid, uuid[]), public.mark_read(uuid)
  to authenticated, service_role;

alter publication supabase_realtime
  add table public.profiles, public.chats, public.chat_members, public.messages;

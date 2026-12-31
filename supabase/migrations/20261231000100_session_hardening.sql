-- Fixes from the security review of sessions.

-- 1. A stranger must not be able to keep a member locked out: the address that
--    last signed in is exempt from the account-wide pause, and old tries expire.
alter table public.credentials add column last_ip text;

create or replace function public.check_code(p_uname text, p_code text, p_ip text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  entry record;
  blocked boolean;
  matches boolean;
begin
  -- the row lock makes parallel guesses take turns
  select c.user_id, c.password_hash, c.last_ip into entry
    from public.credentials c join public.profiles p on p.id = c.user_id
    where p.uname = p_uname and p.active
    for update of c;
  if not found then
    -- same work as a real check, so timing does not reveal which IDs exist
    perform extensions.crypt(p_code, extensions.gen_salt('bf', 10));
    return null;
  end if;
  select exists (
    select 1 from public.login_attempts
    where user_id = entry.user_id and ip = p_ip and locked_until > clock_timestamp()
  ) or (
    p_ip is distinct from entry.last_ip and (
      select coalesce(sum(failed), 0) >= 100 from public.login_attempts
      where user_id = entry.user_id and last_failed > clock_timestamp() - interval '1 hour'
    )
  ) into blocked;
  -- compared even when blocked, so a locked ID answers no faster
  matches := entry.password_hash = extensions.crypt(p_code, entry.password_hash);
  if blocked then return null; end if;
  if matches then
    delete from public.login_attempts where user_id = entry.user_id and ip = p_ip;
    update public.credentials set last_ip = p_ip where user_id = entry.user_id;
    return entry.user_id;
  end if;
  insert into public.login_attempts as a (user_id, ip) values (entry.user_id, p_ip)
    on conflict (user_id, ip) do update set
      failed = case when a.last_failed < clock_timestamp() - interval '1 hour'
        then 1 else a.failed + 1 end,
      last_failed = clock_timestamp(),
      locked_until = case
        when a.last_failed >= clock_timestamp() - interval '1 hour' and a.failed >= 4
        then clock_timestamp() + make_interval(secs => 30 * power(2, least(a.failed - 4, 7)))
      end;
  return null;
end;
$$;

-- 2. Code check and session start in one transaction, and a reset ends the
--    session in one too, so a sign-in cannot slip between the two.
create function public.start_session(
  p_uname text, p_code text, p_ip text,
  p_session uuid, p_secret_hash text, p_expires timestamptz
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  member uuid;
begin
  -- keeps the credentials row locked until the session is saved
  member := public.check_code(p_uname, p_code, p_ip);
  if member is null then return null; end if;
  insert into public.sessions (user_id, id, secret_hash, expires_at)
    values (member, p_session, p_secret_hash, p_expires)
    on conflict (user_id) do update set
      id = excluded.id, secret_hash = excluded.secret_hash,
      created_at = now(), last_seen = now(), expires_at = excluded.expires_at;
  return member;
end;
$$;

create function public.reset_code(p_user uuid, p_code text) returns void
language sql security definer set search_path = '' as $$
  select public.set_code(p_user, p_code);
  delete from public.sessions where user_id = p_user;
  update public.profiles set active = true, must_change = true where id = p_user;
$$;

revoke execute on function
  public.start_session(text, text, text, uuid, text, timestamptz),
  public.reset_code(uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.start_session(text, text, text, uuid, text, timestamptz),
  public.reset_code(uuid, text)
  to service_role;

-- 3. A temporary code shows only your own row, not the team.
drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_ready());

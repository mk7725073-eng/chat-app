-- Our own sign-in: codes are hashed in public.credentials and checked by the
-- functions below. The app signs its own tokens; auth.uid() reads their `sub`,
-- so the existing policies keep working.

create table public.credentials (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  password_hash text not null
);
-- wrong tries, counted per member and network address
create table public.login_attempts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  ip text not null,
  failed int not null default 1,
  locked_until timestamptz,
  last_failed timestamptz not null default clock_timestamp(),
  primary key (user_id, ip)
);
-- no policies and no grants: the browser can never read or write these
alter table public.credentials enable row level security;
alter table public.login_attempts enable row level security;
revoke all on public.credentials, public.login_attempts from anon, authenticated;
grant all on public.credentials, public.login_attempts to service_role;

-- carry over existing codes, so members keep signing in with the same one
insert into public.credentials (user_id, password_hash)
select p.id, u.encrypted_password
from public.profiles p join auth.users u on u.id = p.id
where u.encrypted_password <> '';

do $$
begin
  if exists (
    select 1 from public.profiles p
    where not exists (select 1 from public.credentials c where c.user_id = p.id)
  ) then
    raise exception 'A member has no code to carry over';
  end if;
end;
$$;

-- profiles no longer depend on Supabase Auth
alter table public.profiles drop constraint profiles_id_fkey;
alter table public.profiles alter column id set default gen_random_uuid();

-- Remove the old accounts, or their codes would still work through Supabase Auth.
-- Must stay after the constraint drop: before it, this would delete the profiles.
delete from auth.users u using public.profiles p where u.id = p.id;

create function public.set_code(p_user uuid, p_code text) returns void
language sql security definer set search_path = '' as $$
  insert into public.credentials (user_id, password_hash)
  values (p_user, extensions.crypt(p_code, extensions.gen_salt('bf', 10)))
  on conflict (user_id) do update set password_hash = excluded.password_hash;
  delete from public.login_attempts where user_id = p_user;
$$;

create function public.code_matches(p_user uuid, p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.credentials
    where user_id = p_user and password_hash = extensions.crypt(p_code, password_hash)
  );
$$;

-- The user id for a correct code, else null. After 5 wrong tries an address waits
-- 30s, then 60s, 2m ... up to about an hour, so a stranger cannot lock a member
-- out elsewhere. 100 wrong tries in an hour, from anywhere, pause the account.
create function public.check_code(p_uname text, p_code text, p_ip text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  entry record;
  blocked boolean;
  matches boolean;
begin
  -- the row lock makes parallel guesses take turns
  select c.user_id, c.password_hash into entry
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
    select coalesce(sum(failed), 0) >= 100 from public.login_attempts
    where user_id = entry.user_id and last_failed > clock_timestamp() - interval '1 hour'
  ) into blocked;
  -- compared even when blocked, so a locked ID answers no faster
  matches := entry.password_hash = extensions.crypt(p_code, entry.password_hash);
  if blocked then return null; end if;
  if matches then
    delete from public.login_attempts where user_id = entry.user_id and ip = p_ip;
    return entry.user_id;
  end if;
  insert into public.login_attempts as a (user_id, ip) values (entry.user_id, p_ip)
    on conflict (user_id, ip) do update set
      failed = a.failed + 1,
      last_failed = clock_timestamp(),
      locked_until = case when a.failed >= 4 then
        clock_timestamp() + make_interval(secs => 30 * power(2, least(a.failed - 4, 7)))
      end;
  return null;
end;
$$;

revoke execute on function
  public.set_code(uuid, text), public.code_matches(uuid, text),
  public.check_code(text, text, text)
  from public, anon, authenticated;
grant execute on function
  public.set_code(uuid, text), public.code_matches(uuid, text),
  public.check_code(text, text, text)
  to service_role;

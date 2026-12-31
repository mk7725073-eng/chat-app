-- Server-side sessions: one per member, so a new sign-in ends the old one.
-- A token works only while its session (the `sid` claim) is alive, so sign-out,
-- idle time-out, a second device and a code reset cut off data access at once.

create table public.sessions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  id uuid not null unique,
  secret_hash text not null, -- of the value in the browser's httpOnly cookie
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  expires_at timestamptz not null
);
-- no policies and no grants: the browser can never read or write sessions
alter table public.sessions enable row level security;
revoke all on public.sessions from anon, authenticated;
grant all on public.sessions to service_role;

-- the 6 minutes are SESSION_IDLE_MS in src/lib/supabase/admin.ts
create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    join public.sessions s on s.user_id = p.id
    where p.id = auth.uid() and p.active
      and s.id = (auth.jwt() ->> 'sid')::uuid
      and s.expires_at > now()
      and s.last_seen > now() - interval '6 minutes'
  );
$$;

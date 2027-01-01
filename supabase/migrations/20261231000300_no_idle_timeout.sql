-- Members stay signed in until they lock the chat or close the browser, so a
-- session no longer ends by being idle. It still ends on sign-out, a sign-in
-- elsewhere, a code reset, a disabled account, and at expires_at.
-- sessions.last_seen now only records the sign-in time.

create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    join public.sessions s on s.user_id = p.id
    where p.id = auth.uid() and p.active
      and s.id = (auth.jwt() ->> 'sid')::uuid
      and s.expires_at > now()
  );
$$;

-- So that trying again after a lost answer is safe.

-- 1. The browser picks a message's id. Sending the same message again then meets
--    the primary key instead of posting the text twice. Who may post, and where,
--    is still up to the messages_send policy.
grant insert (id) on public.messages to authenticated;

-- 2. A member's new code and the end of "must change" are saved together or not
--    at all. Only the server may call this, after checking the current code.
create function public.change_code(p_user uuid, p_code text) returns void
language sql security invoker set search_path = '' as $$
  select public.set_code(p_user, p_code);
  update public.profiles set must_change = false where id = p_user;
$$;
revoke execute on function public.change_code(uuid, text)
  from public, anon, authenticated;
grant execute on function public.change_code(uuid, text) to service_role;

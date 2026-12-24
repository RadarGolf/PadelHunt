-- Tick or cross beside the username box (Sam, 24 Dec 2026).
--
-- The unique rule on profiles.handle is still what stops two players sharing a name. This only lets
-- the app say so while they type. Private and hidden profiles can't be read by other players, so it
-- has to look past row level security, and gives back nothing but yes or no.

/** Whether a username is free for the signed-in player. Their own counts as free; capitals don't matter. */
create or replace function public.username_free(name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select btrim(name) ~ '^[a-zA-Z0-9_]{3,24}$'
     and not exists (
       select 1 from public.profiles p
       where p.handle operator(extensions.=) btrim(name)::extensions.citext
         and p.id is distinct from (select auth.uid())
     );
$$;
revoke execute on function public.username_free(text) from public, anon;
grant execute on function public.username_free(text) to authenticated;

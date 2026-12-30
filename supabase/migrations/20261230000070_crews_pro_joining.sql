-- Crews are Hunter Pro (Sam, 30 Dec). When crew.pro_only is on, starting a Crew and joining one now need Pro too,
-- like starting a Crew Match and entering a League already do. The switch itself stays as it is: off until Pro is on sale.
-- Anyone already in a Crew stays in it, and a Free player can still turn an invite down.

/** Why this player can't join a crew right now, or null. Pro comes before "already in one", which a swap is allowed past. */
create or replace function public.crew_join_block(player uuid, target_crew bigint)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.profiles where id = player and held_at is not null) then 'held'
    when not public.crew_allowed(player) then 'pro'
    when public.crew_left_lately(player, target_crew) then 'wait'
    when public.crew_of(player) is not null then 'already_in_crew'
  end;
$$;
revoke execute on function public.crew_join_block(uuid, bigint) from public, anon, authenticated;

-- Conquer England, Scotland, Wales and Northern Ireland (Sam, 24 Dec 2026).
--
-- Country quests work like the city and county ones: they count DIFFERENT partner clubs in the
-- nation, Bronze 3, Silver half, Gold all of them. A nation holds far more clubs than a city, so
-- Gold stops at 50 clubs instead of 25. Each one shows the nation's gold coin.

/** Steps for a place with this many partner clubs and this Gold cap: Bronze 3, Silver half, Gold all. */
create or replace function public.place_quest_steps(partners integer, cap integer)
returns integer[] language sql immutable set search_path = '' as $$
  with g as (select greatest(5, least(partners, cap)) as gold)
  select array[3, greatest(4, least(g.gold - 1, ceil(g.gold / 2.0)::int)), g.gold] from g;
$$;

/** Cities and counties keep their Gold cap of 25. */
create or replace function public.place_quest_steps(partners integer)
returns integer[] language sql immutable set search_path = '' as $$
  select public.place_quest_steps(partners, 25);
$$;

/**
 * Makes or updates the quest for every city, county and country with 3+ listed clubs, and keeps its
 * steps in line with its partner clubs. Admin edits to titles, XP and coins are kept. Safe to run any time.
 */
create or replace function public.sync_place_quests()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  a record;
  steps integer[];
  made integer := 0;
  live integer := 0;
begin
  for a in
    select ar.id, ar.kind, ar.name, ar.slug,
           count(*)::int as clubs,
           count(*) filter (where c.partner_status = 'active')::int as partners
    from public.areas ar
    join public.club_areas ca on ca.area_id = ar.id
    join public.clubs c on c.id = ca.club_id and public.club_is_listed(c.status)
    where ar.kind in ('city', 'county', 'country')
    group by ar.id
  loop
    steps := public.place_quest_steps(a.partners, case when a.kind = 'country' then 50 else 25 end);
    if a.clubs >= 3 then
      insert into public.quests (slug, title, description, rule, cadence, target, tier_targets, published,
                                 sort_order, category, xp, coins)
      values ('hunt-' || a.slug, 'Conquer ' || a.name,
              'Collect different clubs in ' || a.name || '. Bronze, Silver, then Gold for every club.',
              jsonb_build_object('count', 'clubs', 'club', jsonb_build_object('area_id', a.id)),
              'permanent', steps[3], steps, false,
              case a.kind when 'city' then 30 when 'county' then 40 else 50 end, 'Local hunts',
              case a.kind when 'city' then 600 when 'county' then 900 else 1500 end,
              case a.kind when 'city' then 60 when 'county' then 90 else 150 end)
      on conflict (slug) do nothing;
      if found then made := made + 1; end if;
    end if;
    update public.quests q
       set target = steps[3], tier_targets = steps,
           published = a.clubs >= 3 and a.partners >= 5,
           description = 'Collect different clubs in ' || a.name || ': Bronze at ' || steps[1] || ', Silver at '
                         || steps[2] || ', Gold at ' || steps[3] || '.'
     where q.slug = 'hunt-' || a.slug and q.category = 'Local hunts'
       and (q.target, q.tier_targets, q.published) is distinct from (steps[3], steps, a.clubs >= 3 and a.partners >= 5);
    if a.clubs >= 3 and a.partners >= 5 then live := live + 1; end if;
  end loop;
  -- A place that lost all its listed clubs keeps its quest, hidden.
  update public.quests q set published = false
   where q.category = 'Local hunts' and q.slug like 'hunt-%' and q.published
     and not exists (select 1 from public.areas ar join public.club_areas ca on ca.area_id = ar.id
                     join public.clubs c on c.id = ca.club_id and public.club_is_listed(c.status)
                     where 'hunt-' || ar.slug = q.slug);
  return jsonb_build_object('made', made, 'live', live);
end $$;
revoke execute on function public.sync_place_quests() from public, anon, authenticated;
grant execute on function public.sync_place_quests() to service_role;

select public.sync_place_quests();

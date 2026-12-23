-- City and county quests for every place with 3+ clubs (Sam, 23 Dec 2026).
--
-- Each quest counts DIFFERENT partner clubs scanned in the place (repeat visits already count on a
-- club's own badge). One quest, three steps, sized to how many partner clubs the place has:
--   Bronze 3 clubs, Silver half of them, Gold all of them (at most 25, so London stays possible).
-- Players can only scan partner clubs, so a quest goes live once its place has 5 partner clubs
-- (enough for three different steps), and its steps grow as more clubs join.
-- Counties are the traditional counties (Greater London, West Yorkshire...), set by the
-- "Tag club towns" Action; a club now keeps exactly one city and one county.

/** Steps for a place with this many partner clubs: Bronze 3, Silver half, Gold all (max 25). */
create or replace function public.place_quest_steps(partners integer)
returns integer[] language sql immutable set search_path = '' as $$
  with g as (select greatest(5, least(partners, 25)) as gold)
  select array[3, greatest(4, least(g.gold - 1, ceil(g.gold / 2.0)::int)), g.gold] from g;
$$;

/**
 * Makes or updates the quest for every city and county with 3+ listed clubs, and keeps its steps
 * in line with its partner clubs. Admin edits to titles, XP and coins are kept. Safe to run any time.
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
    where ar.kind in ('city', 'county')
    group by ar.id
  loop
    steps := public.place_quest_steps(a.partners);
    if a.clubs >= 3 then
      insert into public.quests (slug, title, description, rule, cadence, target, tier_targets, published,
                                 sort_order, category, xp, coins)
      values ('hunt-' || a.slug, 'Conquer ' || a.name,
              'Collect different clubs in ' || a.name || '. Bronze, Silver, then Gold for every club.',
              jsonb_build_object('count', 'clubs', 'club', jsonb_build_object('area_id', a.id)),
              'permanent', steps[3], steps, false,
              case when a.kind = 'city' then 30 else 40 end, 'Local hunts',
              case when a.kind = 'city' then 600 else 900 end,
              case when a.kind = 'city' then 60 else 90 end)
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

/** Same as before, but a club keeps exactly one county too, and the quests are synced at the end. */
create or replace function public.apply_club_places(ids bigint[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  country_id bigint;
  area bigint;
  done integer := 0;
begin
  for r in
    select p.*
    from public.club_place_checks p
    join public.clubs c on c.id = p.club_id and public.club_is_listed(c.status)
    where p.club_id = any (ids)
  loop
    country_id := null;
    if r.country is not null then
      insert into public.areas (kind, name, slug) values ('country', r.country, public.place_slug(r.country))
      on conflict (slug) do nothing;
      select id into country_id from public.areas where slug = public.place_slug(r.country);
      insert into public.club_areas (club_id, area_id) values (r.club_id, country_id) on conflict do nothing;
    end if;

    insert into public.areas (kind, name, slug, parent_id)
    values ('city', btrim(r.city), 'city-' || public.place_slug(r.city), country_id)
    on conflict (slug) do nothing;
    select id into area from public.areas where slug = 'city-' || public.place_slug(r.city);
    delete from public.club_areas ca using public.areas a
     where ca.club_id = r.club_id and a.id = ca.area_id and a.kind = 'city' and a.id <> area;
    insert into public.club_areas (club_id, area_id) values (r.club_id, area) on conflict do nothing;

    if r.county is not null then
      insert into public.areas (kind, name, slug, parent_id)
      values ('county', r.county, 'county-' || public.place_slug(r.county), country_id)
      on conflict (slug) do nothing;
      select id into area from public.areas where slug = 'county-' || public.place_slug(r.county);
      delete from public.club_areas ca using public.areas a
       where ca.club_id = r.club_id and a.id = ca.area_id and a.kind = 'county' and a.id <> area;
      insert into public.club_areas (club_id, area_id) values (r.club_id, area) on conflict do nothing;
    end if;

    update public.clubs c
       set town = coalesce(r.town, r.city),
           postcode = case when r.source = 'website' and r.postcode is not null then r.postcode else c.postcode end
     where c.id = r.club_id and c.status <> 'claimed';

    update public.club_place_checks set applied_at = now() where club_id = r.club_id;
    done := done + 1;
  end loop;
  perform public.sync_place_quests();
  return done;
end $$;
revoke execute on function public.apply_club_places(bigint[]) from public, anon, authenticated;
grant execute on function public.apply_club_places(bigint[]) to service_role;

-- Keep the steps in line as clubs become partners (pg_cron is on Supabase).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('padelhunt-place-quests', '*/15 * * * *', 'select public.sync_place_quests()');
exception when others then
  raise notice 'pg_cron not available, run sync_place_quests() another way: %', sqlerrm;
end $$;

select public.sync_place_quests();

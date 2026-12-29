-- Any captain can challenge any crew (Sam, 28 Dec): no friend needed in the other crew.
-- They find one by name or town, or in a list with the nearest first. What a stranger's crew shows is what
-- crew_card already allows: its name, town, how many hunters, and only the players with a public profile.
-- Two limits keep it friendly: a captain with a private profile is only asked by crews they know, and a crew
-- that says "not this time" isn't asked again by the same strangers for a week.

insert into public.settings (key, value, description, is_public) values
  ('crew.ask_again_days', '7', 'Days before a crew with no friends in it can be challenged again after saying no', false)
on conflict (key) do nothing;

/** Do these two crews know each other: a friend of mine is in it, or we've played it? */
create or replace function public.knows_crew(player uuid, us bigint, them bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crew_members m where m.crew_id = them and m.left_at is null and m.user_id = any (public.friend_ids(player)))
      or exists (select 1 from public.crew_fixtures f where f.status = 'on' and us in (f.from_crew, f.to_crew) and them in (f.from_crew, f.to_crew));
$$;
revoke execute on function public.knows_crew(uuid, bigint, bigint) from public, anon, authenticated;

/** Can this player's crew challenge that one at all? */
create or replace function public.can_challenge(player uuid, us bigint, them bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select us is not null and them <> us and exists (
    select 1 from public.crews c where c.id = them and c.captain is not null and not public.blocked_between(player, c.captain)
       and ((c.name is not null and public.board_visible(c.captain)) or public.knows_crew(player, us, c.id)));
$$;
revoke execute on function public.can_challenge(uuid, bigint, bigint) from public, anon, authenticated;

/** Where most of a crew's hunters have their home club. Null when nobody has picked one. */
create or replace function public.crew_home(target_crew bigint)
returns extensions.geography language sql stable security definer set search_path = '' as $$
  select cl.location from public.crew_members m join public.profiles p on p.id = m.user_id join public.clubs cl on cl.id = p.home_club_id
   where m.crew_id = target_crew and m.left_at is null and cl.town is not null
   group by cl.id order by count(*) desc, cl.id limit 1;
$$;
revoke execute on function public.crew_home(bigint) from public, anon, authenticated;

/**
 * Crews to challenge: the ones we know first, then everyone else, nearest first. `words` looks in names and towns.
 * Each is a crew_card plus "known". The distance is only used to sort, and isn't sent.
 */
create or replace function public.find_crews(words text default null, lat double precision default null, lng double precision default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
  q text := lower(btrim(coalesce(words, '')));
  here extensions.geography;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return '[]'::jsonb; end if;
  here := case when lat between -90 and 90 and lng between -180 and 180
               then extensions.st_makepoint(lng, lat)::extensions.geography else public.crew_home(us) end;
  return coalesce((select jsonb_agg(x.card || jsonb_build_object('known', x.known) order by x.known desc, x.away nulls last, x.id) from (
    select y.id, y.known, y.away, y.card from (
      select c.id, public.knows_crew(uid, us, c.id) as known,
             extensions.st_distance(public.crew_home(c.id), here) as away, public.crew_card(c.id, uid) as card
        from public.crews c
       where public.can_challenge(uid, us, c.id)) y
     where q = '' or position(q in lower(y.card ->> 'name')) > 0 or position(q in lower(coalesce(y.card ->> 'town', ''))) > 0
     order by y.known desc, y.away nulls last, y.id limit 30) x), '[]'::jsonb);
end $$;
revoke execute on function public.find_crews(text, double precision, double precision) from public, anon;
grant execute on function public.find_crews(text, double precision, double precision) to authenticated;

/** My crew's captain challenges another crew. Returns {"result": "sent", "id": ...} or {"result": why not}. */
create or replace function public.challenge_crew(crew bigint, two_dates boolean, courts integer, club_slug text, starts timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
  club bigint;
  problem text;
  new_id uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null or public.captain_of(us) is distinct from uid then return jsonb_build_object('result', 'not_captain'); end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then return jsonb_build_object('result', 'held'); end if;
  if not public.can_challenge(uid, us, crew) then return jsonb_build_object('result', 'no_crew'); end if;
  if not public.knows_crew(uid, us, crew) and exists (
       select 1 from public.crew_fixtures f where f.from_crew = us and f.to_crew = crew and f.status = 'declined'
          and f.updated_at > now() - make_interval(days => public.setting_int('crew.ask_again_days', 7))) then
    return jsonb_build_object('result', 'asked_lately');
  end if;
  if courts is null or courts not between 1 and 4 then return jsonb_build_object('result', 'courts'); end if;
  select id into club from public.clubs c where c.slug = club_slug and public.club_is_listed(c.status);
  problem := public.fixture_date_problem(club, starts);
  if problem is not null then return jsonb_build_object('result', problem); end if;
  if exists (select 1 from public.crew_fixtures f join public.crew_fixture_dates d on d.fixture_id = f.id
              where f.status = 'asked' and us in (f.from_crew, f.to_crew) and crew in (f.from_crew, f.to_crew) and d.starts_at > now()) then
    return jsonb_build_object('result', 'already');
  end if;
  if (select count(distinct f.id) from public.crew_fixtures f join public.crew_fixture_dates d on d.fixture_id = f.id
       where us in (f.from_crew, f.to_crew) and f.status in ('asked', 'on') and d.starts_at > now()) >= public.setting_int('crew.max_open_fixtures', 10) then
    return jsonb_build_object('result', 'too_many');
  end if;
  insert into public.crew_fixtures (from_crew, to_crew, two_dates, courts, turn) values (us, crew, coalesce(two_dates, true), courts, crew) returning id into new_id;
  insert into public.crew_fixture_dates (fixture_id, home_crew, club_id, starts_at) values (new_id, us, club, starts);
  if coalesce(two_dates, true) then insert into public.crew_fixture_dates (fixture_id, home_crew) values (new_id, crew); end if;
  perform public.add_note(public.captain_of(crew), 'crew_challenge', jsonb_build_object('fixture_id', new_id, 'crew_id', us));
  return jsonb_build_object('result', 'sent', 'id', new_id);
end $$;
revoke execute on function public.challenge_crew(bigint, boolean, integer, text, timestamptz) from public, anon;
grant execute on function public.challenge_crew(bigint, boolean, integer, text, timestamptz) to authenticated;

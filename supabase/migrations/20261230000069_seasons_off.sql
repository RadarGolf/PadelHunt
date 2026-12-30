-- Seasons wait for Sam's word (30 Dec). One setting holds the first day of the first Season, and it starts as "off".
--   * While it's off, or before that day: no Season points, coins, results or messages, and the app hides Seasons.
--   * Crew and Rivals tables carry on without starting again.
--   * To start: Admin > Settings, season.first = "2027-04-01" (the first of January, April, July or October gives a full Season).

insert into public.settings (key, value, description, is_public) values
  ('season.first', '"off"', 'First day of the first Season, like "2027-04-01". "off" keeps Seasons switched off', true)
on conflict (key) do nothing;

/** The first day of the first Season, or null while Seasons are off. */
create or replace function public.season_first()
returns date language sql stable security definer set search_path = '' as $$
  select case when value #>> '{}' ~ '^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|1[0-9]|2[0-8])$' then (value #>> '{}')::date end from public.settings where key = 'season.first';
$$;
grant execute on function public.season_first() to anon, authenticated;

create or replace function public.season_on(day date default (now() at time zone 'Europe/London')::date)
returns boolean language sql stable set search_path = '' as $$ select coalesce(day >= public.season_first(), false) $$;

/** Was this three months a real Season, or the time before the first one? */
create or replace function public.season_ran(starts date)
returns boolean language sql stable set search_path = '' as $$ select coalesce((starts + interval '3 months')::date > public.season_first(), false) $$;

/** The first day of the Season a day falls in: January, April, July or October. Everything since the app was built and
 *  before the first Season is one stretch, so Crew tables don't start again until Seasons do. */
create or replace function public.season_start(day date)
returns date language sql stable set search_path = '' as $$
  select case when public.season_on(day) then date_trunc('quarter', day::timestamp)::date
              else least(date_trunc('quarter', day::timestamp)::date, '2026-10-01'::date) end;
$$;

/** Works out one player's Season again from their scans, from the first Season's first day on. */
create or replace function public.season_rebuild(player uuid, which date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  home text := coalesce((select country from public.season_players where season = which and user_id = player), public.home_country(player));
  s record;
  k text;
  p integer;
  total integer := 0;
  fresh integer := 0;
  last_at timestamptz;
  t integer;
begin
  perform pg_advisory_xact_lock(hashtext('season:' || player::text));
  delete from public.season_scans where user_id = player and season = which;
  for s in select x.id, x.club_id, x.scan_day, x.scanned_at from public.scans x
            where x.user_id = player and not x.flagged and x.scan_day >= greatest(which, public.season_first()) and x.scan_day < (which + interval '3 months')::date order by x.scanned_at, x.id loop
    if exists (select 1 from public.season_scans q where q.user_id = player and q.season = which and q.club_id = s.club_id and q.kind in ('new', 'abroad')) then
      k := 'again';
      p := case when (select coalesce(sum(q.points), 0) from public.season_scans q where q.user_id = player and q.season = which and q.club_id = s.club_id and q.kind = 'again'
                         and date_trunc('week', q.at at time zone 'Europe/London') = date_trunc('week', s.scan_day::timestamp)) < public.setting_int('season.again_a_week', 5) * public.setting_int('season.again', 1)
                then public.setting_int('season.again', 1) else 0 end;
    elsif (select count(*) from public.season_scans q where q.user_id = player and q.season = which and q.kind in ('new', 'abroad') and (q.at at time zone 'Europe/London')::date = s.scan_day)
          >= public.setting_int('season.new_a_day', 2) then
      k := 'over'; p := 0;
    elsif home is not null and public.club_country(s.club_id) is distinct from home then
      k := 'abroad'; p := public.setting_int('season.abroad', 10);
    else
      k := 'new'; p := public.setting_int('season.new', 5);
    end if;
    insert into public.season_scans (scan_id, user_id, season, club_id, kind, points, at) values (s.id, player, which, s.club_id, k, p, s.scanned_at);
    total := total + p;
    fresh := fresh + (k in ('new', 'abroad'))::int;
    if p > 0 then last_at := s.scanned_at; end if;
  end loop;
  insert into public.season_players as sp (season, user_id, county_id, country, points, new_clubs, reached_at) values (which, player, public.home_county(player), home, total, fresh, last_at)
  on conflict (season, user_id) do update set points = excluded.points, new_clubs = excluded.new_clubs, reached_at = excluded.reached_at, county_id = coalesce(sp.county_id, excluded.county_id), country = coalesce(sp.country, excluded.country);
  if which >= public.season_prizes_from() then
    for t in select v::text::int from public.settings, jsonb_array_elements(value) v where key = 'season.coins' order by 1 loop
      exit when total < t;
      insert into public.season_coins (user_id, season, kind, value, title, tier)
      values (player, which, 'points', t, t || ' points, ' || (public.season_view(which) ->> 'name') || ' ' || to_char(which, 'YYYY'),
              case when t >= 100 then 'gold' when t >= 50 then 'silver' else 'bronze' end::public.badge_tier) on conflict do nothing;
    end loop;
  end if;
end $$;

create or replace function public.scans_score_season()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('padelhunt.forecast', true) = 'on' then return null; end if;
  if exists (select 1 from public.seasons_closed where season = public.season_start(new.scan_day)) then return null; end if;
  if new.scan_day >= public.season_first() then perform public.season_rebuild(new.user_id, public.season_start(new.scan_day)); end if;
  perform public.crew_scan_xp(new);
  return null;
end $$;

/** Nightly, once Seasons are on: share small counties' tables, and close last Season a day after it ends. */
create or replace function public.season_jobs(at timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  today date := (at at time zone 'Europe/London')::date;
  this_one date := public.season_start((at at time zone 'Europe/London')::date);
  before date := public.season_start(public.season_start((at at time zone 'Europe/London')::date) - 1);
begin
  if not public.season_on(today) then return 0; end if;
  perform public.season_group_counties(this_one);
  if today > this_one and public.season_ran(before) and not exists (select 1 from public.seasons_closed where season = before) then return public.season_finish(before); end if;
  return 0;
end $$;

/** The table inside my Crew this Season, its latest results, and last Season until I've seen how it ended. */
create or replace function public.crew_board()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
  season date := public.season_start((now() at time zone 'Europe/London')::date);
  before date := public.season_start(public.season_start((now() at time zone 'Europe/London')::date) - 1);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return null; end if;
  return jsonb_build_object(
    'crew', (select jsonb_build_object('id', id, 'name', name) from public.crews where id = us), 'season', public.season_view(season),
    'played', (select count(distinct match_id)::int from public.match_rows('crew', us, us, season)),
    'rows', public.board_rows('crew', us, us, season, uid),
    'recent', coalesce((select jsonb_agg(public.match_view(x.id, uid) order by x.starts_at desc) from (
        select id, starts_at from public.matches where kind = 'crew' and crew_a = us and status = 'done' and public.season_start((starts_at at time zone 'Europe/London')::date) = season
         order by starts_at desc limit 20) x), '[]'::jsonb),
    'ended', case when public.season_ran(before) and not exists (select 1 from public.crew_seasons_seen s where s.user_id = uid and s.season = before) and exists (select 1 from public.match_rows('crew', us, us, before))
                  then public.season_view(before) || jsonb_build_object('rows', public.board_rows('crew', us, us, before, uid)) end);
end $$;

/** Hourly in the day: a reminder the day before a fixture, and on the first day of a Season, how the last one ended. */
create or replace function public.crew_game_jobs(at timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  today date := (at at time zone 'Europe/London')::date;
  hr integer := extract(hour from at at time zone 'Europe/London');
  d record;
  p record;
  n integer := 0;
  last_season date := public.season_start(public.season_start((at at time zone 'Europe/London')::date) - 1);
begin
  if hr < 9 or hr >= 21 then return 0; end if;
  for d in update public.crew_fixture_dates x set reminded_at = at from public.crew_fixtures f
            where f.id = x.fixture_id and f.status = 'on' and x.reminded_at is null and x.score is null
              and (x.starts_at at time zone 'Europe/London')::date = today + 1 returning x.id loop
    for p in select user_id from public.crew_fixture_players where date_id = d.id and coming loop
      perform public.add_note(p.user_id, 'crew_fixture_tomorrow', jsonb_build_object('date_id', d.id));
      n := n + 1;
    end loop;
  end loop;
  if today = public.season_start(today) and public.season_ran(last_season) then
    for p in select distinct m.user_id from public.crew_members m
              where m.left_at is null
                and exists (select 1 from public.crew_matches x where x.crew_id = m.crew_id and public.season_start(x.played_on) = last_season)
                and not exists (select 1 from public.player_notifications o where o.user_id = m.user_id and o.kind = 'crew_season'
                                  and o.extra ->> 'season' = last_season::text) loop
      perform public.add_note(p.user_id, 'crew_season', jsonb_build_object('season', last_season));
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;

/** My Season in one line: points, my place in the county, and who's just ahead. "on" is false while Seasons are off. */
create or replace function public.season_card(player uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  which date := public.season_start((now() at time zone 'Europe/London')::date);
  t bigint := public.season_table_of(player, public.season_start((now() at time zone 'Europe/London')::date));
begin
  if not public.season_on() then
    return jsonb_build_object('on', false, 'points', 0, 'area', null, 'rank', null, 'private', not public.board_visible(player), 'ahead', null, 'behind', null);
  end if;
  return (with r as materialized (select * from public.season_ranks(which, t)), me as (select * from r where user_id = player),
               up as (select r.* from r, me where r.rnk < me.rnk order by r.rnk desc, r.user_id limit 1)
    select jsonb_build_object('on', true, 'points', coalesce((select points from public.season_players where season = which and user_id = player), 0), 'area', (select name from public.areas where id = t),
      'rank', (select rnk from me), 'private', not public.board_visible(player),
      'ahead', (select public.face(up.user_id, player) || jsonb_build_object('by', up.points - me.points) from up, me),
      'behind', case when (select rnk from me) = 1 then (select public.face(r.user_id, player) || jsonb_build_object('by', me.points - r.points) from r, me where r.user_id <> player order by r.rnk, r.user_id limit 1) end));
end $$;

-- Points counted before there was a Season. They come from the scans, which stay.
delete from public.season_scans;
delete from public.season_players;
delete from public.season_tables;

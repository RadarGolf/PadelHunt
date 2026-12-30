-- Seasons wait for a start date (Sam, 30 Dec: "There is no first season yet so let's not start that until I say").
--   * 'season.starts_on' is the day the first Season starts. While it's null, or still ahead, nothing scores Season
--     points, no Season ends, no Season prize or message goes out, and the app shows nothing about Seasons.
--   * Scans from before that day never score. To start: update public.settings set value = '"2027-02-01"' where key = 'season.starts_on';
--   * Crew and Rivals tables keep counting without a reset until then, and Crew XP is untouched.

insert into public.settings (key, value, description, is_public) values
  ('season.starts_on', 'null', 'The day the first Season starts. Null keeps Seasons off', true)
on conflict (key) do nothing;

create or replace function public.season_starts_on()
returns date language sql stable security definer set search_path = '' as $$ select (value #>> '{}')::date from public.settings where key = 'season.starts_on' $$;
revoke execute on function public.season_starts_on() from public, anon, authenticated;

/** Had Seasons started by this day? */
create or replace function public.seasons_on(day date default (now() at time zone 'Europe/London')::date)
returns boolean language sql stable security definer set search_path = '' as $$ select coalesce(day >= public.season_starts_on(), false) $$;
revoke execute on function public.seasons_on(date) from public, anon, authenticated;

/** The Season a match counts in for the Crew and Rivals tables. Everything before the first Season is one long table. */
create or replace function public.table_season(day date)
returns date language sql stable security definer set search_path = '' as $$ select case when public.seasons_on(day) then public.season_start(day) else '2000-01-01'::date end $$;
revoke execute on function public.table_season(date) from public, anon, authenticated;

/** Works a player's Season out afresh from their scans. Scans from before Seasons started don't count. */
CREATE OR REPLACE FUNCTION public.season_rebuild(player uuid, which date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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
            where x.user_id = player and not x.flagged and public.seasons_on(x.scan_day) and x.scan_day >= which and x.scan_day < (which + interval '3 months')::date order by x.scanned_at, x.id loop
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
end $$
;

/** Season points once Seasons have started, and Crew XP always. */
CREATE OR REPLACE FUNCTION public.scans_score_season()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
begin
  if current_setting('padelhunt.forecast', true) = 'on' then return null; end if;
  if exists (select 1 from public.seasons_closed where season = public.season_start(new.scan_day)) then return null; end if;
  if public.seasons_on(new.scan_day) then perform public.season_rebuild(new.user_id, public.season_start(new.scan_day)); end if;
  perform public.crew_scan_xp(new);
  return null;
end $$
;

/** Nightly, once Seasons have started. Never closes one from before the first. */
CREATE OR REPLACE FUNCTION public.season_jobs(at timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  today date := (at at time zone 'Europe/London')::date;
  this_one date := public.season_start((at at time zone 'Europe/London')::date);
  before date := public.season_start(public.season_start((at at time zone 'Europe/London')::date) - 1);
begin
  if not public.seasons_on(today) then return 0; end if;
  perform public.season_group_counties(this_one);
  if today > this_one and before >= public.season_start(public.season_starts_on()) and not exists (select 1 from public.seasons_closed where season = before) then return public.season_finish(before); end if;
  return 0;
end $$
;

/** My Season in one line. Null while there isn't one. */
CREATE OR REPLACE FUNCTION public.season_card(player uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  which date := public.season_start((now() at time zone 'Europe/London')::date);
  t bigint := public.season_table_of(player, public.season_start((now() at time zone 'Europe/London')::date));
begin
  if not public.seasons_on() then return null; end if;
  return (with r as materialized (select * from public.season_ranks(which, t)), me as (select * from r where user_id = player),
               up as (select r.* from r, me where r.rnk < me.rnk order by r.rnk desc, r.user_id limit 1)
    select jsonb_build_object('points', coalesce((select points from public.season_players where season = which and user_id = player), 0), 'area', (select name from public.areas where id = t),
      'rank', (select rnk from me), 'private', not public.board_visible(player),
      'ahead', (select public.face(up.user_id, player) || jsonb_build_object('by', up.points - me.points) from up, me),
      'behind', case when (select rnk from me) = 1 then (select public.face(r.user_id, player) || jsonb_build_object('by', me.points - r.points) from r, me where r.user_id <> player order by r.rnk, r.user_id limit 1) end));
end $$
;

/** A Season table. Null while there isn't a Season. */
CREATE OR REPLACE FUNCTION public.season_board(scope text DEFAULT 'county'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  uid uuid := auth.uid();
  which date := public.season_start((now() at time zone 'Europe/London')::date);
  t bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.seasons_on() then return null; end if;
  if scope not in ('county', 'app') then raise exception 'Unknown table' using errcode = '22023'; end if;
  if scope = 'county' then
    t := public.season_table_of(uid, which);
    if t is null then return jsonb_build_object('scope', scope, 'needs_home', true, 'season', public.season_view(which), 'rows', '[]'::jsonb); end if;
  end if;
  return (with r as materialized (select * from public.season_ranks(which, t)), me as (select * from r where user_id = uid)
    select jsonb_build_object('scope', scope, 'season', public.season_view(which),
      'weeks_left', ceil(((which + interval '3 months')::date - (now() at time zone 'Europe/London')::date) / 7.0)::int,
      'area', (select name from public.areas where id = t),
      'with', (select coalesce(jsonb_agg(a.name order by a.name), '[]'::jsonb) from public.season_tables x join public.areas a on a.id = x.county_id where x.season = which and x.table_id = t and x.county_id <> t),
      'players', (select count(*)::int from r),
      'rows', coalesce((select jsonb_agg(public.season_row(x.user_id, uid, x.points, x.new_clubs, x.rnk) order by x.rnk, x.user_id) from (select * from r order by rnk, user_id limit 10) x), '[]'::jsonb),
      'countries', (select count(distinct public.club_country(s.club_id))::int from public.season_scans s where s.season = which and s.user_id = (select user_id from r order by rnk, user_id limit 1)),
      'me', coalesce((select public.season_row(uid, uid, points, new_clubs, rnk) from me),
                     (select public.season_row(uid, uid, p.points, p.new_clubs, null) from public.season_players p where p.season = which and p.user_id = uid)),
      'private', not public.board_visible(uid),
      'shop_coins', (select value from public.settings where key = 'season.shop_coins'), 'prizes', which >= public.season_prizes_from()));
end $$
;

/** My own Season. Null while there isn't one. */
CREATE OR REPLACE FUNCTION public.my_season()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  uid uuid := auth.uid();
  which date := public.season_start((now() at time zone 'Europe/London')::date);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.seasons_on() then return null; end if;
  return jsonb_build_object('season', public.season_view(which), 'resets', (which + interval '3 months')::date,
    'points', coalesce((select points from public.season_players where season = which and user_id = uid), 0),
    'clubs', coalesce((select new_clubs from public.season_players where season = which and user_id = uid), 0),
    'abroad', coalesce((select jsonb_agg(jsonb_build_object('country', x.c, 'clubs', x.n, 'points', x.p) order by x.p desc, x.c) from (
        select public.country_name(public.club_country(club_id)) as c, count(*)::int as n, sum(points)::int as p from public.season_scans where user_id = uid and season = which and kind = 'abroad' group by 1) x), '[]'::jsonb),
    'new', (select jsonb_build_object('clubs', count(*)::int, 'points', coalesce(sum(points), 0)::int) from public.season_scans where user_id = uid and season = which and kind = 'new'),
    'again', (select jsonb_build_object('scans', count(*) filter (where points > 0)::int, 'points', coalesce(sum(points), 0)::int) from public.season_scans where user_id = uid and season = which and kind = 'again'),
    'coins', (select value from public.settings where key = 'season.coins'),
    'county', (select jsonb_build_object('name', a.name, 'rank', (select rnk from public.season_ranks(which, a.id) r where r.user_id = uid)) from public.areas a where a.id = public.season_table_of(uid, which)),
    'app_rank', (select rnk from public.season_ranks(which) r where r.user_id = uid),
    'private', not public.board_visible(uid), 'prizes', which >= public.season_prizes_from(),
    'intro_seen', exists (select 1 from public.season_intros where user_id = uid));
end $$
;

/** The Hunt for one player. Season points are null while there isn't a Season. */
CREATE OR REPLACE FUNCTION public.hunt_numbers(player uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select jsonb_build_object('level', coalesce((select level from public.player_progress where user_id = player), 1),
    'season', case when public.seasons_on() then coalesce((select points from public.season_players where user_id = player and season = public.season_start((now() at time zone 'Europe/London')::date)), 0) end,
    'clubs', (select count(distinct club_id)::int from public.scans where user_id = player and not flagged),
    'quests', (select count(*)::int from public.quest_progress where user_id = player and completed_at is not null),
    'crowns', (select count(*)::int from public.crown_winners where user_id = player));
$$
;

/** Every counted result as one row for each player on it who isn't a guest. For "crew" pass the same Crew twice. */
CREATE OR REPLACE FUNCTION public.match_rows(which text, us bigint, them bigint, season date)
 RETURNS TABLE(match_id uuid, at timestamp with time zone, user_id uuid, crew_id bigint, r text, pts integer, sets_up integer, games_up integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select m.id, m.starts_at, p.user_id, case p.side when 'a' then m.crew_a else m.crew_b end,
         case when m.winner = 'draw' then 'd' when m.winner = p.side then 'w' else 'l' end,
         case when m.winner = 'draw' then 1 when m.winner = p.side then 3 else 0 end,
         case p.side when 'a' then t.sets_a - t.sets_b else t.sets_b - t.sets_a end,
         case p.side when 'a' then t.games_a - t.games_b else t.games_b - t.games_a end
    from public.matches m join public.match_players p on p.match_id = m.id and p.user_id is not null and not p.guest
    cross join lateral public.sets_tally(m.sets, m.finished) t
   where m.kind = which and m.status = 'done' and m.confirmed_at is not null
     and ((m.crew_a = us and m.crew_b = them) or (m.crew_a = them and m.crew_b = us))
     and public.table_season((m.starts_at at time zone 'Europe/London')::date) = season;
$$
;

/** One Crew's points against a Rival: its best six results from the last ten between them. */
CREATE OR REPLACE FUNCTION public.rival_points(us bigint, them bigint, season date, OUT ours integer, OUT theirs integer, OUT played integer, OUT form jsonb)
 RETURNS record
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  with m as (select x.id, x.starts_at, case when x.winner = 'draw' then 'd' when (x.winner = 'a') = (x.crew_a = us) then 'w' else 'l' end as r
               from public.matches x where x.kind = 'rival' and x.status = 'done' and x.confirmed_at is not null
                and ((x.crew_a = us and x.crew_b = them) or (x.crew_a = them and x.crew_b = us))
                and public.table_season((x.starts_at at time zone 'Europe/London')::date) = season),
       ten as (select * from m order by starts_at desc, id limit (select public.setting_int('table.last', 10))),
       p as (select *, case r when 'w' then 3 when 'd' then 1 else 0 end as a, case r when 'l' then 3 when 'd' then 1 else 0 end as b from ten),
       q as (select *, row_number() over (order by a desc, starts_at desc, id) as na, row_number() over (order by b desc, starts_at desc, id) as nb from p)
  select coalesce(sum(a) filter (where na <= public.setting_int('table.best', 6)), 0)::int, coalesce(sum(b) filter (where nb <= public.setting_int('table.best', 6)), 0)::int,
         (select count(*)::int from m), coalesce(jsonb_agg(jsonb_build_object('r', r, 'counts', na <= public.setting_int('table.best', 6)) order by starts_at, id), '[]'::jsonb) from q;
$$
;

/** The table inside my Crew, its latest results, and last Season until I've seen how it ended. */
CREATE OR REPLACE FUNCTION public.crew_board()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
  season date := public.table_season((now() at time zone 'Europe/London')::date);
  before date := public.season_start(public.season_start((now() at time zone 'Europe/London')::date) - 1);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return null; end if;
  return jsonb_build_object(
    'crew', (select jsonb_build_object('id', id, 'name', name) from public.crews where id = us), 'season', case when public.seasons_on() then public.season_view(season) end,
    'played', (select count(distinct match_id)::int from public.match_rows('crew', us, us, season)),
    'rows', public.board_rows('crew', us, us, season, uid),
    'recent', coalesce((select jsonb_agg(public.match_view(x.id, uid) order by x.starts_at desc) from (
        select id, starts_at from public.matches where kind = 'crew' and crew_a = us and status = 'done' and public.table_season((starts_at at time zone 'Europe/London')::date) = season
         order by starts_at desc limit 20) x), '[]'::jsonb),
    'ended', case when not exists (select 1 from public.crew_seasons_seen s where s.user_id = uid and s.season = before) and exists (select 1 from public.match_rows('crew', us, us, before))
                  then public.season_view(before) || jsonb_build_object('rows', public.board_rows('crew', us, us, before, uid)) end);
end $$
;

/** Every Rival, soonest match first. */
CREATE OR REPLACE FUNCTION public.my_rivals()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  uid uuid := auth.uid();
  us bigint;
  season date := public.table_season((now() at time zone 'Europe/London')::date);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('crew', public.crew_card(r.them, uid), 'ours', p.ours, 'theirs', p.theirs, 'played', p.played, 'next', r.next)
                                    order by r.next nulls last, p.played desc, r.them)
      from (select case when m.crew_a = us then m.crew_b else m.crew_a end as them, min(m.starts_at) filter (where m.status = 'on' and m.starts_at > now()) as next
              from public.matches m where m.kind = 'rival' and us in (m.crew_a, m.crew_b) and (m.status = 'on' or (m.status = 'done' and m.confirmed_at is not null)) group by 1) r
      cross join lateral public.rival_points(us, r.them, season) p), '[]'::jsonb);
end $$
;

/** One Rival's table: both Crews' points, then the players from both, and the next match between us. */
CREATE OR REPLACE FUNCTION public.rival_board(crew bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
  season date := public.table_season((now() at time zone 'Europe/London')::date);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null or crew = us or not exists (select 1 from public.matches m where m.kind = 'rival' and us in (m.crew_a, m.crew_b) and crew in (m.crew_a, m.crew_b) and m.status in ('on', 'done')) then return null; end if;
  return (select jsonb_build_object('season', case when public.seasons_on() then public.season_view(season) end, 'us', public.crew_card(us, uid), 'them', public.crew_card(crew, uid),
      'ours', p.ours, 'theirs', p.theirs, 'played', p.played, 'form', p.form, 'rows', public.board_rows('rival', us, crew, season, uid),
      'next', (select public.match_view(m.id, uid) from public.matches m where m.kind = 'rival' and us in (m.crew_a, m.crew_b) and crew in (m.crew_a, m.crew_b) and m.status = 'on' and m.starts_at > now() order by m.starts_at limit 1),
      'recent', coalesce((select jsonb_agg(public.match_view(x.id, uid) order by x.starts_at desc) from (
          select m.id, m.starts_at from public.matches m where m.kind = 'rival' and us in (m.crew_a, m.crew_b) and crew in (m.crew_a, m.crew_b) and m.status = 'done' order by m.starts_at desc limit 20) x), '[]'::jsonb))
    from public.rival_points(us, crew, season) p);
end $$
;

/** Everything on the Compete tab in one go. With no Season there's nothing to explain and none to have ended. */
CREATE OR REPLACE FUNCTION public.compete_home()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  uid uuid := auth.uid();
  us bigint;
  season date := public.table_season((now() at time zone 'Europe/London')::date);
  lg jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  lg := public.my_league();
  return jsonb_build_object('season', public.season_card(uid), 'intro_seen', not public.seasons_on() or exists (select 1 from public.season_intros where user_id = uid),
    'ending', public.seasons_on() and exists (select 1 from public.season_results where user_id = uid and seen_at is null),
    'coins', coalesce((select coins from public.player_progress where user_id = uid), 0),
    'allowed', public.crew_allowed(uid), 'crew_invites', (select count(*)::int from public.crew_invites where user_id = uid),
    'crew', case when us is not null then public.crew_card(us, uid) end,
    'board', case when us is not null then (
      with s as materialized (select * from public.match_standings('crew', us, us, season)), me as (select * from s where user_id = uid), next_one as (select s.* from s, me where s.user_id <> uid and (s.rnk > me.rnk or me.rnk > 1) order by case when (select rnk from me) = 1 then s.rnk else -s.rnk end, s.user_id limit 1)
      select jsonb_build_object('played', coalesce((select max(played) from s), 0), 'rank', (select rnk from me), 'pts', (select pts from me), 'level', (select count(*) > 1 from s, me where s.rnk = me.rnk),
        'lead', case when (select rnk from me) = 1 then (select me.pts - max(s.pts) from s, me where s.user_id <> uid group by me.pts) end,
        'behind', case when (select rnk from me) > 1 then (select min(s.pts) - me.pts from s, me where s.rnk < me.rnk group by me.pts) end)) end,
    'rivals', case when us is not null then (select jsonb_build_object('count', count(*)::int, 'ahead', count(*) filter (where p.ours > p.theirs)::int)
      from (select distinct case when m.crew_a = us then m.crew_b else m.crew_a end as them from public.matches m where m.kind = 'rival' and us in (m.crew_a, m.crew_b) and (m.status = 'on' or m.confirmed_at is not null)) r cross join lateral public.rival_points(us, r.them, season) p) end,
    'matches', public.matches_for(uid),
    'league', case when lg is not null then (lg - 'crews' - 'rows') || jsonb_build_object('entered', jsonb_array_length(lg -> 'crews'),
      'rank', (select (x ->> 'rank')::int from jsonb_array_elements(case when jsonb_typeof(lg -> 'rows') = 'array' then lg -> 'rows' else '[]'::jsonb end) x where (x ->> 'ours')::boolean),
      'pts', (select (x ->> 'pts')::int from jsonb_array_elements(case when jsonb_typeof(lg -> 'rows') = 'array' then lg -> 'rows' else '[]'::jsonb end) x where (x ->> 'ours')::boolean)) end);
end $$
;

/** The daily Crew jobs. Nobody hears a Season ended before there's been one. */
CREATE OR REPLACE FUNCTION public.crew_game_jobs(at timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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
  if today = public.season_start(today) and public.seasons_on(last_season) then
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
end $$
;

-- Seasons: a table for collecting clubs that starts again every three months, and Crew Levels (Sam, 28 and 29 Dec).
--   * 10 points for a club new to you this Season in another country, 5 for any other new one, 1 for a repeat.
--     Up to two new clubs a day, and five repeat points at a club a week. England, Scotland, Wales and Northern Ireland
--     are each a country. Double XP and Hunter Pro never touch it.
--   * Two views, your county and everyone. Private players collect points but aren't in either.
--   * 25, 50 and 100 points each win a Season Coin. A county's top 10 win its Trophy Coin, and the top 10 in the app win Shop Coins.
--   * Crew XP belongs to the Crew and only goes up. Levels change how a Crew looks, never its points.

insert into public.settings (key, value, description, is_public) values
  ('season.abroad', '10', 'Season points for a new club in another country', true),
  ('season.new', '5', 'Season points for any other new club', true),
  ('season.again', '1', 'Season points for a repeat scan', true),
  ('season.new_a_day', '2', 'New clubs a day that score Season points', false),
  ('season.again_a_week', '5', 'Repeat points one club can give a player in a week', false),
  ('season.coins', '[25, 50, 100]', 'Season points that win a Season Coin', true),
  ('season.shop_coins', '[1000, 750, 500, 300, 300, 150, 150, 150, 150, 150]', 'Shop Coins for the top places in the whole app', true),
  ('season.min_players', '20', 'Counties with fewer players than this share a table with the nearest', false),
  ('season.prizes_from', '"2027-01-01"', 'First Season that gives out prizes', true),
  ('crew.xp_quest', '500', 'Crew XP for finishing a Crew Quest', true),
  ('crew.xp_rival', '200', 'Crew XP for playing another Crew, with a scan', true),
  ('crew.xp_new_club', '100', 'Crew XP when two of the Crew scan a club new to it on the same day', true),
  ('crew.xp_together', '50', 'Crew XP when two of the Crew scan any other club on the same day', true)
on conflict (key) do nothing;
update public.settings set value = '12' where key = 'crew.max_members' and value = '8';

create table public.season_scans (
  scan_id bigint primary key references public.scans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  season date not null,
  club_id bigint not null references public.clubs (id) on delete cascade,
  -- "over" is a third new club in a day: no points, and it's still new next time.
  kind text not null check (kind in ('abroad', 'new', 'again', 'over')),
  points smallint not null,
  at timestamptz not null
);
create index season_scans_player_idx on public.season_scans (user_id, season);

create table public.season_players (
  season date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The home county they play for, fixed once they have one.
  county_id bigint references public.areas (id) on delete set null,
  -- Their home country, fixed the same way, so nobody can move house for the points.
  country text,
  points integer not null default 0,
  new_clubs integer not null default 0,
  reached_at timestamptz,
  primary key (season, user_id)
);
create index season_players_board_idx on public.season_players (season, points desc);

-- Small counties share a table with a bigger one: which table each county is on.
create table public.season_tables (
  season date not null,
  county_id bigint not null references public.areas (id) on delete cascade,
  table_id bigint not null references public.areas (id) on delete cascade,
  primary key (season, county_id)
);

-- Season Coins (25, 50, 100 points), county Trophy Coins and, later, City League ones.
create table public.season_coins (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  season date not null,
  kind text not null check (kind in ('points', 'county', 'league')),
  -- 25, 50 or 100 for points; the place finished for the others.
  value integer not null,
  area_id bigint references public.areas (id) on delete set null,
  title text not null,
  tier public.badge_tier not null,
  won_at timestamptz not null default now()
);
create unique index season_coins_once on public.season_coins (user_id, season, kind, (case kind when 'points' then value else 0 end));

create table public.season_results (
  season date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  points integer not null,
  new_clubs integer not null,
  county_id bigint references public.areas (id) on delete set null,
  county_rank integer,
  app_rank integer,
  shop_coins integer not null default 0,
  seen_at timestamptz,
  primary key (season, user_id)
);
create table public.seasons_closed (season date primary key, closed_at timestamptz not null default now());

-- Who has had Seasons explained.
create table public.season_intros (user_id uuid primary key references auth.users (id) on delete cascade, seen_at timestamptz not null default now());

create table public.crew_levels (level smallint primary key, xp integer not null unique, unlock text, banners text[] not null default '{}');
insert into public.crew_levels (level, xp, unlock, banners) values
  (1, 0, null, '{ember}'), (2, 300, 'A badge for your Crew', '{}'), (3, 800, 'A silver Crew badge', '{}'), (4, 1500, 'A gold Crew badge', '{}'),
  (5, 2500, 'A banner colour for your Crew', '{ocean}'), (6, 4000, 'Two more banner colours', '{forest,berry}'), (7, 6000, 'A brighter Crew badge', '{}'),
  (8, 8500, 'An entrance on your match pages', '{}'), (9, 11500, 'Two more banner colours', '{sand,night}'), (10, 15000, 'A gold banner', '{gold}');

alter table public.crews add column banner text not null default 'ember' check (banner in ('ember', 'ocean', 'forest', 'berry', 'sand', 'night', 'gold'));

create table public.crew_xp_events (
  id bigint generated always as identity primary key,
  crew_id bigint not null references public.crews (id) on delete cascade,
  amount integer not null check (amount > 0),
  reason text not null check (reason in ('quest', 'rival', 'new_club', 'together')),
  -- What it was for, so nothing pays twice: "quest:12", "match:<id>", "club:34:2027-01-21".
  ref text not null,
  created_at timestamptz not null default now(),
  unique (crew_id, ref)
);

alter table public.season_scans enable row level security;
alter table public.season_players enable row level security;
alter table public.season_tables enable row level security;
alter table public.season_coins enable row level security;
alter table public.season_results enable row level security;
alter table public.seasons_closed enable row level security;
alter table public.season_intros enable row level security;
alter table public.crew_levels enable row level security;
alter table public.crew_xp_events enable row level security;
revoke all on public.season_scans, public.season_players, public.season_tables, public.season_coins, public.season_results, public.seasons_closed, public.season_intros, public.crew_xp_events from anon, authenticated;
revoke all on public.crew_levels from anon, authenticated;
grant select on public.crew_levels to anon, authenticated;
create policy crew_levels_read on public.crew_levels for select using (true);
create policy crew_levels_admin on public.crew_levels for all using (public.is_admin()) with check (public.is_admin());
grant insert, update, delete on public.crew_levels to authenticated;
create trigger audit_crew_levels after insert or update or delete on public.crew_levels for each row execute function public.write_audit();

alter table public.coin_events drop constraint coin_events_reason_check;
alter table public.coin_events add constraint coin_events_reason_check check (reason in ('level_up', 'quest', 'spend', 'purchase', 'adjustment', 'season'));
alter table public.coin_events add column season date;
create unique index coin_events_season_idx on public.coin_events (user_id, season) where reason = 'season';

-- ---------------------------------------------------------------------------
-- Points
-- ---------------------------------------------------------------------------
create or replace function public.home_county(player uuid)
returns bigint language sql stable security definer set search_path = '' as $$ select (public.quest_context_for(player)).home_county $$;
revoke execute on function public.home_county(uuid) from public, anon, authenticated;

/** "england", "wales", or a country code outside the UK. */
create or replace function public.club_country(target_club bigint)
returns text language sql stable security definer set search_path = '' as $$
  select case when country_code = 'GB' then coalesce(nation, public.nation_from_location(location)) else lower(country_code) end from public.clubs where id = target_club;
$$;
revoke execute on function public.club_country(bigint) from public, anon, authenticated;

create or replace function public.home_country(player uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select public.club_country(p.home_club_id) from public.profiles p where p.id = player and p.home_club_id is not null),
    (select public.club_country(ca.club_id) from public.profiles p join public.club_areas ca on ca.area_id = p.home_area_id where p.id = player group by 1 order by count(*) desc limit 1),
    (select public.nation_from_location(a.centre) from public.profiles p join public.areas a on a.id = p.home_area_id where p.id = player and a.centre is not null));
$$;
revoke execute on function public.home_country(uuid) from public, anon, authenticated;

/** Works out one player's Season again from their scans, so a flagged, late or deleted scan always comes out right. */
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
            where x.user_id = player and not x.flagged and x.scan_day >= which and x.scan_day < (which + interval '3 months')::date order by x.scanned_at, x.id loop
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
revoke execute on function public.season_rebuild(uuid, date) from public, anon, authenticated;

create or replace function public.season_prizes_from()
returns date language sql stable security definer set search_path = '' as $$ select coalesce((select (value #>> '{}')::date from public.settings where key = 'season.prizes_from'), '2027-01-01'::date) $$;
revoke execute on function public.season_prizes_from() from public, anon, authenticated;

create or replace function public.scans_score_season()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('padelhunt.forecast', true) = 'on' then return null; end if;
  if exists (select 1 from public.seasons_closed where season = public.season_start(new.scan_day)) then return null; end if;
  perform public.season_rebuild(new.user_id, public.season_start(new.scan_day));
  perform public.crew_scan_xp(new);
  return null;
end $$;
create trigger scans_score_season after insert or update of flagged on public.scans for each row execute function public.scans_score_season();

/** Everyone with points who can be seen, ranked: points, then new clubs, then who got there first. Null for the whole app. */
create or replace function public.season_ranks(which date, for_table bigint default null)
returns table (user_id uuid, points integer, new_clubs integer, rnk integer) language sql stable security definer set search_path = '' as $$
  select p.user_id, p.points, p.new_clubs, rank() over (order by p.points desc, p.new_clubs desc, p.reached_at)::int
    from public.season_players p left join public.season_tables t on t.season = p.season and t.county_id = p.county_id
   where p.season = which and p.points > 0 and public.board_visible(p.user_id)
     and (for_table is null or coalesce(t.table_id, p.county_id) = for_table);
$$;
revoke execute on function public.season_ranks(date, bigint) from public, anon, authenticated;

/** Which county table a player is on this Season. */
create or replace function public.season_table_of(player uuid, which date)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(t.table_id, c.id) from (select coalesce((select county_id from public.season_players where season = which and user_id = player), public.home_county(player)) as id) c
    left join public.season_tables t on t.season = which and t.county_id = c.id;
$$;
revoke execute on function public.season_table_of(uuid, date) from public, anon, authenticated;

/** Puts counties with too few players on the nearest one's table, smallest first. Runs each night. */
create or replace function public.season_group_counties(which date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  small record;
  into_table bigint;
begin
  delete from public.season_tables where season = which;
  insert into public.season_tables (season, county_id, table_id)
    select which, p.county_id, p.county_id from public.season_players p where p.season = which and p.county_id is not null and p.points > 0 group by p.county_id;
  loop
    select t.table_id as id, count(*) as n into small from public.season_players p join public.season_tables t on t.season = which and t.county_id = p.county_id
     where p.season = which and p.points > 0 group by t.table_id having count(*) < public.setting_int('season.min_players', 20) order by count(*), t.table_id limit 1;
    exit when small.id is null;
    with spots as (select ca.area_id, extensions.st_centroid(extensions.st_collect(c.location::extensions.geometry)) as at from public.club_areas ca join public.clubs c on c.id = ca.club_id
                    where ca.area_id in (select table_id from public.season_tables where season = which) group by ca.area_id)
    select b.area_id into into_table from spots a join spots b on b.area_id <> a.area_id where a.area_id = small.id order by a.at operator(extensions.<->) b.at limit 1;
    exit when into_table is null;
    -- The one with more players keeps its name.
    if small.n > (select count(*) from public.season_players p join public.season_tables t on t.season = which and t.county_id = p.county_id where p.season = which and p.points > 0 and t.table_id = into_table) then
      update public.season_tables set table_id = small.id where season = which and table_id = into_table;
    else
      update public.season_tables set table_id = into_table where season = which and table_id = small.id;
    end if;
    small := null; into_table := null;
  end loop;
end $$;
revoke execute on function public.season_group_counties(date) from public, anon, authenticated;

create or replace function public.season_row(player uuid, viewer uuid, points integer, clubs integer, place integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.face(player, viewer) || jsonb_build_object('points', points, 'clubs', clubs, 'rank', place);
$$;
revoke execute on function public.season_row(uuid, uuid, integer, integer, integer) from public, anon, authenticated;

/** A Season table. "county" is my home county's (or the one it shares), "app" is everyone. Shows the top ten, then me if I'm lower. */
create or replace function public.season_board(scope text default 'county')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  which date := public.season_start((now() at time zone 'Europe/London')::date);
  t bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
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
end $$;
revoke execute on function public.season_board(text) from public, anon;
grant execute on function public.season_board(text) to authenticated;

create or replace function public.country_name(code text)
returns text language sql immutable set search_path = '' as $$
  select case code when 'england' then 'England' when 'scotland' then 'Scotland' when 'wales' then 'Wales' when 'northern-ireland' then 'Northern Ireland' when 'es' then 'Spain' when 'ie' then 'Ireland'
              when 'pt' then 'Portugal' when 'fr' then 'France' when 'it' then 'Italy' when 'nl' then 'the Netherlands' when 'be' then 'Belgium' when 'de' then 'Germany' when 'se' then 'Sweden'
              else 'another country' end;
$$;

/** My own Season: points and where they came from, Season Coins, and my two places. */
create or replace function public.my_season()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  which date := public.season_start((now() at time zone 'Europe/London')::date);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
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
end $$;
revoke execute on function public.my_season() from public, anon;
grant execute on function public.my_season() to authenticated;

create or replace function public.season_intro_seen()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  insert into public.season_intros (user_id) values (auth.uid()) on conflict do nothing;
end $$;
revoke execute on function public.season_intro_seen() from public, anon;
grant execute on function public.season_intro_seen() to authenticated;

/** What a scan just did for my Season: its points, my place before and after, and who's around me. */
create or replace function public.season_scan_result(player uuid, scan bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  s public.season_scans;
  t bigint;
  total integer;
  place integer;
  was integer;
  next_coin integer;
begin
  select * into s from public.season_scans x where x.scan_id = scan and x.user_id = player;
  if s.scan_id is null or s.points = 0 then return null; end if;
  t := public.season_table_of(player, s.season);
  select points into total from public.season_players where season = s.season and user_id = player;
  select v::text::int into next_coin from public.settings, jsonb_array_elements(value) v where key = 'season.coins' and v::text::int > total order by 1 limit 1;
  if t is not null and public.board_visible(player) then
    select rnk into place from public.season_ranks(s.season, t) r where r.user_id = player;
    -- Anyone who was ahead of me before this scan is still counted, and I wasn't there at all on nothing.
    select case when total - s.points > 0 then count(*)::int + 1 end into was from public.season_ranks(s.season, t) r where r.user_id <> player and r.points >= total - s.points;
  end if;
  return jsonb_build_object('points', s.points, 'kind', s.kind, 'country', case when s.kind = 'abroad' then public.country_name(public.club_country(s.club_id)) end, 'total', total,
    'area', (select name from public.areas where id = t), 'rank', place, 'was', was, 'next_coin', next_coin,
    'coin', case when public.season_prizes_from() <= s.season then (select max(value) from public.season_coins c where c.user_id = player and c.season = s.season and c.kind = 'points' and c.won_at = now()) end,
    'near', case when place is not null then (select jsonb_agg(public.season_row(r.user_id, player, r.points, r.new_clubs, r.rnk) order by r.rnk, r.user_id = player desc)
              from (select * from public.season_ranks(s.season, t) q where q.rnk between place - 1 and place + 1 or q.user_id = player order by q.user_id = player desc, abs(q.rnk - place) limit 3) r) end);
end $$;
revoke execute on function public.season_scan_result(uuid, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The end of a Season
-- ---------------------------------------------------------------------------
/** Fixes the places, gives out Trophy Coins and Shop Coins, and tells everyone who scored. Safe to run twice. */
create or replace function public.season_finish(which date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  prizes boolean := which >= public.season_prizes_from();
  amounts jsonb := (select value from public.settings where key = 'season.shop_coins');
  label text := (public.season_view(which) ->> 'name') || ' ' || to_char(which, 'YYYY');
  r record;
  n integer := 0;
begin
  insert into public.seasons_closed (season) values (which) on conflict do nothing;
  if not found then return 0; end if;
  perform public.season_group_counties(which);
  insert into public.season_results (season, user_id, points, new_clubs, county_id, county_rank, app_rank)
    select which, p.user_id, p.points, p.new_clubs, public.season_table_of(p.user_id, which), null, a.rnk
      from public.season_players p left join public.season_ranks(which) a on a.user_id = p.user_id where p.season = which and p.points > 0;
  update public.season_results s set county_rank = c.rnk from (select distinct county_id as id from public.season_results where season = which and county_id is not null) t
    cross join lateral public.season_ranks(which, t.id) c where s.season = which and s.user_id = c.user_id and s.county_id = t.id;
  if prizes then
    insert into public.season_coins (user_id, season, kind, value, area_id, title, tier)
      select s.user_id, which, 'county', s.county_rank, s.county_id, a.name || ', ' || label, case s.county_rank when 1 then 'gold' when 2 then 'silver' else 'bronze' end::public.badge_tier
        from public.season_results s join public.areas a on a.id = s.county_id where s.season = which and s.county_rank <= 10 on conflict do nothing;
    for r in select s.user_id, (amounts ->> (s.app_rank - 1))::int as pay from public.season_results s where s.season = which and s.app_rank <= jsonb_array_length(amounts) loop
      insert into public.coin_events (user_id, amount, reason, season) values (r.user_id, r.pay, 'season', which) on conflict do nothing;
      update public.season_results set shop_coins = r.pay where season = which and user_id = r.user_id;
      perform public.sync_player_progress(r.user_id);
    end loop;
  end if;
  for r in select * from public.season_results where season = which loop
    perform public.add_note(r.user_id, case when prizes and (r.county_rank <= 10 or r.shop_coins > 0) then 'season_won' else 'season_over' end, jsonb_build_object('season', which));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.season_finish(date) from public, anon, authenticated;

/** Nightly: share small counties' tables, and close last Season a day after it ends, so scans saved offline still count. */
create or replace function public.season_jobs(at timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  today date := (at at time zone 'Europe/London')::date;
  this_one date := public.season_start((at at time zone 'Europe/London')::date);
  before date := public.season_start(public.season_start((at at time zone 'Europe/London')::date) - 1);
begin
  perform public.season_group_counties(this_one);
  if today > this_one and not exists (select 1 from public.seasons_closed where season = before) then return public.season_finish(before); end if;
  return 0;
end $$;
revoke execute on function public.season_jobs(timestamptz) from public, anon, authenticated;
select cron.schedule('seasons', '5 9 * * *', $$select public.season_jobs()$$);

/** How my last Season ended, until I've seen it. */
create or replace function public.season_ending(only_new boolean default true)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return (select public.season_view(s.season) || jsonb_build_object('year', extract(year from s.season)::int, 'points', s.points, 'clubs', s.new_clubs, 'county', a.name, 'county_rank', s.county_rank, 'app_rank', s.app_rank,
      'shop_coins', s.shop_coins, 'trophy', (select c.tier from public.season_coins c where c.user_id = uid and c.season = s.season and c.kind = 'county'),
      'season_coins', (select count(*)::int from public.season_coins c where c.user_id = uid and c.season = s.season and c.kind = 'points'))
    from public.season_results s left join public.areas a on a.id = s.county_id where s.user_id = uid and (s.seen_at is null or not only_new) order by s.season desc limit 1);
end $$;
revoke execute on function public.season_ending(boolean) from public, anon;
grant execute on function public.season_ending(boolean) to authenticated;

create or replace function public.season_ending_seen()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  update public.season_results set seen_at = now() where user_id = auth.uid() and seen_at is null;
end $$;
revoke execute on function public.season_ending_seen() from public, anon;
grant execute on function public.season_ending_seen() to authenticated;

/** Season and Trophy Coins for a collection page. Mine, or someone's whose profile I can see. */
create or replace function public.season_coins_of(profile_handle text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  them uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  them := case when profile_handle is null then uid else (public.ids_of(array[profile_handle]))[1] end;
  if them is null or not public.can_name(uid, them) or public.blocked_between(uid, them) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'value', value, 'title', title, 'tier', tier, 'season', season, 'won_at', won_at) order by won_at desc, id desc) from public.season_coins where user_id = them), '[]'::jsonb);
end $$;
revoke execute on function public.season_coins_of(text) from public, anon;
grant execute on function public.season_coins_of(text) to authenticated;

create or replace function public.season_message(note text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case note
    when 'season_won' then case when s.county_rank <= 10 then jsonb_build_object('title', 'You won a Trophy Coin', 'body', (public.season_view(s.season) ->> 'name') || case when s.shop_coins > 0 then ', and ' || s.shop_coins || ' Shop Coins.' else '.' end, 'url', '/season-won')
                                else jsonb_build_object('title', 'You won ' || s.shop_coins || ' Shop Coins', 'body', 'You finished ' || public.ordinal(s.app_rank) || ' on PadelHunt.', 'url', '/season-won') end
    when 'season_over' then jsonb_build_object('title', 'The Season''s over', 'body', 'See how you did. A new one has started.', 'url', '/season-won') end
    from public.season_results s where s.user_id = player and s.season = (extra ->> 'season')::date;
$$;
revoke execute on function public.season_message(text, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Crew XP and Levels
-- ---------------------------------------------------------------------------
create or replace function public.give_crew_xp(target_crew bigint, why text, what_for text, how_much integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  before integer;
  after_level integer;
  m record;
begin
  if target_crew is null or coalesce(how_much, 0) <= 0 then return 0; end if;
  before := public.crew_level_no(target_crew);
  insert into public.crew_xp_events (crew_id, amount, reason, ref) values (target_crew, how_much, why, what_for) on conflict do nothing;
  if not found then return 0; end if;
  after_level := public.crew_level_no(target_crew);
  if after_level > before then
    for m in select user_id from public.crew_members where crew_id = target_crew and left_at is null loop
      perform public.add_note(m.user_id, 'crew_level', jsonb_build_object('crew_id', target_crew, 'level', after_level));
    end loop;
  end if;
  return how_much;
end $$;

create or replace function public.crew_level_no(target_crew bigint)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(max(l.level), 1)::int from public.crew_levels l where l.xp <= (select coalesce(sum(amount), 0) from public.crew_xp_events where crew_id = target_crew);
$$;
revoke execute on function public.give_crew_xp(bigint, text, text, integer) from public, anon, authenticated;
revoke execute on function public.crew_level_no(bigint) from public, anon, authenticated;

create or replace function public.crew_level_view(target_crew bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('level', l.level, 'xp', x.xp, 'from', l.xp, 'next_xp', n.xp, 'to_go', n.xp - x.xp, 'next_unlock', n.unlock, 'banner', c.banner,
      'banners', (select coalesce(jsonb_agg(b order by k.level, o), '[]'::jsonb) from public.crew_levels k, unnest(k.banners) with ordinality u(b, o) where k.level <= l.level),
      'earns', jsonb_build_object('quest', public.setting_int('crew.xp_quest', 500), 'rival', public.setting_int('crew.xp_rival', 200), 'new_club', public.setting_int('crew.xp_new_club', 100), 'together', public.setting_int('crew.xp_together', 50)))
    from public.crews c cross join lateral (select coalesce(sum(amount), 0)::int as xp from public.crew_xp_events where crew_id = c.id) x
    join public.crew_levels l on l.level = public.crew_level_no(c.id) left join public.crew_levels n on n.level = l.level + 1 where c.id = target_crew;
$$;
revoke execute on function public.crew_level_view(bigint) from public, anon, authenticated;

create or replace function public.my_crew_level()
returns jsonb language sql stable security definer set search_path = '' as $$ select public.crew_level_view(public.crew_of(auth.uid())) || jsonb_build_object('captain', public.captain_of(public.crew_of(auth.uid())) = auth.uid()) $$;
revoke execute on function public.my_crew_level() from public, anon;
grant execute on function public.my_crew_level() to authenticated;

/** The captain picks a banner colour the Crew has unlocked. */
create or replace function public.set_crew_banner(colour text)
returns text language plpgsql security definer set search_path = '' as $$
declare us bigint := public.crew_of(auth.uid());
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if us is null or public.captain_of(us) is distinct from auth.uid() then return 'not_captain'; end if;
  if not exists (select 1 from public.crew_levels where level <= public.crew_level_no(us) and colour = any (banners)) then return 'locked'; end if;
  update public.crews set banner = colour where id = us;
  return 'saved';
end $$;
revoke execute on function public.set_crew_banner(text) from public, anon;
grant execute on function public.set_crew_banner(text) to authenticated;

/** Two of a Crew at one club on one day: more if the club is new to the Crew. Counted once for the Crew. */
create or replace function public.crew_scan_xp(s public.scans)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  crew bigint;
  together integer;
  known boolean;
begin
  if s.flagged then return 0; end if;
  select m.crew_id into crew from public.crew_members m where m.user_id = s.user_id and s.scanned_at >= m.joined_at and (m.left_at is null or s.scanned_at < m.left_at) order by m.joined_at desc limit 1;
  if crew is null then return 0; end if;
  select count(distinct x.user_id) filter (where x.scan_day = s.scan_day), bool_or(x.scan_day < s.scan_day) into together, known
    from public.crew_members m join public.scans x on x.user_id = m.user_id and x.club_id = s.club_id and not x.flagged and x.scanned_at >= m.joined_at and (m.left_at is null or x.scanned_at < m.left_at)
   where m.crew_id = crew;
  if together < 2 then return 0; end if;
  return public.give_crew_xp(crew, case when known then 'together' else 'new_club' end, 'club:' || s.club_id || ':' || s.scan_day,
                             case when known then public.setting_int('crew.xp_together', 50) else public.setting_int('crew.xp_new_club', 100) end);
end $$;
revoke execute on function public.crew_scan_xp(public.scans) from public, anon, authenticated;

create or replace function public.crew_quest_xp()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.completed_at is not null then perform public.give_crew_xp(new.crew_id, 'quest', 'quest:' || new.quest_id, public.setting_int('crew.xp_quest', 500)); end if;
  return null;
end $$;
create trigger crew_quest_xp after insert or update of completed_at on public.crew_quest_progress for each row execute function public.crew_quest_xp();

/** Playing another Crew pays both once someone scans, or once the score is confirmed at a club with no code. A confirmed match moves match quests. */
create or replace function public.matches_pay()
returns trigger language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  if new.crew_a <> new.crew_b and ((new.scanned_at is not null and new.status in ('on', 'done')) or (new.confirmed_at is not null and not public.match_needs_scan(new))) then
    perform public.give_crew_xp(new.crew_a, 'rival', 'match:' || new.id, public.setting_int('crew.xp_rival', 200));
    perform public.give_crew_xp(new.crew_b, 'rival', 'match:' || new.id, public.setting_int('crew.xp_rival', 200));
  end if;
  if new.confirmed_at is not null and old.confirmed_at is null and exists (select 1 from public.quests q where q.published and q.rule ->> 'count' in ('matches', 'match_clubs', 'match_wins', 'match_same_rival')) then
    for p in select user_id from public.match_players where match_id = new.id and user_id is not null and not guest loop
      perform public.refresh_quest_progress(p);
    end loop;
  end if;
  return null;
end $$;
create trigger matches_pay after update of scanned_at, confirmed_at on public.matches for each row execute function public.matches_pay();

create or replace function public.level_message(extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', 'Your Crew is Level ' || l.level, 'body', coalesce(l.unlock, 'Keep going') || '.', 'url', '/crew-level') from public.crew_levels l where l.level = (extra ->> 'level')::int;
$$;
revoke execute on function public.level_message(jsonb) from public, anon, authenticated;

create or replace function public.calendar_message(kind text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when kind in ('game_match', 'court_free', 'game_court_ask', 'game_court_yes') then public.court_message(kind, player, extra)
              when kind like 'crew_match%' then public.match_message(kind, player, extra)
              when kind = 'crew_level' then public.level_message(extra)
              when kind like 'crew%' then public.crew_game_message(kind, player, extra)
              when kind like 'season%' then public.season_message(kind, player, extra)
              when kind like 'event%' then public.event_message_words(kind, player, extra) end;
$$;

/** The other Crew as a page shows it: name, Level and banner, how many hunters, and up to three of them standing. */
create or replace function public.crew_card(target_crew bigint, viewer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'level', public.crew_level_no(c.id), 'banner', c.banner,
    'hunters', (select count(*)::int from public.crew_members m where m.crew_id = c.id and m.left_at is null),
    -- Where most of them have their home club.
    'town', (select cl.town from public.crew_members m join public.profiles p on p.id = m.user_id join public.clubs cl on cl.id = p.home_club_id
              where m.crew_id = c.id and m.left_at is null and cl.town is not null group by cl.town order by count(*) desc, cl.town limit 1),
    -- Captain and friends first. Someone who keeps their profile private is a hunter with no name to other crews.
    'people', coalesce((select jsonb_agg(jsonb_build_object('handle', x.handle, 'name', x.display_name, 'me', x.id = viewer, 'head_path', x.head_path, 'full_path', x.full_path) order by x.o)
                          from (select p.id, p.handle::text, p.display_name, l.head_path, l.avatar_path as full_path,
                                       row_number() over (order by p.id = viewer desc, p.id = any (public.friend_ids(viewer)) desc, p.id = c.captain desc, m.joined_at) as o
                                  from public.crew_members m join public.profiles p on p.id = m.user_id
                                  left join public.player_looks l on l.user_id = p.id
                                 where m.crew_id = c.id and m.left_at is null
                                   and (public.crew_of(viewer) = c.id or public.board_visible(p.id) or p.id = any (public.friend_ids(viewer)))
                                   and not public.blocked_between(viewer, p.id)
                                 order by o limit 3) x), '[]'::jsonb))
  from public.crews c where c.id = target_crew;
$$;

-- ---------------------------------------------------------------------------
-- What a scan says back
-- ---------------------------------------------------------------------------
create or replace function public.record_scan(club_slug text, scan_code text, lat double precision default null, lng double precision default null, accuracy_m double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  res jsonb := public.record_scan_rewards(club_slug, scan_code, lat, lng, accuracy_m);
  club bigint;
  s public.scans;
  at timestamptz := coalesce(nullif(current_setting('padelhunt.scan_at', true), '')::timestamptz, now());
  e public.club_events;
  m public.matches;
  again boolean := false;
  crew bigint;
begin
  if res ->> 'result' not in ('collected', 'visited', 'already_today') then return res; end if;
  select id into club from public.clubs where slug = club_slug;
  select * into s from public.scans where user_id = uid and club_id = club and scan_day = (at at time zone 'Europe/London')::date and not flagged;
  if res ->> 'result' = 'already_today' then
    -- A second scan the same day still checks in to an event or proves a match. Only from the desk, like any other scan.
    if s.id is null or lat is null or lng is null or accuracy_m is null or accuracy_m > public.setting_int('scan.max_accuracy_m', 150)
       or not exists (select 1 from public.clubs c where c.id = club and extensions.st_dwithin(
             c.location, extensions.st_makepoint(lng, lat)::extensions.geography, public.setting_int('scan.max_distance_m', 300)))
       or public.event_check_in(uid, club, s.id, at) + public.match_check_in(uid, club, at) = 0 then return res; end if;
    again := true;
    perform public.refresh_quest_progress(uid);
    crew := public.crew_of(uid);
    if crew is not null then perform public.refresh_crew_quests(crew, uid, s); end if;
  else
    res := res || jsonb_build_object('crew', public.crew_scan_result(uid, club), 'season', public.season_scan_result(uid, s.id));
  end if;
  select x.* into m from public.matches x join public.match_players p on p.match_id = x.id and p.user_id = uid where x.club_id = club and x.scanned_by = uid and x.updated_at = now() and x.status = 'on' order by x.starts_at limit 1;
  if m.id is null and not again then   -- a mate scanned first, and it's still my match
    select x.* into m from public.matches x join public.match_players p on p.match_id = x.id and p.user_id = uid
     where x.club_id = club and x.status = 'on' and x.scanned_at is not null and abs(extract(epoch from at - x.starts_at)) <= 3600 * public.setting_int('match.scan_hours', 3) order by x.starts_at limit 1;
  end if;
  if m.id is not null then
    crew := public.crew_of(uid);
    res := res || jsonb_build_object('match', jsonb_build_object('id', m.id, 'kind', m.kind, 'again', again, 'level', case when crew in (m.crew_a, m.crew_b) then public.crew_level_no(crew) end,
      'rival', case when m.crew_a <> m.crew_b then (select name from public.crews where id = case when crew = m.crew_a then m.crew_b else m.crew_a end) end,
      'crew_xp', (select amount from public.crew_xp_events where crew_id = crew and ref = 'match:' || m.id),
      'club_xp', (select jsonb_build_object('amount', amount, 'new', reason = 'new_club') from public.crew_xp_events where crew_id = crew and ref = 'club:' || club || ':' || s.scan_day)));
  end if;
  select ev.* into e from public.club_event_scans x join public.club_events ev on ev.id = x.event_id
   where x.user_id = uid and ev.club_id = club and x.created_at = now() order by ev.starts_at desc limit 1;
  if e.id is null then return res; end if;
  return res || jsonb_build_object('event', jsonb_build_object(
    'id', e.id, 'title', e.title, 'again', again, 'club', (select c.name from public.clubs c where c.id = club), 'town', (select c.town from public.clubs c where c.id = club),
    'visits', (select count(*)::int from public.scans v where v.user_id = uid and v.club_id = club and not v.flagged),
    'xp', case when again then 0 else (select coalesce(sum(amount * multiplier), 0) from public.xp_events where user_id = uid and scan_id =
             (select x.scan_id from public.club_event_scans x where x.event_id = e.id and x.user_id = uid)) end,
    'quest', (select jsonb_build_object('slug', q.slug, 'title', q.title, 'progress', p.progress,
                       'goal', coalesce((select min(t) from unnest(q.tier_targets) t where t > p.progress), q.target), 'done', p.completed_at is not null)
                from public.quests q join public.quest_progress p on p.quest_id = q.id and p.user_id = uid
               where q.rule #>> '{scan,event}' in ('any', e.kind) and q.audience = 'player' and p.progress > 0
               order by p.completed_at = now() desc nulls last, q.rule #>> '{scan,event}' = 'any', q.sort_order limit 1)));
end $$;

-- ---------------------------------------------------------------------------
-- Match quests: made in the Quest Builder like any other
-- ---------------------------------------------------------------------------
create or replace function public.quest_rule_ok(r jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(r) = 'object'
    and coalesce(r ->> 'count', 'clubs') in
        ('clubs', 'visits', 'days', 'counties', 'groups', 'streak', 'complete_areas', 'meetups', 'invites', 'swaps', 'together',
         'matches', 'match_clubs', 'match_wins', 'match_same_rival')
    and (r ->> 'match' is null or r ->> 'match' in ('crew', 'rival', 'league'))
    and coalesce(r ->> 'goal', 'target') in ('target', 'all')
    and (r ->> 'per' is null or r ->> 'per' in ('day', 'weekend', 'week', 'month'))
    and (r ->> 'streak_unit' is null or r ->> 'streak_unit' in ('day', 'week', 'month'))
    and (r ->> 'area_kind' is null or r ->> 'area_kind' in ('county', 'city'))
    and (r -> 'groups' is null or jsonb_typeof(r -> 'groups') = 'array')
    and coalesce(jsonb_typeof(r -> 'club'), 'object') = 'object'
    and coalesce(jsonb_typeof(r -> 'scan'), 'object') = 'object'
    and (r #>> '{scan,from_time}' is null or r #>> '{scan,from_time}' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    and (r #>> '{scan,to_time}' is null or r #>> '{scan,to_time}' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    and (r #>> '{club,home}' is null or r #>> '{club,home}' in ('area', 'county', 'neighbours', 'club', 'friend_home_club'))
    and (r #>> '{club,badge}' is null or r #>> '{club,badge}' in ('bronze', 'silver', 'gold'))
    and (r #>> '{club,friend_scanned}' is null or r #>> '{club,friend_scanned}' in ('any', 'before'))
    and (r #>> '{scan,event}' is null or r #>> '{scan,event}' in ('any', 'americano', 'social', 'women', 'beginners', 'coaching', 'tournament', 'open_day'));
$$;

/** Confirmed Crew Matches that move a quest, played while it's live. */
create or replace function public.quest_match_count(player uuid, q public.quests)
returns integer language sql stable security definer set search_path = '' as $$
  with m as (select x.club_id, x.winner = p.side as won, case when p.side = 'a' then x.crew_b else x.crew_a end as them
               from public.match_players p join public.matches x on x.id = p.match_id
              where p.user_id = player and not p.guest and x.status = 'done' and x.confirmed_at is not null
                and (q.rule ->> 'match' is null or x.kind = q.rule ->> 'match')
                and (q.starts_at is null or x.starts_at >= q.starts_at) and (q.ends_at is null or x.starts_at < q.ends_at))
  select case q.rule ->> 'count' when 'matches' then (select count(*)::int from m) when 'match_clubs' then (select count(distinct club_id)::int from m)
              when 'match_wins' then (select count(*)::int from m where won)
              else (select coalesce(max(n), 0)::int from (select count(*) as n from m where won and them is distinct from public.crew_of(player) group by them) b) end;
$$;
revoke execute on function public.quest_match_count(uuid, public.quests) from public, anon, authenticated;

alter function public.quest_progress_for(uuid, public.quests, public.quest_context) rename to quest_progress_from_scans;
create or replace function public.quest_progress_for(target_user uuid, q public.quests, ctx public.quest_context)
returns integer language sql stable security definer set search_path = '' as $$
  select case when q.rule ->> 'count' in ('matches', 'match_clubs', 'match_wins', 'match_same_rival') then public.quest_match_count(target_user, q)
              else public.quest_progress_from_scans(target_user, q, ctx) end;
$$;
revoke execute on function public.quest_progress_for(uuid, public.quests, public.quest_context) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Start from what's already there
-- ---------------------------------------------------------------------------
do $$
declare
  which date := public.season_start((now() at time zone 'Europe/London')::date);
  p record;
begin
  for p in select distinct user_id from public.scans where not flagged and scan_day >= which loop
    perform public.season_rebuild(p.user_id, which);
  end loop;
  perform public.season_group_counties(which);
end $$;
insert into public.crew_xp_events (crew_id, amount, reason, ref)
  select crew_id, public.setting_int('crew.xp_quest', 500), 'quest', 'quest:' || quest_id from public.crew_quest_progress where completed_at is not null on conflict do nothing;

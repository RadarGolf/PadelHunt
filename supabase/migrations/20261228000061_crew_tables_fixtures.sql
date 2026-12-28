-- Scores between crew mates, fixtures between crews, and the two tables they make.
--   * 3 points for a win, 1 for a draw, 0 for a loss. In a crew every player gets the points; between crews every court pays them.
--   * One side enters the score. It counts once the other side agrees, or a day later if nobody objects.
--   * Tables start again every three months. Winning pays no XP and no coins: those only come from scans.
--   * Only the crews in a game can see it. Rivals is your own crew and the crews you've played this season.

insert into public.settings (key, value, description, is_public) values
  ('crew.score_hours', '24', 'Hours before a score counts when nobody has answered', false),
  ('crew.score_days_back', '14', 'How many days ago a crew game can be and still get a score', false),
  ('crew.max_open_fixtures', '10', 'Most fixtures one crew can have open at once', false)
on conflict (key) do nothing;

/** The first day of the three-month season a day falls in: January, April, July or October. */
create or replace function public.season_start(day date)
returns date language sql immutable set search_path = '' as $$ select date_trunc('quarter', day::timestamp)::date $$;

create or replace function public.season_view(starts date)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('starts', starts, 'ends', (starts + interval '3 months')::date - 1,
    'name', to_char(starts, 'FMMonth') || ' to ' || to_char(starts + interval '2 months', 'FMMonth'),
    'last_day', (starts + interval '3 months')::date - 1 = (now() at time zone 'Europe/London')::date);
$$;

-- ---------------------------------------------------------------------------
-- Games inside a crew
-- ---------------------------------------------------------------------------
create table public.crew_matches (
  id bigint generated always as identity primary key,
  crew_id bigint not null references public.crews (id) on delete cascade,
  club_id bigint not null references public.clubs (id) on delete cascade,
  played_on date not null,
  -- Two pairs. Someone who deletes their account leaves a gap, and the others keep their points.
  a1 uuid references auth.users (id) on delete set null,
  a2 uuid references auth.users (id) on delete set null,
  b1 uuid references auth.users (id) on delete set null,
  b2 uuid references auth.users (id) on delete set null,
  sets jsonb not null check (jsonb_typeof(sets) = 'array' and jsonb_array_length(sets) between 1 and 3),
  finished boolean not null default true,
  winner text not null check (winner in ('a', 'b', 'draw')),
  added_by uuid references auth.users (id) on delete set null,
  -- Which pair has yet to agree.
  waiting_on text not null default 'b' check (waiting_on in ('a', 'b')),
  scored_at timestamptz not null default now(),
  agreed_at timestamptz,
  created_at timestamptz not null default now()
);
create index crew_matches_crew_idx on public.crew_matches (crew_id, played_on desc);
create trigger audit_crew_matches after insert or update or delete on public.crew_matches
  for each row execute function public.write_audit();

-- Who has already seen the end of which season.
create table public.crew_seasons_seen (
  user_id uuid not null references auth.users (id) on delete cascade,
  season date not null,
  primary key (user_id, season)
);

alter table public.crew_matches enable row level security;
alter table public.crew_seasons_seen enable row level security;
revoke all on public.crew_matches, public.crew_seasons_seen from anon, authenticated;

/** Does this score count yet? */
create or replace function public.score_counts(scored timestamptz, agreed timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select agreed is not null or (scored is not null and scored <= now() - make_interval(hours => public.setting_int('crew.score_hours', 24)));
$$;
revoke execute on function public.score_counts(timestamptz, timestamptz) from public, anon, authenticated;

/**
 * Who won, from the games in each set: more sets wins and level sets is a draw. When time ran out, a last set
 * nobody had finished doesn't count. Null when the sets make no sense.
 */
create or replace function public.sets_winner(sets jsonb, finished boolean)
returns text language plpgsql immutable set search_path = '' as $$
declare
  s jsonb;
  a integer;
  b integer;
  x integer := 0;
  y integer := 0;
  i integer := 0;
  n integer;
begin
  if sets is null or jsonb_typeof(sets) <> 'array' then return null; end if;
  n := jsonb_array_length(sets);
  if n not between 1 and 3 then return null; end if;
  for s in select v from jsonb_array_elements(sets) v loop
    i := i + 1;
    if jsonb_typeof(s) <> 'array' or jsonb_array_length(s) <> 2 or (s ->> 0) !~ '^\d{1,2}$' or (s ->> 1) !~ '^\d{1,2}$' then return null; end if;
    a := (s ->> 0)::int;
    b := (s ->> 1)::int;
    if a > 20 or b > 20 then return null; end if;
    if not finished and i = n and not (greatest(a, b) >= 6 and (abs(a - b) >= 2 or greatest(a, b) = 7)) then continue; end if;
    x := x + (a > b)::int;
    y := y + (b > a)::int;
  end loop;
  return case when x > y then 'a' when y > x then 'b' else 'draw' end;
end $$;

/** One score as a member of the crew sees it, with their own side first. */
create or replace function public.crew_match_view(target_match bigint, viewer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', m.id, 'day', m.played_on, 'club', jsonb_build_object('slug', c.slug, 'name', c.name),
    'us', public.faces(case when flip then array[m.b1, m.b2] else array[m.a1, m.a2] end, viewer),
    'them', public.faces(case when flip then array[m.a1, m.a2] else array[m.b1, m.b2] end, viewer),
    'sets', case when flip then (select jsonb_agg(jsonb_build_array(s -> 1, s -> 0) order by o) from jsonb_array_elements(m.sets) with ordinality t(s, o)) else m.sets end,
    'finished', m.finished,
    'result', case when m.winner = 'draw' then 'draw' when (m.winner = 'b') = flip then 'won' else 'lost' end,
    'added_by', (select p.handle::text from public.profiles p where p.id = m.added_by),
    'mine', m.added_by = viewer,
    'counts', public.score_counts(m.scored_at, m.agreed_at),
    'my_turn', not public.score_counts(m.scored_at, m.agreed_at)
               and viewer = any (case m.waiting_on when 'a' then array[m.a1, m.a2] else array[m.b1, m.b2] end))
  from public.crew_matches m join public.clubs c on c.id = m.club_id
  cross join lateral (select coalesce(viewer in (m.b1, m.b2), false) as flip) f
  where m.id = target_match;
$$;
revoke execute on function public.crew_match_view(bigint, uuid) from public, anon, authenticated;

/** The table inside a crew for one season: its members now, and the points they won for this crew. */
create or replace function public.crew_standings(target_crew bigint, season date)
returns table (user_id uuid, w integer, d integer, l integer, pts integer, rnk integer)
language sql stable security definer set search_path = '' as $$
  with counted as (
    select x.who, case when m.winner = 'draw' then 'd' when m.winner = x.side then 'w' else 'l' end as r
      from public.crew_matches m
      cross join lateral (values (m.a1, 'a'), (m.a2, 'a'), (m.b1, 'b'), (m.b2, 'b')) x(who, side)
     where m.crew_id = target_crew and public.season_start(m.played_on) = season and public.score_counts(m.scored_at, m.agreed_at)
  ), t as (
    select cm.user_id, count(*) filter (where c.r = 'w')::int as w, count(*) filter (where c.r = 'd')::int as d,
           count(*) filter (where c.r = 'l')::int as l
      from public.crew_members cm left join counted c on c.who = cm.user_id
     where cm.crew_id = target_crew and cm.left_at is null group by cm.user_id
  )
  select t.user_id, t.w, t.d, t.l, t.w * 3 + t.d, rank() over (order by t.w * 3 + t.d desc, t.w desc, t.l)::int from t;
$$;
revoke execute on function public.crew_standings(bigint, date) from public, anon, authenticated;

create or replace function public.crew_rows(target_crew bigint, season date, viewer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'me', p.id = viewer, 'head_path', l.head_path,
                                               'full_path', l.avatar_path, 'rank', s.rnk, 'w', s.w, 'd', s.d, 'l', s.l, 'pts', s.pts)
                            order by s.rnk, p.handle), '[]'::jsonb)
    from public.crew_standings(target_crew, season) s join public.profiles p on p.id = s.user_id
    left join public.player_looks l on l.user_id = p.id;
$$;
revoke execute on function public.crew_rows(bigint, date, uuid) from public, anon, authenticated;

/** The crew table, scores waiting for an answer, and last season until I've seen it end. */
create or replace function public.crew_table()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  mine bigint;
  today date := (now() at time zone 'Europe/London')::date;
  season date := public.season_start((now() at time zone 'Europe/London')::date);
  before date := public.season_start(public.season_start((now() at time zone 'Europe/London')::date) - 1);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  mine := public.crew_of(uid);
  if mine is null then return null; end if;
  return jsonb_build_object(
    'crew', (select name from public.crews where id = mine),
    'season', public.season_view(season),
    'played', (select count(*)::int from public.crew_matches where crew_id = mine and public.season_start(played_on) = season
                 and public.score_counts(scored_at, agreed_at)),
    'rows', public.crew_rows(mine, season, uid),
    'to_answer', coalesce((select jsonb_agg(v order by v ->> 'day') from public.crew_matches m
                             cross join lateral public.crew_match_view(m.id, uid) v
                            where m.crew_id = mine and m.agreed_at is null and (v ->> 'my_turn')::boolean), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(public.crew_match_view(x.id, uid) order by x.played_on desc, x.id desc) from (
                          select id, played_on from public.crew_matches where crew_id = mine and public.season_start(played_on) = season
                           order by played_on desc, id desc limit 20) x), '[]'::jsonb),
    -- The last game I played with crew mates and haven't scored, to save typing it in.
    'last_game', (
      select jsonb_build_object('day', (g.starts_at at time zone 'Europe/London')::date, 'slug', c.slug, 'club', c.name,
                                'players', public.faces(array_agg(gp.user_id), uid))
        from public.games g join public.clubs c on c.id = g.club_id
        join public.game_players gp on gp.game_id = g.id and gp.status = 'in'
        join public.crew_members cm on cm.user_id = gp.user_id and cm.crew_id = mine and cm.left_at is null
       where g.cancelled_at is null and g.starts_at < now() and g.starts_at > now() - make_interval(days => public.setting_int('crew.score_days_back', 14))
         and not exists (select 1 from public.crew_matches m where m.crew_id = mine and m.club_id = g.club_id
                            and m.played_on = (g.starts_at at time zone 'Europe/London')::date and uid in (m.a1, m.a2, m.b1, m.b2))
       group by g.id, c.slug, c.name having bool_or(gp.user_id = uid) and count(*) >= 2
       order by g.starts_at desc limit 1),
    'ended', case when not exists (select 1 from public.crew_seasons_seen where user_id = uid and crew_seasons_seen.season = before)
                   and exists (select 1 from public.crew_matches where crew_id = mine and public.season_start(played_on) = before
                                 and public.score_counts(scored_at, agreed_at))
                  then public.season_view(before) || jsonb_build_object('rows', public.crew_rows(mine, before, uid)) end);
end $$;
revoke execute on function public.crew_table() from public, anon;
grant execute on function public.crew_table() to authenticated;

/** "Start the new one": don't show me the end of last season again. */
create or replace function public.season_seen()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  insert into public.crew_seasons_seen (user_id, season)
  values (auth.uid(), public.season_start(public.season_start((now() at time zone 'Europe/London')::date) - 1)) on conflict do nothing;
end $$;
revoke execute on function public.season_seen() from public, anon;
grant execute on function public.season_seen() to authenticated;

/** Adds a score. `sets` is [[ours, theirs], ...]. Answers 'sent', or why not. */
create or replace function public.add_crew_score(club_slug text, day date, partner text, against text[], sets jsonb, finished boolean default true)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  mine bigint;
  club bigint;
  mate uuid;
  them uuid[];
  who_won text;
  new_id bigint;
  t uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  mine := public.crew_of(uid);
  if mine is null then return 'no_crew'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then return 'held'; end if;
  select id into club from public.clubs c where c.slug = club_slug and public.club_is_listed(c.status);
  if club is null then return 'no_club'; end if;
  if day is null or day > (now() at time zone 'Europe/London')::date
     or day < (now() at time zone 'Europe/London')::date - public.setting_int('crew.score_days_back', 14) then return 'day'; end if;
  select p.id into mate from public.profiles p where p.handle = partner::extensions.citext and p.id <> uid and public.crew_of(p.id) = mine;
  select array_agg(p.id order by p.handle) into them from public.profiles p
   where p.handle = any (against::extensions.citext[]) and p.id not in (uid, coalesce(mate, uid)) and public.crew_of(p.id) = mine;
  if mate is null or coalesce(cardinality(them), 0) <> 2 then return 'players'; end if;
  who_won := public.sets_winner(sets, coalesce(finished, true));
  if who_won is null then return 'score'; end if;
  if (select count(*) from public.crew_matches m where m.added_by = uid and m.created_at > now() - interval '1 day') >= 12 then return 'too_many'; end if;
  insert into public.crew_matches (crew_id, club_id, played_on, a1, a2, b1, b2, sets, finished, winner, added_by)
  values (mine, club, day, uid, mate, them[1], them[2], sets, coalesce(finished, true), who_won, uid) returning id into new_id;
  foreach t in array them loop
    perform public.add_note(t, 'crew_score', jsonb_build_object('match_id', new_id, 'by', uid));
  end loop;
  return 'sent';
end $$;
revoke execute on function public.add_crew_score(text, date, text, text[], jsonb, boolean) from public, anon;
grant execute on function public.add_crew_score(text, date, text, text[], jsonb, boolean) to authenticated;

/**
 * The other pair agrees a score, or sends back the right one with `sets` as [[ours, theirs], ...].
 * A corrected score goes back to the first pair and gets its own day. Answers 'agreed', 'sent', 'score' or 'not_yours'.
 */
create or replace function public.answer_crew_score(match bigint, sets jsonb default null, finished boolean default true)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.crew_matches;
  side text;
  who_won text;
  stored jsonb := sets;
  t uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.crew_matches where id = match for update;
  if m.id is null or public.crew_of(uid) is distinct from m.crew_id then return 'not_yours'; end if;
  side := case when uid in (m.a1, m.a2) then 'a' when uid in (m.b1, m.b2) then 'b' end;
  if side is distinct from m.waiting_on or public.score_counts(m.scored_at, m.agreed_at) then return 'not_yours'; end if;
  if sets is null then
    update public.crew_matches set agreed_at = now() where id = m.id;
    return 'agreed';
  end if;
  if public.sets_winner(sets, coalesce(finished, true)) is null then return 'score'; end if;
  if side = 'b' then
    select jsonb_agg(jsonb_build_array(s -> 1, s -> 0) order by o) into stored from jsonb_array_elements(sets) with ordinality x(s, o);
  end if;
  who_won := public.sets_winner(stored, coalesce(finished, true));
  update public.crew_matches cm set sets = stored, finished = coalesce(answer_crew_score.finished, true), winner = who_won, added_by = uid,
         waiting_on = case side when 'a' then 'b' else 'a' end, scored_at = now() where cm.id = m.id;
  foreach t in array case side when 'a' then array[m.b1, m.b2] else array[m.a1, m.a2] end loop
    perform public.add_note(t, 'crew_score_fixed', jsonb_build_object('match_id', m.id, 'by', uid));
  end loop;
  return 'sent';
end $$;
revoke execute on function public.answer_crew_score(bigint, jsonb, boolean) from public, anon;
grant execute on function public.answer_crew_score(bigint, jsonb, boolean) to authenticated;

/** Whoever added a score can take it back until it counts. */
create or replace function public.drop_crew_score(match bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  delete from public.crew_matches where id = match and added_by = auth.uid() and not public.score_counts(scored_at, agreed_at);
  return found;
end $$;
revoke execute on function public.drop_crew_score(bigint) from public, anon;
grant execute on function public.drop_crew_score(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Fixtures between crews
-- ---------------------------------------------------------------------------
-- If a crew closes, its fixtures go with it.
create table public.crew_fixtures (
  id uuid primary key default gen_random_uuid(),
  from_crew bigint not null references public.crews (id) on delete cascade,
  to_crew bigint not null references public.crews (id) on delete cascade,
  two_dates boolean not null default true,
  courts smallint not null default 1 check (courts between 1 and 4),
  status text not null default 'asked' check (status in ('asked', 'on', 'declined', 'off')),
  -- The crew whose captain has to answer.
  turn bigint references public.crews (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_crew <> to_crew)
);
create index crew_fixtures_from_idx on public.crew_fixtures (from_crew, status);
create index crew_fixtures_to_idx on public.crew_fixtures (to_crew, status);
create trigger crew_fixtures_updated_at before update on public.crew_fixtures
  for each row execute function public.set_updated_at();

create table public.crew_fixture_dates (
  id bigint generated always as identity primary key,
  fixture_id uuid not null references public.crew_fixtures (id) on delete cascade,
  home_crew bigint not null references public.crews (id) on delete cascade,
  -- Empty until the home side picks: the crew that's challenged chooses its own home date.
  club_id bigint references public.clubs (id) on delete set null,
  starts_at timestamptz,
  -- One entry for each court: {"home": 3|1|0, "home_pair": [ids], "away_pair": [ids]}
  score jsonb,
  scored_by bigint references public.crews (id) on delete set null,
  scored_at timestamptz,
  agreed_at timestamptz,
  reminded_at timestamptz,
  unique (fixture_id, home_crew)
);
create index crew_fixture_dates_when_idx on public.crew_fixture_dates (starts_at);

create table public.crew_fixture_players (
  date_id bigint not null references public.crew_fixture_dates (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  crew_id bigint not null references public.crews (id) on delete cascade,
  coming boolean not null,
  created_at timestamptz not null default now(),
  primary key (date_id, user_id)
);
create index crew_fixture_players_user_idx on public.crew_fixture_players (user_id);

alter table public.crew_fixtures enable row level security;
alter table public.crew_fixture_dates enable row level security;
alter table public.crew_fixture_players enable row level security;
revoke all on public.crew_fixtures, public.crew_fixture_dates, public.crew_fixture_players from anon, authenticated;
create trigger audit_crew_fixtures after insert or update or delete on public.crew_fixtures
  for each row execute function public.write_audit();

create or replace function public.captain_of(target_crew bigint)
returns uuid language sql stable security definer set search_path = '' as $$ select captain from public.crews where id = target_crew $$;
revoke execute on function public.captain_of(bigint) from public, anon, authenticated;

/** Points for each side on one date, or nulls before there's a score. */
create or replace function public.date_points(score jsonb, out home integer, out away integer)
language sql immutable set search_path = '' as $$
  select sum((x ->> 'home')::int)::int, sum(case (x ->> 'home')::int when 3 then 0 when 1 then 1 else 3 end)::int
    from jsonb_array_elements(score) x;
$$;

/** The other crew as a fixture shows it: its name, how many hunters, and up to three of them standing. */
create or replace function public.crew_card(target_crew bigint, viewer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name,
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
revoke execute on function public.crew_card(bigint, uuid) from public, anon, authenticated;

/** One fixture from my crew's side. Null when it isn't my crew's. */
create or replace function public.fixture_view(target_fixture uuid, viewer uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  f public.crew_fixtures;
  us bigint := public.crew_of(viewer);
  them bigint;
  dates jsonb;
begin
  select * into f from public.crew_fixtures where id = target_fixture;
  if f.id is null or us is null or us not in (f.from_crew, f.to_crew) then return null; end if;
  them := case when us = f.from_crew then f.to_crew else f.from_crew end;
  select jsonb_agg(jsonb_build_object(
           'id', d.id, 'home', d.home_crew = us, 'starts_at', d.starts_at,
           'club', case when c.id is not null then jsonb_build_object('slug', c.slug, 'name', c.name, 'town', c.town, 'booking_url', c.booking_url,
                     'new', not exists (select 1 from public.scans s where s.user_id = viewer and s.club_id = c.id and not s.flagged)) end,
           'players', public.faces((select coalesce(array_agg(p.user_id order by p.created_at), '{}') from public.crew_fixture_players p
                                      where p.date_id = d.id and p.crew_id = us and p.coming), viewer),
           'coming', (select p.coming from public.crew_fixture_players p where p.date_id = d.id and p.user_id = viewer),
           'free', (select count(distinct x.user_id)::int from public.free_between((select array_agg(m.user_id) from public.crew_members m where m.crew_id = us and m.left_at is null),
                       (d.starts_at at time zone 'Europe/London')::date, (d.starts_at at time zone 'Europe/London')::date) x
                     where x.part = public.day_part(d.starts_at)),
           'score', (select jsonb_agg(jsonb_build_object(
                       'us', case when d.home_crew = us then (x ->> 'home')::int else case (x ->> 'home')::int when 3 then 0 when 1 then 1 else 3 end end,
                       'pair', public.faces(array(select jsonb_array_elements_text(coalesce(x -> case when d.home_crew = us then 'home_pair' else 'away_pair' end, '[]'::jsonb))::uuid), viewer))
                       order by o) from jsonb_array_elements(d.score) with ordinality t(x, o)),
           'points', case when d.score is not null then (select case when d.home_crew = us then jsonb_build_array(home, away) else jsonb_build_array(away, home) end
                                                            from public.date_points(d.score)) end,
           'counts', public.score_counts(d.scored_at, d.agreed_at),
           'agreed', d.agreed_at is not null,
           'we_answer', d.score is not null and not public.score_counts(d.scored_at, d.agreed_at) and d.scored_by is distinct from us)
         order by d.starts_at nulls last, d.id) into dates
    from public.crew_fixture_dates d left join public.clubs c on c.id = d.club_id where d.fixture_id = f.id;
  return jsonb_build_object('id', f.id, 'status', f.status, 'two_dates', f.two_dates, 'courts', f.courts, 'asked_at', f.created_at,
    'we_asked', f.from_crew = us, 'our_turn', f.status = 'asked' and f.turn = us,
    'captain', public.captain_of(us) = viewer,
    -- Has either side changed the dates since the first challenge?
    'dates_changed', f.status = 'asked' and f.turn = f.from_crew,
    'us', public.crew_card(us, viewer), 'them', public.crew_card(them, viewer),
    'both_free', (select count(*)::int from public.crew_members m where m.crew_id = us and m.left_at is null
                    and not exists (select 1 from public.crew_fixture_dates d where d.fixture_id = f.id and d.starts_at is not null
                         and not exists (select 1 from public.free_between(array[m.user_id], (d.starts_at at time zone 'Europe/London')::date, (d.starts_at at time zone 'Europe/London')::date) x
                                          where x.part = public.day_part(d.starts_at)))),
    'dates', dates);
end $$;
revoke execute on function public.fixture_view(uuid, uuid) from public, anon, authenticated;

create or replace function public.crew_fixture(fixture uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null then public.fixture_view(fixture, auth.uid()) end;
$$;
revoke execute on function public.crew_fixture(uuid) from public, anon;
grant execute on function public.crew_fixture(uuid) to authenticated;

/** Every fixture my crew has: ones asked (unless the date's gone), coming up, and played this season or last. */
create or replace function public.my_fixtures()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  return jsonb_build_object(
    'crew', us, 'captain', public.captain_of(us) = uid,
    'fixtures', coalesce((
      select jsonb_agg(public.fixture_view(x.id, uid) order by x.soonest nulls last) from (
        select f.id, min(d.starts_at) as soonest from public.crew_fixtures f join public.crew_fixture_dates d on d.fixture_id = f.id
         where us in (f.from_crew, f.to_crew) and f.status in ('asked', 'on')
         group by f.id
        having (f.status = 'asked' and min(d.starts_at) > now()) or (f.status = 'on' and max(d.starts_at) > now() - interval '190 days')
         order by max(d.starts_at) desc limit 60) x), '[]'::jsonb));
end $$;
revoke execute on function public.my_fixtures() from public, anon;
grant execute on function public.my_fixtures() to authenticated;

/** Crews I could challenge: ones a friend is in, and ones we've played before. */
create or replace function public.crews_to_challenge()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(public.crew_card(x.id, uid) order by x.friends desc, x.id) from (
    select c.id, count(m.user_id) filter (where m.user_id = any (public.friend_ids(uid))) as friends
      from public.crews c join public.crew_members m on m.crew_id = c.id and m.left_at is null
     where c.id <> us and c.captain is not null and not public.blocked_between(uid, c.captain)
     group by c.id
    having bool_or(m.user_id = any (public.friend_ids(uid)))
        or exists (select 1 from public.crew_fixtures f where f.status = 'on' and us in (f.from_crew, f.to_crew) and c.id in (f.from_crew, f.to_crew))
     order by friends desc, c.id limit 30) x), '[]'::jsonb);
end $$;
revoke execute on function public.crews_to_challenge() from public, anon;
grant execute on function public.crews_to_challenge() to authenticated;

/** What's wrong with a fixture's date, or null. */
create or replace function public.fixture_date_problem(club bigint, starts timestamptz)
returns text language sql stable set search_path = '' as $$
  select case when club is null then 'no_club' when starts is null or starts < now() then 'past' when starts > now() + interval '6 months' then 'too_far' end;
$$;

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
  if not exists (select 1 from jsonb_array_elements(public.crews_to_challenge()) x where (x ->> 'id')::bigint = crew) then
    return jsonb_build_object('result', 'no_crew');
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

/**
 * The captain whose turn it is answers: 'accept', 'decline' or 'dates'.
 * `club_slug` and `starts` are our own home date (needed for a home and away). `other_starts` suggests a new time for
 * the other side's date, and `dates` sends both back for them to answer.
 */
create or replace function public.answer_challenge(fixture uuid, answer text, club_slug text default null, starts timestamptz default null,
                                                   other_starts timestamptz default null)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
  them bigint;
  f public.crew_fixtures;
  ours public.crew_fixture_dates;
  club bigint;
  problem text;
  m record;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if answer is null or answer not in ('accept', 'decline', 'dates') then raise exception 'Unknown answer' using errcode = 'P0001'; end if;
  us := public.crew_of(uid);
  select * into f from public.crew_fixtures where id = fixture and status = 'asked' and turn = us for update;
  if f.id is null then return 'not_yours'; end if;
  if public.captain_of(us) is distinct from uid then return 'not_captain'; end if;
  them := case when f.from_crew = us then f.to_crew else f.from_crew end;
  if answer = 'decline' then
    update public.crew_fixtures set status = 'declined', turn = null where id = f.id;
    perform public.add_note(public.captain_of(them), 'crew_challenge_no', jsonb_build_object('fixture_id', f.id, 'crew_id', us));
    return 'declined';
  end if;
  select * into ours from public.crew_fixture_dates d where d.fixture_id = f.id and d.home_crew = us;
  if ours.id is not null and (club_slug is not null or starts is not null or ours.starts_at is null) then
    select id into club from public.clubs c where c.slug = club_slug and public.club_is_listed(c.status);
    club := coalesce(club, case when club_slug is null then ours.club_id end);
    problem := public.fixture_date_problem(club, coalesce(starts, ours.starts_at));
    if problem is not null then return problem; end if;
    update public.crew_fixture_dates d set club_id = club, starts_at = coalesce(answer_challenge.starts, d.starts_at) where d.id = ours.id;
  end if;
  if answer = 'dates' then
    if other_starts is not null then
      if other_starts < now() then return 'past'; end if;
      update public.crew_fixture_dates d set starts_at = other_starts where d.fixture_id = f.id and d.home_crew = them;
    end if;
    update public.crew_fixtures set turn = them where id = f.id;
    perform public.add_note(public.captain_of(them), 'crew_challenge_dates', jsonb_build_object('fixture_id', f.id, 'crew_id', us));
    return 'sent';
  end if;
  if exists (select 1 from public.crew_fixture_dates d where d.fixture_id = f.id and (d.starts_at is null or d.starts_at < now())) then return 'past'; end if;
  update public.crew_fixtures set status = 'on', turn = null where id = f.id;
  -- Both captains are in to begin with, and everyone else hears it's on.
  insert into public.crew_fixture_players (date_id, user_id, crew_id, coming)
    select d.id, c.captain, c.id, true from public.crew_fixture_dates d join public.crews c on c.id in (us, them)
     where d.fixture_id = f.id and c.captain is not null on conflict do nothing;
  for m in select user_id, crew_id from public.crew_members where crew_id in (us, them) and left_at is null and user_id <> uid loop
    perform public.add_note(m.user_id, 'crew_challenge_yes', jsonb_build_object('fixture_id', f.id, 'crew_id', case when m.crew_id = us then them else us end));
  end loop;
  return 'on';
end $$;
revoke execute on function public.answer_challenge(uuid, text, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.answer_challenge(uuid, text, text, timestamptz, timestamptz) to authenticated;

/** Either captain takes back a challenge, or calls off a fixture with no score yet. Answers 'off' or 'not_yours'. */
create or replace function public.cancel_fixture(fixture uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
  f public.crew_fixtures;
  who uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  select * into f from public.crew_fixtures where id = fixture and us in (from_crew, to_crew) and status in ('asked', 'on') for update;
  if f.id is null or public.captain_of(us) is distinct from uid then return 'not_yours'; end if;
  -- Once one date has a score, only the dates still to play go.
  if exists (select 1 from public.crew_fixture_dates where fixture_id = f.id and score is not null) then
    if not exists (select 1 from public.crew_fixture_dates where fixture_id = f.id and score is null) then return 'not_yours'; end if;
  end if;
  for who in select public.captain_of(case when us = f.from_crew then f.to_crew else f.from_crew end)
             union select p.user_id from public.crew_fixture_players p join public.crew_fixture_dates d on d.id = p.date_id
                    where d.fixture_id = f.id and p.coming and d.score is null loop
    if who <> uid then perform public.add_note(who, 'crew_fixture_off', jsonb_build_object('fixture_id', f.id, 'crew_id', us)); end if;
  end loop;
  if exists (select 1 from public.crew_fixture_dates where fixture_id = f.id and score is not null) then
    delete from public.crew_fixture_dates where fixture_id = f.id and score is null;
  else
    update public.crew_fixtures set status = 'off', turn = null where id = f.id;
  end if;
  return 'off';
end $$;
revoke execute on function public.cancel_fixture(uuid) from public, anon;
grant execute on function public.cancel_fixture(uuid) to authenticated;

/** I'm in, or I can't make it. Answers 'in', 'out', 'full' or 'not_yours'. */
create or replace function public.join_fixture(date_id bigint, coming boolean)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
  f record;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  select fx.id, fx.courts, d.starts_at into f from public.crew_fixture_dates d join public.crew_fixtures fx on fx.id = d.fixture_id
   where d.id = date_id and fx.status = 'on' and us in (fx.from_crew, fx.to_crew) and d.score is null for update of d;
  if f.id is null then return 'not_yours'; end if;
  if coming and (select count(*) from public.crew_fixture_players p where p.date_id = join_fixture.date_id and p.crew_id = us and p.coming and p.user_id <> uid)
                >= f.courts * 2 then return 'full'; end if;
  insert into public.crew_fixture_players as p (date_id, user_id, crew_id, coming) values (date_id, uid, us, coming)
  on conflict on constraint crew_fixture_players_pkey do update set coming = excluded.coming, crew_id = excluded.crew_id;
  return case when coming then 'in' else 'out' end;
end $$;
revoke execute on function public.join_fixture(bigint, boolean) from public, anon;
grant execute on function public.join_fixture(bigint, boolean) to authenticated;

/** "Ask crew": tells crew mates who haven't answered that there's room, once a day at most. Returns how many. */
create or replace function public.ask_crew_to_fixture(date_id bigint)
returns integer language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
  m record;
  n integer := 0;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if not exists (select 1 from public.crew_fixture_dates d join public.crew_fixtures f on f.id = d.fixture_id
                  where d.id = date_id and f.status = 'on' and us in (f.from_crew, f.to_crew) and d.score is null and d.starts_at > now()) then return 0; end if;
  for m in select cm.user_id from public.crew_members cm where cm.crew_id = us and cm.left_at is null and cm.user_id <> uid
              and not exists (select 1 from public.crew_fixture_players p where p.date_id = ask_crew_to_fixture.date_id and p.user_id = cm.user_id)
              and not exists (select 1 from public.player_notifications n where n.user_id = cm.user_id and n.kind = 'crew_fixture_ask'
                                and n.extra ->> 'date_id' = ask_crew_to_fixture.date_id::text and n.created_at > now() - interval '1 day') loop
    perform public.add_note(m.user_id, 'crew_fixture_ask', jsonb_build_object('date_id', date_id, 'by', uid));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.ask_crew_to_fixture(bigint) from public, anon;
grant execute on function public.ask_crew_to_fixture(bigint) to authenticated;

/**
 * A captain adds the score for a date, or sends back a corrected one: one {"us": 3|1|0, "pair": ["handle", ...]} for each court.
 * With no score, agrees the one the other captain sent. Answers 'sent', 'agreed' or why not.
 */
create or replace function public.score_fixture(date_id bigint, courts jsonb default null)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
  them bigint;
  f record;
  home boolean;
  built jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  select fx.id, fx.courts as n, fx.from_crew, fx.to_crew, d.home_crew, d.starts_at, d.score, d.scored_by, d.scored_at, d.agreed_at into f
    from public.crew_fixture_dates d join public.crew_fixtures fx on fx.id = d.fixture_id
   where d.id = date_id and fx.status = 'on' and us in (fx.from_crew, fx.to_crew) for update of d;
  if f.id is null then return 'not_yours'; end if;
  if public.captain_of(us) is distinct from uid then return 'not_captain'; end if;
  if f.starts_at > now() then return 'too_soon'; end if;
  if public.score_counts(f.scored_at, f.agreed_at) then return 'counted'; end if;
  them := case when f.from_crew = us then f.to_crew else f.from_crew end;
  if courts is null then
    if f.score is null or f.scored_by = us then return 'not_yours'; end if;
    update public.crew_fixture_dates d set agreed_at = now() where d.id = date_id;
    return 'agreed';
  end if;
  if jsonb_typeof(courts) <> 'array' or jsonb_array_length(courts) <> f.n
     or exists (select 1 from jsonb_array_elements(courts) x where x ->> 'us' is null or x ->> 'us' not in ('0', '1', '3')) then return 'score'; end if;
  home := f.home_crew = us;
  select jsonb_agg(jsonb_build_object(
           'home', case when home then (x ->> 'us')::int else case x ->> 'us' when '3' then 0 when '1' then 1 else 3 end end,
           case when home then 'home_pair' else 'away_pair' end,
           (select coalesce(jsonb_agg(p.id), '[]'::jsonb) from public.profiles p
             where p.handle = any (array(select jsonb_array_elements_text(coalesce(x -> 'pair', '[]'::jsonb)))::extensions.citext[])
               and public.crew_of(p.id) = us),
           -- Keep the pairs the other captain named.
           case when home then 'away_pair' else 'home_pair' end,
           coalesce(f.score -> (o - 1)::int -> case when home then 'away_pair' else 'home_pair' end, '[]'::jsonb)) order by o) into built
    from jsonb_array_elements(courts) with ordinality t(x, o);
  update public.crew_fixture_dates d set score = built, scored_by = us, scored_at = now(), agreed_at = null where d.id = date_id;
  perform public.add_note(public.captain_of(them), 'crew_fixture_score', jsonb_build_object('fixture_id', f.id, 'crew_id', us));
  return 'sent';
end $$;
revoke execute on function public.score_fixture(bigint, jsonb) from public, anon;
grant execute on function public.score_fixture(bigint, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Rivals
-- ---------------------------------------------------------------------------

/** Courts played between two crews that count this season, one row for each court, from each side. */
create or replace function public.season_courts(season date, crews bigint[])
returns table (crew bigint, against bigint, pts integer)
language sql stable security definer set search_path = '' as $$
  select s.crew, s.against, s.pts
    from public.crew_fixture_dates d join public.crew_fixtures f on f.id = d.fixture_id
    cross join lateral jsonb_array_elements(d.score) x
    cross join lateral (select case when d.home_crew = f.from_crew then f.to_crew else f.from_crew end as away_crew, (x ->> 'home')::int as h) k
    cross join lateral (values (d.home_crew, k.away_crew, k.h), (k.away_crew, d.home_crew, case k.h when 3 then 0 when 1 then 1 else 3 end)) s(crew, against, pts)
   where f.status = 'on' and d.score is not null and public.score_counts(d.scored_at, d.agreed_at)
     and public.season_start((d.starts_at at time zone 'Europe/London')::date) = season
     and f.from_crew = any (crews) and f.to_crew = any (crews);
$$;
revoke execute on function public.season_courts(date, bigint[]) from public, anon, authenticated;

create or replace function public.rivals_rows(us bigint, season date, viewer uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare crews bigint[];
begin
  select array_agg(distinct x) into crews from (
    select us as x union
    select case when f.from_crew = us then f.to_crew else f.from_crew end
      from public.crew_fixtures f join public.crew_fixture_dates d on d.fixture_id = f.id
     where us in (f.from_crew, f.to_crew) and f.status = 'on' and d.score is not null and public.score_counts(d.scored_at, d.agreed_at)
       and public.season_start((d.starts_at at time zone 'Europe/London')::date) = season) t;
  return (
    with t as (
      select c.id, c.name, count(*) filter (where s.pts = 3)::int as w, count(*) filter (where s.pts = 1)::int as d,
             count(*) filter (where s.pts = 0)::int as l, coalesce(sum(s.pts), 0)::int as pts
        from public.crews c left join public.season_courts(season, crews) s on s.crew = c.id
       where c.id = any (crews) group by c.id, c.name
    ), r as (select t.*, rank() over (order by pts desc, w desc, l)::int as rnk from t)
    select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'us', r.id = us, 'rank', r.rnk, 'w', r.w, 'd', r.d, 'l', r.l, 'pts', r.pts,
                                                 'face', public.crew_card(r.id, viewer) -> 'people' -> 0) order by r.rnk, r.id), '[]'::jsonb) from r);
end $$;
revoke execute on function public.rivals_rows(bigint, date, uuid) from public, anon, authenticated;

/** My crew and the crews we've played this season, with who leads between us and each of them. */
create or replace function public.rivals_table()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
  season date := public.season_start((now() at time zone 'Europe/London')::date);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return null; end if;
  return jsonb_build_object(
    'season', public.season_view(season), 'captain', public.captain_of(us) = uid,
    'rows', public.rivals_rows(us, season, uid),
    'heads', coalesce((select jsonb_agg(jsonb_build_object('crew', public.crew_card(h.other, uid), 'us', h.a, 'them', h.b) order by h.last desc) from (
        select case when f.from_crew = us then f.to_crew else f.from_crew end as other, max(d.starts_at) as last,
               sum(case when d.home_crew = us then p.home else p.away end)::int as a, sum(case when d.home_crew = us then p.away else p.home end)::int as b
          from public.crew_fixtures f join public.crew_fixture_dates d on d.fixture_id = f.id cross join lateral public.date_points(d.score) p
         where us in (f.from_crew, f.to_crew) and f.status = 'on' and d.score is not null and public.score_counts(d.scored_at, d.agreed_at)
           and public.season_start((d.starts_at at time zone 'Europe/London')::date) = season
         group by 1) h), '[]'::jsonb),
    'coming', (select count(distinct f.id)::int from public.crew_fixtures f join public.crew_fixture_dates d on d.fixture_id = f.id
                where us in (f.from_crew, f.to_crew) and f.status = 'on' and d.score is null and d.starts_at > now()),
    'to_answer', (select count(distinct f.id)::int from public.crew_fixtures f join public.crew_fixture_dates d on d.fixture_id = f.id
                   where us in (f.from_crew, f.to_crew)
                     and ((f.status = 'asked' and f.turn = us and d.starts_at > now())
                          or (f.status = 'on' and d.score is not null and d.scored_by is distinct from us and not public.score_counts(d.scored_at, d.agreed_at)))));
end $$;
revoke execute on function public.rivals_table() from public, anon;
grant execute on function public.rivals_table() to authenticated;

-- A merged club takes its scores and fixtures with it.
create or replace function public.move_crew_games_on_merge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.crew_matches set club_id = new.merged_into where club_id = new.id;
  update public.crew_fixture_dates set club_id = new.merged_into where club_id = new.id;
  return new;
end $$;
revoke execute on function public.move_crew_games_on_merge() from public, anon, authenticated;
create trigger clubs_move_crew_games_on_merge after update of merged_into on public.clubs
  for each row when (new.merged_into is not null and new.merged_into is distinct from old.merged_into)
  execute function public.move_crew_games_on_merge();

/** Each morning: a reminder the day before a fixture, and on the first day of a season, how the last one ended. */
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
  if today = public.season_start(today) then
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
revoke execute on function public.crew_game_jobs(timestamptz) from public, anon, authenticated;

do $do$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('padelhunt-crew-games', '25 * * * *', 'select public.crew_game_jobs()');
exception when others then
  raise notice 'Crew game reminders are not scheduled: %', sqlerrm;
end $do$;

-- ---------------------------------------------------------------------------
-- The words
-- ---------------------------------------------------------------------------
create or replace function public.crew_game_message(kind text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when kind in ('crew_score', 'crew_score_fixed') then (
      select jsonb_build_object(
        'title', case kind when 'crew_score' then '@' || by.handle || ' added a score' else '@' || by.handle || ' fixed the score' end,
        'body', 'Your game at ' || c.name || '. Tell us if it''s right.', 'url', '/crew-table')
      from public.crew_matches m join public.clubs c on c.id = m.club_id join public.profiles by on by.id = (extra ->> 'by')::uuid
      where m.id = (extra ->> 'match_id')::bigint and m.crew_id = public.crew_of(player) and not public.score_counts(m.scored_at, m.agreed_at))
    when kind = 'crew_season' then jsonb_build_object('title', 'The season''s over', 'body', 'See who won your crew table. The new one starts today.', 'url', '/crew-table')
    when kind in ('crew_fixture_ask', 'crew_fixture_tomorrow') then (
      select jsonb_build_object(
        'title', case kind when 'crew_fixture_ask' then 'Your crew needs you' else 'You''re playing tomorrow' end,
        'body', coalesce(o.name, 'Another crew') || ' at ' || c.name || ', ' || public.game_when(d.starts_at) || '.', 'url', '/fixture/' || f.id)
      from public.crew_fixture_dates d join public.crew_fixtures f on f.id = d.fixture_id join public.clubs c on c.id = d.club_id
      join public.crews o on o.id = case when f.from_crew = public.crew_of(player) then f.to_crew else f.from_crew end
      where d.id = (extra ->> 'date_id')::bigint and f.status = 'on' and d.score is null and public.crew_of(player) in (f.from_crew, f.to_crew))
    else (
      select case kind
        when 'crew_challenge' then jsonb_build_object('title', 'A challenge has arrived', 'body', coalesce(o.name, 'Another crew') || ' wants to play your crew.')
        when 'crew_challenge_yes' then jsonb_build_object('title', 'It''s on', 'body', 'Your crew plays ' || coalesce(o.name, 'another crew') || '. Say if you''re in.')
        when 'crew_challenge_no' then jsonb_build_object('title', 'Not this time', 'body', coalesce(o.name, 'The other crew') || ' can''t play this one.')
        when 'crew_challenge_dates' then jsonb_build_object('title', 'New dates suggested', 'body', coalesce(o.name, 'The other crew') || ' can play, just not then.')
        when 'crew_fixture_off' then jsonb_build_object('title', 'Fixture called off', 'body', 'The one with ' || coalesce(o.name, 'the other crew') || ' is off.')
        when 'crew_fixture_score' then jsonb_build_object('title', 'Is this score right?', 'body', coalesce(o.name, 'The other crew') || ' added the score.')
      end || jsonb_build_object('url', case when kind in ('crew_challenge_no', 'crew_fixture_off') then '/fixtures' else '/fixture/' || f.id end)
      from public.crew_fixtures f join public.crews o on o.id = (extra ->> 'crew_id')::bigint
      where f.id = (extra ->> 'fixture_id')::uuid and public.crew_of(player) in (f.from_crew, f.to_crew)
        and (kind not in ('crew_challenge', 'crew_challenge_dates') or (f.status = 'asked' and f.turn = public.crew_of(player))))
  end;
$$;
revoke execute on function public.crew_game_message(text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.calendar_message(kind text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when kind in ('game_match', 'court_free', 'game_court_ask', 'game_court_yes') then public.court_message(kind, player, extra)
              when kind like 'crew%' then public.crew_game_message(kind, player, extra) end;
$$;

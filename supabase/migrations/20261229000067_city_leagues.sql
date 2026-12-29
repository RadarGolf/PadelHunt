-- City Leagues (Sam, 28 and 29 Dec): built, and switched off until after launch.
--   * Six Crews from one city, eight players each at least, and every Crew enters all its pairs.
--   * Every Crew plays 20 matches, four against each other Crew, any day within 13 weeks. Every result counts: 3, 1, 0.
--   * They're their own table. League matches never count in the Crew or Rivals tables, and there are no guests.
--   * The top three Crews win a Trophy Coin. PadelHunt prizes are given by hand.
-- Two switches: league.on for everyone, and one for each city. Staff can open a test League while both are off.

insert into public.settings (key, value, description, is_public) values
  ('league.on', 'false', 'City Leagues show in the app', true),
  ('league.crews', '6', 'Crews in a League', true),
  ('league.players', '8', 'Players a Crew needs to enter a League', true),
  ('league.matches_each', '4', 'Matches against each other Crew in a League', true),
  ('league.weeks', '13', 'Weeks to play every League match', true),
  ('league.joined_days', '7', 'Days someone has to be in a Crew before they can sub into a League match', false)
on conflict (key) do nothing;

create table public.league_cities (area_id bigint primary key references public.areas (id) on delete cascade, open boolean not null default false, updated_at timestamptz not null default now());

create table public.leagues (
  id bigint generated always as identity primary key,
  area_id bigint not null references public.areas (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'on', 'done', 'off')),
  -- A test League only shows to staff.
  test boolean not null default false,
  starts_on date,
  ends_on date,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  check (status not in ('on', 'done') or (starts_on is not null and ends_on is not null))
);
create unique index leagues_one_open on public.leagues (area_id, test) where status = 'open';

create table public.league_crews (
  league_id bigint not null references public.leagues (id) on delete cascade,
  crew_id bigint not null references public.crews (id) on delete cascade,
  entered_by uuid references auth.users (id) on delete set null,
  entered_at timestamptz not null default now(),
  place integer,
  primary key (league_id, crew_id)
);
create index league_crews_crew_idx on public.league_crews (crew_id);

create table public.league_pairs (
  id bigint generated always as identity primary key,
  league_id bigint not null,
  crew_id bigint not null,
  no smallint not null,
  p1 uuid references auth.users (id) on delete set null,
  p2 uuid references auth.users (id) on delete set null,
  unique (league_id, crew_id, no),
  foreign key (league_id, crew_id) references public.league_crews (league_id, crew_id) on delete cascade
);
alter table public.matches add constraint matches_league_fk foreign key (league_id) references public.leagues (id) on delete cascade;
alter table public.matches add constraint matches_pair_a_fk foreign key (pair_a) references public.league_pairs (id) on delete cascade;
alter table public.matches add constraint matches_pair_b_fk foreign key (pair_b) references public.league_pairs (id) on delete cascade;
create index matches_league_idx on public.matches (league_id) where league_id is not null;

alter table public.league_cities enable row level security;
alter table public.leagues enable row level security;
alter table public.league_crews enable row level security;
alter table public.league_pairs enable row level security;
revoke all on public.league_cities, public.leagues, public.league_crews, public.league_pairs from anon, authenticated;
create trigger audit_league_cities after insert or update or delete on public.league_cities for each row execute function public.write_audit();
create trigger audit_leagues after insert or update or delete on public.leagues for each row execute function public.write_audit();

-- ---------------------------------------------------------------------------
-- Which city, and who can see it
-- ---------------------------------------------------------------------------
/** The city most of a Crew calls home, from their home clubs and home cities. */
create or replace function public.crew_city(target_crew bigint)
returns bigint language sql stable security definer set search_path = '' as $$
  select x.id from (
    select coalesce((select a.id from public.areas a where a.id = p.home_area_id and a.kind = 'city'),
                    (select ca.area_id from public.club_areas ca join public.areas a on a.id = ca.area_id and a.kind = 'city' where ca.club_id = p.home_club_id order by ca.area_id limit 1)) as id
      from public.crew_members m join public.profiles p on p.id = m.user_id where m.crew_id = target_crew and m.left_at is null) x
   where x.id is not null group by x.id order by count(*) desc, x.id limit 1;
$$;
revoke execute on function public.crew_city(bigint) from public, anon, authenticated;

create or replace function public.league_open_to(viewer uuid, city bigint, test boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when test then exists (select 1 from public.staff_roles s where s.user_id = viewer)
              else public.setting_bool('league.on', false) and exists (select 1 from public.league_cities c where c.area_id = city and c.open) end;
$$;
revoke execute on function public.league_open_to(uuid, bigint, boolean) from public, anon, authenticated;

create or replace function public.league_standings(target_league bigint)
returns table (crew_id bigint, w integer, d integer, l integer, pts integer, played integer, rnk integer)
language sql stable security definer set search_path = '' as $$
  with m as (
    select x.crew_a, x.crew_b, coalesce(x.walkover, x.winner) as won, coalesce(t.sets_a, 0) as sa, coalesce(t.sets_b, 0) as sb, coalesce(t.games_a, 0) as ga, coalesce(t.games_b, 0) as gb
      from public.matches x left join lateral public.sets_tally(x.sets, x.finished) t on x.sets is not null
     where x.league_id = target_league and ((x.status = 'done' and x.confirmed_at is not null) or x.walkover in ('a', 'b'))),
  r as (select crew_a as crew_id, crew_b as other, won = 'a' as w, won = 'draw' as d, sa - sb as s, ga - gb as g from m union all select crew_b, crew_a, won = 'b', won = 'draw', sb - sa, gb - ga from m),
  t as (select c.crew_id, count(*) filter (where r.w)::int as w, count(*) filter (where r.d)::int as d, count(*) filter (where not r.w and not r.d)::int as l,
               (3 * count(*) filter (where r.w) + count(*) filter (where r.d))::int as pts, count(r.crew_id)::int as played, coalesce(sum(r.s), 0) as s, coalesce(sum(r.g), 0) as g
          from public.league_crews c left join r on r.crew_id = c.crew_id where c.league_id = target_league group by c.crew_id),
  -- Two Crews level: the one that did better when they met. Three or more: sets, then games.
  h as (select t.*, case when count(*) over (partition by t.pts) = 2 then (select coalesce(sum(case when r.w then 3 when r.d then 1 else 0 end), 0) from r join t o on o.crew_id = r.other and o.pts = t.pts where r.crew_id = t.crew_id) else 0 end as met from t)
  select crew_id, w, d, l, pts, played, rank() over (order by pts desc, met desc, s desc, g desc)::int from h;
$$;
revoke execute on function public.league_standings(bigint) from public, anon, authenticated;

create or replace function public.league_view(target_league bigint, viewer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'city', a.name, 'status', l.status, 'test', l.test, 'starts_on', l.starts_on, 'ends_on', l.ends_on,
    'need', public.setting_int('league.crews', 6), 'min_players', public.setting_int('league.players', 8),
    'matches_each', public.setting_int('league.matches_each', 4) * (public.setting_int('league.crews', 6) - 1), 'weeks', public.setting_int('league.weeks', 13),
    'us', public.crew_of(viewer), 'in', exists (select 1 from public.league_crews c where c.league_id = l.id and c.crew_id = public.crew_of(viewer)),
    'captain', public.captain_of(public.crew_of(viewer)) = viewer,
    'our_players', (select count(*)::int from public.crew_members m where m.crew_id = public.crew_of(viewer) and m.left_at is null),
    'crews', coalesce((select jsonb_agg(public.crew_card(c.crew_id, viewer) order by c.entered_at, c.crew_id) from public.league_crews c where c.league_id = l.id), '[]'::jsonb),
    'played', (select count(*)::int from public.matches m where m.league_id = l.id and m.status = 'done' and m.confirmed_at is not null),
    'total', (select count(*)::int from public.matches m where m.league_id = l.id),
    'rows', case when l.status in ('on', 'done') then (select jsonb_agg(jsonb_build_object('crew_id', s.crew_id, 'name', cr.name, 'ours', s.crew_id = public.crew_of(viewer), 'w', s.w, 'd', s.d, 'l', s.l, 'pts', s.pts, 'rank', s.rnk) order by s.rnk, s.crew_id)
        from public.league_standings(l.id) s join public.crews cr on cr.id = s.crew_id) end)
    from public.leagues l join public.areas a on a.id = l.area_id where l.id = target_league;
$$;
revoke execute on function public.league_view(bigint, uuid) from public, anon, authenticated;

/** The League my Crew is in, or the one it could join. Null when Leagues are off, or there isn't one here. */
create or replace function public.my_league()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
  city bigint;
  found_id bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return null; end if;
  select l.id into found_id from public.leagues l join public.league_crews c on c.league_id = l.id and c.crew_id = us
   where l.status in ('open', 'on') and public.league_open_to(uid, l.area_id, l.test) order by l.status = 'on' desc, l.id desc limit 1;
  if found_id is null then
    city := public.crew_city(us);
    select l.id into found_id from public.leagues l where l.area_id = city and l.status = 'open' and public.league_open_to(uid, l.area_id, l.test) order by l.test limit 1;
  end if;
  if found_id is null then   -- one that's just finished stays up for two weeks
    select l.id into found_id from public.leagues l join public.league_crews c on c.league_id = l.id and c.crew_id = us
     where l.status = 'done' and l.finished_at > now() - interval '14 days' and public.league_open_to(uid, l.area_id, l.test) order by l.finished_at desc limit 1;
  end if;
  return case when found_id is not null then public.league_view(found_id, uid) end;
end $$;
revoke execute on function public.my_league() from public, anon;
grant execute on function public.my_league() to authenticated;

/** Pairs to start from, before a Crew enters: whoever's played together most, then the order they joined. */
create or replace function public.league_pairs_to_enter()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
  open_ids uuid[];
  one uuid;
  two uuid;
  pairs jsonb := '[]';
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return pairs; end if;
  select array_agg(user_id order by user_id = uid desc, joined_at, id) into open_ids from public.crew_members where crew_id = us and left_at is null;
  while coalesce(cardinality(open_ids), 0) >= 2 loop
    one := open_ids[1];
    select x into two from unnest(open_ids[2:]) with ordinality t(x, o) order by (select count(*) from public.results_of(one) r where r.mate = x) desc, o limit 1;
    pairs := pairs || jsonb_build_array(jsonb_build_array(public.face(one, uid), public.face(two, uid)));
    open_ids := array(select x from unnest(open_ids) with ordinality t(x, o) where x not in (one, two) order by o);
  end loop;
  return pairs;
end $$;
revoke execute on function public.league_pairs_to_enter() from public, anon;
grant execute on function public.league_pairs_to_enter() to authenticated;

-- ---------------------------------------------------------------------------
-- Entering and starting
-- ---------------------------------------------------------------------------
/** The captain enters every pair in the Crew: ["a","b","c","d",...] is a with b, c with d. The last Crew in starts the League. */
create or replace function public.enter_league(league bigint, players text[])
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  l public.leagues;
  us bigint;
  ids uuid[];
  size integer;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null or public.captain_of(us) is distinct from uid then return 'not_captain'; end if;
  if not public.crew_allowed(uid) then return 'pro'; end if;
  select * into l from public.leagues where id = league for update;
  if l.id is null or l.status <> 'open' or not public.league_open_to(uid, l.area_id, l.test) then return 'closed'; end if;
  if not l.test and public.crew_city(us) is distinct from l.area_id then return 'other_city'; end if;
  if exists (select 1 from public.league_crews c join public.leagues x on x.id = c.league_id where c.crew_id = us and x.status in ('open', 'on')) then return 'already'; end if;
  select count(*)::int into size from public.crew_members where crew_id = us and left_at is null;
  if size < public.setting_int('league.players', 8) then return 'too_few'; end if;
  ids := public.ids_of(players);
  if cardinality(ids) <> coalesce(cardinality(players), 0) or cardinality(ids) <> (size / 2) * 2 or (select count(distinct x) from unnest(ids) x) <> cardinality(ids)
     or exists (select 1 from unnest(ids) x where public.crew_of(x) is distinct from us) then return 'pairs'; end if;
  insert into public.league_crews (league_id, crew_id, entered_by) values (l.id, us, uid);
  insert into public.league_pairs (league_id, crew_id, no, p1, p2) select l.id, us, n, ids[n * 2 - 1], ids[n * 2] from generate_series(1, cardinality(ids) / 2) n;
  if (select count(*) from public.league_crews where league_id = l.id) >= public.setting_int('league.crews', 6) then
    perform public.start_league(l.id);
    return 'started';
  end if;
  return 'entered';
end $$;
revoke execute on function public.enter_league(bigint, text[]) from public, anon;
grant execute on function public.enter_league(bigint, text[]) to authenticated;

create or replace function public.leave_league(league bigint)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare us bigint := public.crew_of(auth.uid());
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if us is null or public.captain_of(us) is distinct from auth.uid() then return 'not_captain'; end if;
  delete from public.league_crews c using public.leagues l where l.id = league and c.league_id = l.id and c.crew_id = us and l.status = 'open';
  return case when found then 'left' else 'closed' end;
end $$;
revoke execute on function public.leave_league(bigint) from public, anon;
grant execute on function public.leave_league(bigint) to authenticated;

/** Makes every match, four for each two Crews, sharing them evenly between a Crew's pairs. Nobody has a time yet. */
create or replace function public.start_league(target_league bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
  x record;
  k integer;
  used jsonb := '{}';
  pa public.league_pairs;
  pb public.league_pairs;
  mid uuid;
  m record;
begin
  update public.leagues set status = 'on', starts_on = today, ends_on = today + 7 * public.setting_int('league.weeks', 13) where id = target_league and status = 'open';
  if not found then return; end if;
  for x in select a.crew_id as one, b.crew_id as two from public.league_crews a join public.league_crews b on b.league_id = a.league_id and b.crew_id > a.crew_id where a.league_id = target_league order by 1, 2 loop
    for k in 1 .. public.setting_int('league.matches_each', 4) loop
      select * into pa from public.league_pairs p where p.league_id = target_league and p.crew_id = x.one order by coalesce((used ->> p.id::text)::int, 0), p.no limit 1;
      select * into pb from public.league_pairs p where p.league_id = target_league and p.crew_id = x.two order by coalesce((used ->> p.id::text)::int, 0), p.no limit 1;
      used := used || jsonb_build_object(pa.id::text, coalesce((used ->> pa.id::text)::int, 0) + 1, pb.id::text, coalesce((used ->> pb.id::text)::int, 0) + 1);
      insert into public.matches (kind, crew_a, crew_b, status, league_id, pair_a, pair_b) values ('league', x.one, x.two, 'asking', target_league, pa.id, pb.id) returning id into mid;
      insert into public.match_players (match_id, side, slot, user_id) values (mid, 'a', 1, pa.p1), (mid, 'a', 2, pa.p2), (mid, 'b', 1, pb.p1), (mid, 'b', 2, pb.p2);
    end loop;
  end loop;
  for m in select cm.user_id from public.league_crews c join public.crew_members cm on cm.crew_id = c.crew_id and cm.left_at is null where c.league_id = target_league loop
    perform public.add_note(m.user_id, 'crew_league_on', jsonb_build_object('league_id', target_league));
  end loop;
end $$;
revoke execute on function public.start_league(bigint) from public, anon, authenticated;

/** My Crew's matches in its League. Mine come first in "mine"; the rest are in "crew". */
create or replace function public.league_matches()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
  lg public.leagues;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  select l.* into lg from public.leagues l join public.league_crews c on c.league_id = l.id and c.crew_id = us
   where l.status in ('on', 'done') and public.league_open_to(uid, l.area_id, l.test) order by l.status = 'on' desc, l.id desc limit 1;
  if lg.id is null then return null; end if;
  return jsonb_build_object('id', lg.id, 'ends_on', lg.ends_on, 'captain', public.captain_of(us) = uid,
    'mine', coalesce((select jsonb_agg(public.match_view(m.id, uid) order by m.status = 'done' desc, m.starts_at nulls last, m.created_at, m.id) from public.matches m where m.league_id = lg.id and public.side_of(m.id, uid) is not null), '[]'::jsonb),
    'crew', coalesce((select jsonb_agg(public.match_view(m.id, uid) order by m.status = 'done' desc, m.starts_at nulls last, m.created_at, m.id) from public.matches m where m.league_id = lg.id and us in (m.crew_a, m.crew_b)), '[]'::jsonb),
    'pairs', (select jsonb_agg(jsonb_build_object('id', p.id, 'players', jsonb_build_array(public.face(p.p1, uid), public.face(p.p2, uid))) order by p.no) from public.league_pairs p where p.league_id = lg.id and p.crew_id = us));
end $$;
revoke execute on function public.league_matches() from public, anon;
grant execute on function public.league_matches() to authenticated;

/** The captain changes a pair for the rest of the League. Matches already set or played stay as they are. */
create or replace function public.change_league_pair(pair bigint, players text[])
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  p public.league_pairs;
  ids uuid[] := public.ids_of(players);
  m record;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select x.* into p from public.league_pairs x join public.leagues l on l.id = x.league_id and l.status in ('open', 'on') where x.id = pair for update of x;
  if p.id is null or public.captain_of(p.crew_id) is distinct from uid then return 'not_yours'; end if;
  if cardinality(ids) <> 2 or exists (select 1 from unnest(ids) x where public.crew_of(x) is distinct from p.crew_id) then return 'players'; end if;
  if exists (select 1 from public.leagues l where l.id = p.league_id and l.status = 'on') and exists (select 1 from unnest(ids) x join public.crew_members cm on cm.user_id = x and cm.crew_id = p.crew_id and cm.left_at is null
       where x is distinct from p.p1 and x is distinct from p.p2 and cm.joined_at > now() - make_interval(days => public.setting_int('league.joined_days', 7))) then return 'too_new'; end if;
  update public.league_pairs set p1 = ids[1], p2 = ids[2] where id = p.id;
  for m in select x.id, case when x.pair_a = p.id then 'a' else 'b' end as side from public.matches x where p.id in (x.pair_a, x.pair_b) and x.status = 'asking' and x.starts_at is null loop
    -- Not into a match they're already on the other side of.
    continue when ids && public.match_people(m.id, case m.side when 'a' then 'b' else 'a' end);
    update public.match_players q set user_id = null, answer = null where q.match_id = m.id and q.side = m.side;
    update public.match_players q set user_id = ids[q.slot] where q.match_id = m.id and q.side = m.side;
  end loop;
  return 'saved';
end $$;
revoke execute on function public.change_league_pair(bigint, text[]) from public, anon;
grant execute on function public.change_league_pair(bigint, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Keeping it going, and the end
-- ---------------------------------------------------------------------------
create or replace function public.finish_league(target_league bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  city text;
  s record;
  m record;
begin
  select * into l from public.leagues where id = target_league and status = 'on' for update;
  if l.id is null then return; end if;
  -- An unplayed match goes to the Crew that offered times, if only one did.
  update public.matches x set status = 'off', off_reason = 'league_over',
         walkover = case when x.offered_a is not null and x.offered_b is null then 'a' when x.offered_b is not null and x.offered_a is null then 'b' else 'none' end
   where x.league_id = l.id and x.status in ('asking', 'on');
  update public.matches set confirmed_at = now() where league_id = l.id and status = 'done' and confirmed_at is null;
  select name into city from public.areas where id = l.area_id;
  for s in select * from public.league_standings(l.id) loop
    update public.league_crews set place = s.rnk where league_id = l.id and crew_id = s.crew_id;
    for m in select user_id from public.crew_members where crew_id = s.crew_id and left_at is null loop
      if s.rnk <= 3 and not l.test then
        insert into public.season_coins (user_id, season, kind, value, area_id, title, tier)
        values (m.user_id, public.season_start(l.starts_on), 'league', s.rnk, l.area_id, city || ' City League, ' || to_char(l.starts_on, 'FMMonth YYYY'), case s.rnk when 1 then 'gold' when 2 then 'silver' else 'bronze' end::public.badge_tier) on conflict do nothing;
      end if;
      perform public.add_note(m.user_id, case when s.rnk <= 3 then 'crew_league_won' else 'crew_league_over' end, jsonb_build_object('league_id', l.id, 'place', s.rnk));
    end loop;
  end loop;
  update public.leagues set status = 'done', finished_at = now() where id = l.id;
end $$;
revoke execute on function public.finish_league(bigint) from public, anon, authenticated;

/** Every hour: a League match that fell through goes back to "pick a time", and a League with nothing left to play ends. */
create or replace function public.league_jobs(at timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  l record;
  n integer := 0;
begin
  update public.matches x set status = 'asking', starts_at = null, club_id = null, suggested_by = null, booked_at = null, booked_by = null, booking_url = null, scanned_at = null, scanned_by = null, asked_score_at = null
   where x.kind = 'league' and ((x.status = 'asking' and x.starts_at < at)
      or (x.status = 'on' and x.starts_at < at - make_interval(hours => public.setting_int('match.scan_hours', 3)) and public.match_needs_scan(x))
      or (x.status = 'on' and x.starts_at < at - make_interval(days => public.setting_int('match.score_days', 7))));
  update public.match_players p set answer = null from public.matches x where x.id = p.match_id and x.kind = 'league' and x.status = 'asking' and x.starts_at is null and p.answer is not null;
  for l in select g.id from public.leagues g where g.status = 'on' and (g.ends_on < (at at time zone 'Europe/London')::date
             or not exists (select 1 from public.matches m where m.league_id = g.id and (m.status in ('asking', 'on') or (m.status = 'done' and m.confirmed_at is null)))) loop
    perform public.finish_league(l.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.league_jobs(timestamptz) from public, anon, authenticated;
select cron.schedule('leagues', '42 * * * *', $$select public.league_jobs()$$);

create or replace function public.league_message(note text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case note
    when 'crew_league_open' then case when l.status = 'open' then jsonb_build_object('title', a.name || ' City League is open', 'body', 'Enter your Crew.') end
    when 'crew_league_on' then jsonb_build_object('title', a.name || ' City League has started', 'body', 'See who you play.')
    when 'crew_league_won' then jsonb_build_object('title', 'Your Crew came ' || public.ordinal((extra ->> 'place')::int) || ' in ' || a.name, 'body', 'You''ve won a Trophy Coin.')
    when 'crew_league_over' then jsonb_build_object('title', a.name || ' City League is over', 'body', 'See the final table.') end || jsonb_build_object('url', case note when 'crew_league_won' then '/league-won' when 'crew_league_on' then '/league-matches' else '/league' end)
    from public.leagues l join public.areas a on a.id = l.area_id where l.id = (extra ->> 'league_id')::bigint and public.league_open_to(player, l.area_id, l.test);
$$;
revoke execute on function public.league_message(text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.calendar_message(kind text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when kind in ('game_match', 'court_free', 'game_court_ask', 'game_court_yes') then public.court_message(kind, player, extra)
              when kind like 'crew_match%' then public.match_message(kind, player, extra)
              when kind = 'crew_level' then public.level_message(extra)
              when kind like 'crew_league%' then public.league_message(kind, player, extra)
              when kind like 'crew%' then public.crew_game_message(kind, player, extra)
              when kind like 'season%' then public.season_message(kind, player, extra)
              when kind like 'event%' then public.event_message_words(kind, player, extra) end;
$$;

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
/** Cities with a Crew in them, how many Crews are big enough, and any League there. Staff only. */
create or replace function public.league_admin()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_staff_role() then raise exception 'Staff only' using errcode = '42501'; end if;
  return (with c as materialized (select cr.id, public.crew_city(cr.id) as city, (select count(*) from public.crew_members m where m.crew_id = cr.id and m.left_at is null) as n from public.crews cr),
               t as (select city, count(*)::int as crews, count(*) filter (where n >= public.setting_int('league.players', 8))::int as ready from c where city is not null group by city)
    select jsonb_build_object('on', public.setting_bool('league.on', false), 'need', public.setting_int('league.crews', 6),
      'rules', (select jsonb_object_agg(key, value) from public.settings where key in ('league.crews', 'league.players', 'league.matches_each', 'league.weeks')),
      'cities', coalesce((select jsonb_agg(jsonb_build_object('area_id', a.id, 'name', a.name, 'crews', coalesce(t.crews, 0), 'ready', coalesce(t.ready, 0), 'open', coalesce(lc.open, false),
          'leagues', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'status', l.status, 'test', l.test, 'crews', (select count(*)::int from public.league_crews x where x.league_id = l.id)) order by l.id desc) from public.leagues l where l.area_id = a.id and l.status in ('open', 'on')), '[]'::jsonb))
          order by coalesce(t.ready, 0) desc, coalesce(t.crews, 0) desc, a.name) from public.areas a left join t on t.city = a.id left join public.league_cities lc on lc.area_id = a.id where t.city is not null or lc.area_id is not null), '[]'::jsonb)));
end $$;
revoke execute on function public.league_admin() from public, anon;
grant execute on function public.league_admin() to authenticated;

/** Turns one city on or off. On opens a League there and tells the captains of Crews big enough, if Leagues are on at all. */
create or replace function public.set_league_city(city bigint, turn_on boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  new_id bigint;
  c record;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if not exists (select 1 from public.areas where id = city and kind = 'city') then return 'no_city'; end if;
  insert into public.league_cities (area_id, open) values (city, turn_on) on conflict (area_id) do update set open = excluded.open, updated_at = now();
  if turn_on and not exists (select 1 from public.leagues where area_id = city and status = 'open' and not test) then
    insert into public.leagues (area_id) values (city) returning id into new_id;
    if public.setting_bool('league.on', false) then
      for c in select cr.captain from public.crews cr where cr.captain is not null and public.crew_city(cr.id) = city
                 and (select count(*) from public.crew_members m where m.crew_id = cr.id and m.left_at is null) >= public.setting_int('league.players', 8) loop
        perform public.add_note(c.captain, 'crew_league_open', jsonb_build_object('league_id', new_id));
      end loop;
    end if;
  end if;
  return 'saved';
end $$;
revoke execute on function public.set_league_city(bigint, boolean) from public, anon;
grant execute on function public.set_league_city(bigint, boolean) to authenticated;

create or replace function public.open_test_league(city bigint)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if exists (select 1 from public.leagues where area_id = city and status = 'open' and test) then return 'already'; end if;
  insert into public.leagues (area_id, test) values (city, true);
  return 'opened';
end $$;
revoke execute on function public.open_test_league(bigint) from public, anon;
grant execute on function public.open_test_league(bigint) to authenticated;

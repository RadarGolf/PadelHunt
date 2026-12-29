-- Scores for normal games, and head-to-heads (Sam, 29 Dec).
--   * A normal game can have a score. Only the players in it see it, and it's worth no points.
--   * Every confirmed match and every normal score between two players feeds their head-to-head.
--   * The Hunt side of a head-to-head (Level, Season points, clubs, Quests, Crowns) stays closed for a private player
--     unless you're friends or Crew mates.

create table public.game_scores (
  game_id uuid primary key references public.games (id) on delete cascade,
  a1 uuid references auth.users (id) on delete set null,
  a2 uuid references auth.users (id) on delete set null,
  b1 uuid references auth.users (id) on delete set null,
  b2 uuid references auth.users (id) on delete set null,
  sets jsonb not null check (jsonb_typeof(sets) = 'array' and jsonb_array_length(sets) between 1 and 3),
  finished boolean not null default true,
  winner text not null check (winner in ('a', 'b', 'draw')),
  added_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default now()
);
create index game_scores_a1_idx on public.game_scores (a1);
create index game_scores_a2_idx on public.game_scores (a2);
create index game_scores_b1_idx on public.game_scores (b1);
create index game_scores_b2_idx on public.game_scores (b2);
alter table public.game_scores enable row level security;
revoke all on public.game_scores from anon, authenticated;
alter table public.games add column asked_score_at timestamptz;

/**
 * Every result a player has, from their side: confirmed matches of any kind and scores on normal games. `opp` and `mate`
 * can be empty for someone who isn't on the app.
 */
create or replace function public.results_of(player uuid)
returns table (ref text, src text, at timestamptz, club_id bigint, mate uuid, opp uuid[], r text, sets jsonb, finished boolean, won integer, lost integer, games_won integer, games_lost integer, decider text, crew_id bigint)
language sql stable security definer set search_path = '' as $$
  select x.ref, x.src, x.at, x.club_id, case when x.a1 = player or x.b1 = player then case when x.side = 'a' then x.a2 else x.b2 end else case when x.side = 'a' then x.a1 else x.b1 end end,
         array_remove(case x.side when 'a' then array[x.b1, x.b2] else array[x.a1, x.a2] end, null),
         case when x.winner = 'draw' then 'd' when x.winner = x.side then 'w' else 'l' end,
         public.flip_sets(x.sets, x.side = 'b'), x.finished,
         case x.side when 'a' then t.sets_a else t.sets_b end, case x.side when 'a' then t.sets_b else t.sets_a end,
         case x.side when 'a' then t.games_a else t.games_b end, case x.side when 'a' then t.games_b else t.games_a end,
         case when t.decider is null then null when t.decider = x.side then 'w' else 'l' end, x.crew_id
    from (
      select m.id::text as ref, m.kind as src, m.starts_at as at, m.club_id, p.side, m.winner, m.sets, m.finished,
             max(q.user_id::text) filter (where q.side = 'a' and q.slot = 1)::uuid as a1, max(q.user_id::text) filter (where q.side = 'a' and q.slot = 2)::uuid as a2,
             max(q.user_id::text) filter (where q.side = 'b' and q.slot = 1)::uuid as b1, max(q.user_id::text) filter (where q.side = 'b' and q.slot = 2)::uuid as b2,
             case when m.kind = 'crew' then m.crew_a end as crew_id
        from public.match_players p join public.matches m on m.id = p.match_id and m.status = 'done' and m.confirmed_at is not null
        join public.match_players q on q.match_id = m.id
       where p.user_id = player group by m.id, p.side
      union all
      select s.game_id::text, 'game', g.starts_at, g.club_id, case when player in (s.a1, s.a2) then 'a' else 'b' end, s.winner, s.sets, s.finished, s.a1, s.a2, s.b1, s.b2, null
        from public.game_scores s join public.games g on g.id = s.game_id where player in (s.a1, s.a2, s.b1, s.b2)) x
    cross join lateral public.sets_tally(x.sets, x.finished) t;
$$;
revoke execute on function public.results_of(uuid) from public, anon, authenticated;

/**
 * Adds or fixes the score of a normal game, ours first. `partner` and `against` are players who were in it; leave a name
 * out for someone who isn't on the app. Answers 'saved', or why not.
 */
create or replace function public.score_game(game uuid, partner text, against text[], sets jsonb, finished boolean default true)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  g public.games;
  mate uuid;
  them uuid[];
  everyone uuid[];
  problem text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into g from public.games where id = game;
  if g.id is null or not exists (select 1 from public.game_players p where p.game_id = game and p.user_id = uid and p.status = 'in') then return 'not_yours'; end if;
  if g.cancelled_at is not null or g.starts_at > now() or exists (select 1 from public.matches m where m.game_id = game) then return 'closed'; end if;
  if g.starts_at < now() - interval '60 days' then return 'too_late'; end if;
  mate := (public.ids_of(array[partner]))[1];
  them := public.ids_of(against);
  if (partner is not null and mate is null) or cardinality(them) <> coalesce(cardinality(array_remove(against, null)), 0) or cardinality(them) > 2 then return 'players'; end if;
  everyone := array_remove(array[uid, mate] || them, null);
  if (select count(distinct x) from unnest(everyone) x) <> cardinality(everyone) or cardinality(everyone) < 2
     or exists (select 1 from unnest(everyone) x where not exists (select 1 from public.game_players p where p.game_id = game and p.user_id = x and p.status = 'in')) then return 'players'; end if;
  problem := public.score_problem(sets, coalesce(finished, true));
  if problem is not null then return problem; end if;
  insert into public.game_scores (game_id, a1, a2, b1, b2, sets, finished, winner, added_by)
  values (game, uid, mate, them[1], them[2], sets, coalesce(score_game.finished, true), public.sets_winner(sets, coalesce(score_game.finished, true)), uid)
  on conflict (game_id) do update set a1 = excluded.a1, a2 = excluded.a2, b1 = excluded.b1, b2 = excluded.b2, sets = excluded.sets, finished = excluded.finished,
    winner = excluded.winner, added_by = excluded.added_by, added_at = now();
  return 'saved';
end $$;
revoke execute on function public.score_game(uuid, text, text[], jsonb, boolean) from public, anon;
grant execute on function public.score_game(uuid, text, text[], jsonb, boolean) to authenticated;

create or replace function public.drop_game_score(game uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  delete from public.game_scores s where s.game_id = game and auth.uid() in (s.a1, s.a2, s.b1, s.b2);
  return found;
end $$;
revoke execute on function public.drop_game_score(uuid) from public, anon;
grant execute on function public.drop_game_score(uuid) to authenticated;

/** My wins, draws and losses against one player. */
create or replace function public.against(player uuid, other uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('w', count(*) filter (where r = 'w')::int, 'd', count(*) filter (where r = 'd')::int, 'l', count(*) filter (where r = 'l')::int) from public.results_of(player) where other = any (opp);
$$;
revoke execute on function public.against(uuid, uuid) from public, anon, authenticated;

/** A normal game once it's been played: the score, and how I stand with each of the others. */
create or replace function public.game_after(game uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  s public.game_scores;
  flip boolean;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.game_players p where p.game_id = game and p.user_id = uid and p.status = 'in') then return null; end if;
  select * into s from public.game_scores where game_id = game;
  flip := coalesce(uid in (s.b1, s.b2), false);
  return jsonb_build_object(
    'match_id', (select id from public.matches where game_id = game),
    'score', case when s.game_id is not null then jsonb_build_object(
        'us', public.faces(array_remove(case when flip then array[s.b1, s.b2] else array[s.a1, s.a2] end, null), uid), 'them', public.faces(array_remove(case when flip then array[s.a1, s.a2] else array[s.b1, s.b2] end, null), uid),
        'sets', public.flip_sets(s.sets, flip), 'finished', s.finished, 'result', case when s.winner = 'draw' then 'draw' when (s.winner = 'b') = flip then 'won' else 'lost' end) end,
    'others', coalesce((select jsonb_agg(public.face(p.user_id, uid) || jsonb_build_object('friend', p.user_id = any (public.friend_ids(uid)),
        'asked', exists (select 1 from public.friendships f where f.status = 'pending' and ((f.requester = uid and f.addressee = p.user_id) or (f.addressee = uid and f.requester = p.user_id))),
        'against', public.against(uid, p.user_id),
        'together', (select count(*)::int from public.results_of(uid) where mate = p.user_id),
        'first', not exists (select 1 from public.game_players a join public.game_players b on b.game_id = a.game_id and b.user_id = p.user_id and b.status = 'in' join public.games g on g.id = a.game_id
                              where a.user_id = uid and a.status = 'in' and g.id <> game and g.cancelled_at is null and g.starts_at < (select starts_at from public.games where id = game))) order by p.created_at)
      from public.game_players p where p.game_id = game and p.status = 'in' and p.user_id <> uid), '[]'::jsonb));
end $$;
revoke execute on function public.game_after(uuid) from public, anon;
grant execute on function public.game_after(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Head-to-heads
-- ---------------------------------------------------------------------------
/** The Hunt for one player: what the second tab of a head-to-head compares. */
create or replace function public.hunt_numbers(player uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('level', coalesce((select level from public.player_progress where user_id = player), 1),
    'season', coalesce((select points from public.season_players where user_id = player and season = public.season_start((now() at time zone 'Europe/London')::date)), 0),
    'clubs', (select count(distinct club_id)::int from public.scans where user_id = player and not flagged),
    'quests', (select count(*)::int from public.quest_progress where user_id = player and completed_at is not null),
    'crowns', (select count(*)::int from public.crown_winners where user_id = player));
$$;
revoke execute on function public.hunt_numbers(uuid) from public, anon, authenticated;

/**
 * Me against one player. Null if I've no reason to see them: they're private, and we've never played. `against` and
 * `together` list results oldest first.
 */
create or replace function public.head_to_head(player text, lat double precision default null, lng double precision default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  them uuid;
  known boolean;
  here extensions.geography;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  them := (public.ids_of(array[player]))[1];
  if them is null or them = uid or public.blocked_between(uid, them) then return null; end if;
  known := public.can_name(uid, them);
  if not known and not exists (select 1 from public.results_of(uid) where them = any (opp) or mate = them) then return null; end if;
  here := public.from_point(uid, lat, lng);
  return (
    with r as materialized (select x.*, them = any (x.opp) as versus from public.results_of(uid) x where them = any (x.opp) or x.mate = them),
         v as (select *, row_number() over (order by at desc, ref) as age from r where versus),
         run as (select r as kind, count(*)::int as n from v where age < coalesce((select min(age) from v z where z.r <> (select r from v where age = 1)), 1000000) group by r),
         missing as (select c.slug, c.name, c.town, round(extensions.st_distance(c.location, here)) as metres from public.clubs c
                      where public.club_is_listed(c.status) and c.id in (select club_id from public.scans where user_id = them and not flagged except select club_id from public.scans where user_id = uid and not flagged))
    select jsonb_build_object(
      'me', public.face(uid, uid), 'them', public.face(them, uid) || jsonb_build_object('friend', them = any (public.friend_ids(uid))),
      'crew_mate', public.crew_of(uid) is not null and public.crew_of(uid) = public.crew_of(them),
      'their_crew', (select jsonb_build_object('id', id, 'name', name) from public.crews where id = public.crew_of(them) and known),
      'can_challenge', coalesce(public.crew_of(uid) is not null and public.crew_of(them) is not null and (public.crew_of(uid) = public.crew_of(them) or public.can_challenge(uid, public.crew_of(uid), public.crew_of(them))), false),
      'against', (select jsonb_build_object('w', count(*) filter (where r = 'w')::int, 'd', count(*) filter (where r = 'd')::int, 'l', count(*) filter (where r = 'l')::int,
          'sets', jsonb_build_array(coalesce(sum(won), 0)::int, coalesce(sum(lost), 0)::int), 'games', jsonb_build_array(coalesce(sum(games_won), 0)::int, coalesce(sum(games_lost), 0)::int),
          'deciders', jsonb_build_array(count(*) filter (where decider = 'w')::int, count(*) filter (where decider = 'l')::int), 'last', coalesce(jsonb_agg(r order by at, ref) filter (where age <= 5), '[]'::jsonb)) from v),
      'run', (select jsonb_build_object('kind', kind, 'n', n) from run),
      'latest', coalesce((select jsonb_agg(jsonb_build_object('r', r, 'sets', sets, 'finished', finished, 'day', (at at time zone 'Europe/London')::date, 'src', src, 'ref', ref) order by at desc) from (select * from v where age <= 3) z), '[]'::jsonb),
      'together', (select jsonb_build_object('w', count(*) filter (where r = 'w')::int, 'd', count(*) filter (where r = 'd')::int, 'l', count(*) filter (where r = 'l')::int, 'last', coalesce(jsonb_agg(r order by at, ref) filter (where age <= 5), '[]'::jsonb))
          from (select *, row_number() over (order by at desc, ref) as age from r where not versus) t),
      'hunt', case when known then jsonb_build_object('me', public.hunt_numbers(uid), 'them', public.hunt_numbers(them), 'missing', (select count(*)::int from missing),
          'clubs', coalesce((select jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'town', town, 'metres', metres) order by metres nulls last, name) from (select * from missing order by metres nulls last, name limit 30) z), '[]'::jsonb)) end));
end $$;
revoke execute on function public.head_to_head(text, double precision, double precision) from public, anon;
grant execute on function public.head_to_head(text, double precision, double precision) to authenticated;

/** My Crew against a Rival, for good rather than for one Season. */
create or replace function public.crew_head_to_head(crew bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null or crew = us or not exists (select 1 from public.matches m where m.crew_a <> m.crew_b and us in (m.crew_a, m.crew_b) and crew in (m.crew_a, m.crew_b) and m.status = 'done' and m.confirmed_at is not null) then return null; end if;
  return (
    with m as materialized (select x.id, x.starts_at, case when x.crew_a = us then 'a' else 'b' end as ours, x.winner, t.sets_a, t.sets_b from public.matches x cross join lateral public.sets_tally(x.sets, x.finished) t
                             where x.kind = 'rival' and us in (x.crew_a, x.crew_b) and crew in (x.crew_a, x.crew_b) and x.status = 'done' and x.confirmed_at is not null),
         v as (select *, case when winner = 'draw' then 'd' when winner = ours then 'w' else 'l' end as r, row_number() over (order by starts_at desc, id) as age from m),
         people as (select p.user_id, p.side = v.ours as mine, sum(case when v.winner = 'draw' then 1 when v.winner = p.side then 3 else 0 end)::int as pts from v join public.match_players p on p.match_id = v.id and p.user_id is not null group by 1, 2),
         pairs as (select array_agg(p.user_id order by p.user_id) as two, p.side = v.ours as mine, v.id from v join public.match_players p on p.match_id = v.id and p.user_id is not null and p.side = v.winner group by v.id, p.side, v.ours having count(*) = 2),
         best as (select distinct on (mine) mine, two, count(*)::int as wins from pairs group by mine, two order by mine, count(*) desc, two),
         top as (select distinct on (mine) mine, user_id, pts from people order by mine, pts desc, user_id),
         clubs as (select distinct case when cm.crew_id = us then 1 else 2 end as who, s.club_id from public.crew_members cm join public.scans s on s.user_id = cm.user_id and not s.flagged where cm.crew_id in (us, crew) and cm.left_at is null)
    select jsonb_build_object('us', public.crew_card(us, uid), 'them', public.crew_card(crew, uid),
      'w', count(*) filter (where r = 'w')::int, 'd', count(*) filter (where r = 'd')::int, 'l', count(*) filter (where r = 'l')::int,
      'last', coalesce(jsonb_agg(r order by starts_at, id) filter (where age <= 5), '[]'::jsonb),
      'sets', jsonb_build_array(coalesce(sum(case ours when 'a' then sets_a else sets_b end), 0)::int, coalesce(sum(case ours when 'a' then sets_b else sets_a end), 0)::int),
      'clubs', jsonb_build_array((select count(*)::int from clubs where who = 1), (select count(*)::int from clubs where who = 2)),
      'only_us', (select count(*)::int from clubs c where who = 1 and not exists (select 1 from clubs o where o.who = 2 and o.club_id = c.club_id)),
      'only_them', (select count(*)::int from clubs c where who = 2 and not exists (select 1 from clubs o where o.who = 1 and o.club_id = c.club_id)),
      'top', jsonb_build_array((select public.face(user_id, uid, public.can_name(uid, user_id)) || jsonb_build_object('pts', pts) from top where mine), (select public.face(user_id, uid, public.can_name(uid, user_id)) || jsonb_build_object('pts', pts) from top where not mine)),
      'pairs', jsonb_build_array((select jsonb_build_object('wins', wins, 'players', (select jsonb_agg(public.face(q, uid, public.can_name(uid, q)) order by q = uid desc) from unnest(two) q)) from best where mine),
                                 (select jsonb_build_object('wins', wins, 'players', (select jsonb_agg(public.face(q, uid, public.can_name(uid, q))) from unnest(two) q)) from best where not mine)))
    from v);
end $$;
revoke execute on function public.crew_head_to_head(bigint) from public, anon;
grant execute on function public.crew_head_to_head(bigint) to authenticated;

/** My record inside my Crew: all time, only from Crew Matches. */
create or replace function public.my_crew_record()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return null; end if;
  return (
    with r as materialized (select * from public.results_of(uid) where src = 'crew' and crew_id = us),
         mates as (select cm.user_id, (select jsonb_build_object('w', count(*) filter (where r = 'w')::int, 'd', count(*) filter (where r = 'd')::int, 'l', count(*) filter (where r = 'l')::int) from r where cm.user_id = any (opp)) as versus,
                          (select coalesce(jsonb_agg(z.r order by z.at), '[]'::jsonb) from (select r.r, r.at from r where r.mate = cm.user_id order by r.at desc limit 5) z) as together,
                          (select count(*)::int from r where r.mate = cm.user_id) as n, (select count(*)::int from r where r.mate = cm.user_id and r.r = 'w') as won
                     from public.crew_members cm where cm.crew_id = us and cm.left_at is null and cm.user_id <> uid)
    select jsonb_build_object('w', (select count(*)::int from r where r.r = 'w'), 'd', (select count(*)::int from r where r.r = 'd'), 'l', (select count(*)::int from r where r.r = 'l'),
      'partner', (select public.face(user_id, uid) || jsonb_build_object('won', won, 'played', n) from mates where won > 0 order by won::numeric / n desc, n desc, user_id limit 1),
      'toughest', (select public.face(user_id, uid) || jsonb_build_object('beat_me', (versus ->> 'l')::int) from mates where (versus ->> 'l')::int > 0
                    order by (versus ->> 'l')::int - (versus ->> 'w')::int desc, (versus ->> 'l')::int desc, user_id limit 1),
      'mates', coalesce((select jsonb_agg(public.face(user_id, uid) || jsonb_build_object('against', versus, 'together', together) order by (versus ->> 'w')::int + (versus ->> 'l')::int + (versus ->> 'd')::int + n desc, user_id) from mates), '[]'::jsonb)));
end $$;
revoke execute on function public.my_crew_record() from public, anon;
grant execute on function public.my_crew_record() to authenticated;

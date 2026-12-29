-- Crew Matches: one match, two pairs, any day (Sam, 28 and 29 Dec). This takes the place of the home and away
-- fixtures and the straight-in Crew scores of migration 61.
--   * Any member can start one: inside the Crew, or against another Crew (a Rival match). A normal game can become one.
--   * The four agree a day and club, someone books, one of them scans in within three hours, one adds the score,
--     and a captain confirms it. 3 points for a win, 1 for a draw, 0 for a loss.
--   * The Crew table only counts matches between Crew mates. Each Rival has a table of its own, with only the matches
--     between those two Crews. Both take a player's best six results from their last ten, and start again every Season.
--   * A guest can fill one place on each side inside a Crew, for no points. Rival matches are members only.
-- The old functions stay until every phone has the new app: nothing new calls them.

insert into public.settings (key, value, description, is_public) values
  ('match.scan_hours', '3', 'Hours before or after a Crew Match in which one of the four has to scan', false),
  ('match.score_days', '7', 'Days after a Crew Match to add its score before it stops counting', false),
  ('match.captain_days', '2', 'Days a captain has to confirm a score before the players who faced it can', false),
  ('match.auto_days', '7', 'Days before a score nobody answers counts by itself', false),
  ('match.max_open', '10', 'Most Crew Matches one player can have waiting at once', false),
  ('match.answer_days', '14', 'Days a challenge with no time yet waits before it closes', false),
  ('table.last', '10', 'Latest matches that a Crew or Rivals table looks at', false),
  ('table.best', '6', 'Results out of those that count', false),
  ('crew.pro_only', 'false', 'Crews, Crew Matches and Leagues need Hunter Pro (leave off until Pro is on sale)', true)
on conflict (key) do nothing;

/** Can this player use Crews? Everyone can until crew.pro_only is switched on. */
create or replace function public.crew_allowed(player uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not public.setting_bool('crew.pro_only', false) or public.is_pro(player);
$$;
revoke execute on function public.crew_allowed(uuid) from public, anon, authenticated;

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('crew', 'rival', 'league')),
  -- Side a started it. Inside a Crew both sides are the same Crew.
  crew_a bigint not null references public.crews (id) on delete cascade,
  crew_b bigint not null references public.crews (id) on delete cascade,
  status text not null default 'asking' check (status in ('choosing', 'asking', 'on', 'done', 'off')),
  off_reason text check (off_reason in ('declined', 'called_off', 'no_answer', 'no_scan', 'no_score', 'not_played', 'league_over')),
  started_by uuid references auth.users (id) on delete set null,
  club_id bigint references public.clubs (id) on delete set null,
  starts_at timestamptz,
  suggested_by uuid references auth.users (id) on delete set null,
  booked_by uuid references auth.users (id) on delete set null,
  booked_at timestamptz,
  booking_url text check (booking_url is null or (booking_url ~ '^https://' and char_length(booking_url) <= 500)),
  -- The normal game this used to be, if it was one.
  game_id uuid unique references public.games (id) on delete set null,
  -- For a guest who isn't on PadelHunt yet.
  guest_code text unique,
  scanned_by uuid references auth.users (id) on delete set null,
  scanned_at timestamptz,
  sets jsonb,
  finished boolean,
  winner text check (winner in ('a', 'b', 'draw')),
  scored_by uuid references auth.users (id) on delete set null,
  scored_side text check (scored_side in ('a', 'b')),
  scored_at timestamptz,
  confirmed_by uuid references auth.users (id) on delete set null,
  confirmed_at timestamptz,
  -- City Leagues only (migration 67): which League and pairs, who offered a time first, and who gets an unplayed match.
  league_id bigint,
  pair_a bigint,
  pair_b bigint,
  offered_a timestamptz,
  offered_b timestamptz,
  walkover text check (walkover in ('a', 'b', 'none')),
  nudged_at timestamptz,
  tomorrow_at timestamptz,
  asked_score_at timestamptz,
  last_call_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'crew') = (crew_a = crew_b)),
  check ((kind = 'league') = (league_id is not null)),
  check ((status = 'off') = (off_reason is not null)),
  check (status <> 'done' or (sets is not null and winner is not null and scored_at is not null and starts_at is not null)),
  check (status <> 'on' or starts_at is not null)
);
create index matches_a_idx on public.matches (crew_a, starts_at desc);
create index matches_b_idx on public.matches (crew_b, starts_at desc);
create index matches_open_idx on public.matches (starts_at) where status in ('choosing', 'asking', 'on');
create trigger matches_updated_at before update on public.matches for each row execute function public.set_updated_at();
create trigger audit_matches after insert or update or delete on public.matches for each row execute function public.write_audit();

create table public.match_players (
  match_id uuid not null references public.matches (id) on delete cascade,
  side text not null check (side in ('a', 'b')),
  slot smallint not null check (slot in (1, 2)),
  -- Empty while nobody's picked, while a link waits to be opened, or once someone deletes their account.
  user_id uuid references auth.users (id) on delete set null,
  guest boolean not null default false,
  answer text check (answer in ('in', 'out')),
  primary key (match_id, side, slot),
  unique (match_id, user_id)
);
create index match_players_user_idx on public.match_players (user_id);

alter table public.matches enable row level security;
alter table public.match_players enable row level security;
revoke all on public.matches, public.match_players from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------
/** Sets and games each side won. A decider is a set, but its points aren't games. */
create or replace function public.sets_tally(sets jsonb, finished boolean, out sets_a integer, out sets_b integer, out games_a integer, out games_b integer, out decider text)
language sql immutable set search_path = '' as $$
  with s as (select (x ->> 0)::int as a, (x ->> 1)::int as b, o, jsonb_array_length(sets) as n from jsonb_array_elements(sets) with ordinality t(x, o)),
       k as (select *, o = 3 and greatest(a, b) > 7 as tie, finished or o < n or (greatest(a, b) >= 6 and (abs(a - b) >= 2 or greatest(a, b) = 7)) as whole from s)
  select count(*) filter (where whole and a > b)::int, count(*) filter (where whole and b > a)::int,
         coalesce(sum(a) filter (where not tie), 0)::int, coalesce(sum(b) filter (where not tie), 0)::int,
         max(case when a > b then 'a' else 'b' end) filter (where tie and whole and a <> b)
    from k;
$$;

create or replace function public.flip_sets(sets jsonb, flip boolean)
returns jsonb language sql immutable set search_path = '' as $$
  select case when flip then (select jsonb_agg(jsonb_build_array(s -> 1, s -> 0) order by o) from jsonb_array_elements(sets) with ordinality t(s, o)) else sets end;
$$;

/** Is a score one we can take? Null when it's fine: two or three sets, and a finished match has a winner. */
create or replace function public.score_problem(sets jsonb, finished boolean)
returns text language sql immutable set search_path = '' as $$
  select case when public.sets_winner(sets, finished) is null then 'score'
              when finished and jsonb_array_length(sets) < 2 then 'sets'
              when finished and public.sets_winner(sets, true) = 'draw' then 'level' end;
$$;

create or replace function public.side_of(target_match uuid, player uuid)
returns text language sql stable security definer set search_path = '' as $$
  select side from public.match_players where match_id = target_match and user_id = player;
$$;
revoke execute on function public.side_of(uuid, uuid) from public, anon, authenticated;

create or replace function public.match_people(target_match uuid, only_side text default null)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(user_id order by side, slot), '{}') from public.match_players
   where match_id = target_match and user_id is not null and (only_side is null or side = only_side);
$$;
revoke execute on function public.match_people(uuid, text) from public, anon, authenticated;

/** May this viewer see who that is? Yes for friends, Crew mates, anyone public, and the four who are playing. */
create or replace function public.can_name(viewer uuid, player uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select viewer = player or public.board_visible(player) or player = any (public.circle_of(viewer));
$$;
revoke execute on function public.can_name(uuid, uuid) from public, anon, authenticated;

create or replace function public.face(player uuid, viewer uuid, named boolean default true)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when named then jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'me', p.id = viewer,
                                                 'head_path', l.head_path, 'full_path', l.avatar_path)
              else jsonb_build_object('handle', null, 'name', null, 'me', false, 'head_path', null, 'full_path', null) end
    from public.profiles p left join public.player_looks l on l.user_id = p.id where p.id = player;
$$;
revoke execute on function public.face(uuid, uuid, boolean) from public, anon, authenticated;

create or replace function public.match_note(target_match uuid, note_kind text, people uuid[], by_who uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  for p in select distinct x from unnest(people) x where x is not null and x is distinct from by_who loop
    perform public.add_note(p, note_kind, jsonb_strip_nulls(jsonb_build_object('match_id', target_match, 'by', by_who)));
  end loop;
end $$;
revoke execute on function public.match_note(uuid, text, uuid[], uuid) from public, anon, authenticated;

/** Does anyone have to scan? Not at a club that has no PadelHunt code yet: the captain's word is enough there. */
create or replace function public.match_needs_scan(m public.matches)
returns boolean language sql stable security definer set search_path = '' as $$
  select m.scanned_at is null and exists (select 1 from public.clubs c where c.id = m.club_id and c.partner_status = 'active');
$$;
revoke execute on function public.match_needs_scan(public.matches) from public, anon, authenticated;

/**
 * Who can confirm the score now. The captain of the side that didn't add it (inside a Crew, that Crew's captain unless
 * they played on the side that did). If that captain can't, or has had two days, the members who faced it can.
 */
create or replace function public.can_confirm(m public.matches, player uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  other text := case m.scored_side when 'a' then 'b' else 'a' end;
  captain uuid := public.captain_of(case when m.scored_side = 'a' then m.crew_b else m.crew_a end);
  away boolean;
begin
  if m.status <> 'done' or m.confirmed_at is not null or player is null then return false; end if;
  if player = captain and m.scored_by is distinct from player and public.side_of(m.id, player) is distinct from m.scored_side then return true; end if;
  away := captain is null or captain = m.scored_by or public.side_of(m.id, captain) is not distinct from m.scored_side
          or m.scored_at < now() - make_interval(days => public.setting_int('match.captain_days', 2));
  return away and exists (select 1 from public.match_players p where p.match_id = m.id and p.user_id = player and p.side = other and not p.guest);
end $$;
revoke execute on function public.can_confirm(public.matches, uuid) from public, anon, authenticated;

create or replace function public.match_side(m public.matches, which text, viewer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'crew', (select jsonb_build_object('id', c.id, 'name', c.name) from public.crews c where c.id = case which when 'a' then m.crew_a else m.crew_b end),
    'players', (select jsonb_agg(
        coalesce(public.face(p.user_id, viewer, public.side_of(m.id, viewer) is not null or public.can_name(viewer, p.user_id)), 'null'::jsonb)
        order by p.user_id is not distinct from viewer desc, p.slot)
      from public.match_players p where p.match_id = m.id and p.side = which),
    'answers', (select jsonb_agg(jsonb_build_object('answer', p.answer, 'guest', p.guest, 'link', p.user_id is null and p.guest)
        order by p.user_id is not distinct from viewer desc, p.slot)
      from public.match_players p where p.match_id = m.id and p.side = which));
$$;
revoke execute on function public.match_side(public.matches, text, uuid) from public, anon, authenticated;

/** A match from one player's side. Null unless they're one of the four or in one of the two Crews. */
create or replace function public.match_view(target_match uuid, viewer uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  m public.matches;
  mine text;
  us text;
  home bigint := public.crew_of(viewer);
  stage text;
begin
  select * into m from public.matches where id = target_match;
  if m.id is null then return null; end if;
  mine := public.side_of(m.id, viewer);
  if mine is null and (home is null or home not in (m.crew_a, m.crew_b)) then return null; end if;
  us := coalesce(mine, case when home = m.crew_b and m.crew_a <> m.crew_b then 'b' else 'a' end);
  stage := case
    when m.status = 'off' then 'off'
    when m.status = 'choosing' then 'choosing'
    when m.status = 'asking' then case when m.starts_at is null then 'no_time' else 'waiting' end
    when m.status = 'on' then case when m.starts_at > now() then case when m.booked_at is null then 'book' else 'ready' end
                                   when public.match_needs_scan(m) then 'scan' else 'score' end
    when m.confirmed_at is null then 'confirm' else 'counted' end;
  return jsonb_build_object(
    'id', m.id, 'kind', m.kind, 'stage', stage, 'off_reason', m.off_reason,
    'i_play', mine is not null, 'my_answer', (select answer from public.match_players where match_id = m.id and user_id = viewer),
    'captain', viewer = public.captain_of(case us when 'a' then m.crew_a else m.crew_b end),
    'can_pick', m.status in ('choosing', 'asking', 'on') and public.can_pick_pair(m, us, viewer),
    'us', public.match_side(m, us, viewer), 'them', public.match_side(m, case us when 'a' then 'b' else 'a' end, viewer),
    'we_started', us = 'a', 'started_by', public.face(m.started_by, viewer), 'i_started', coalesce(m.started_by = viewer, false),
    'starts_at', m.starts_at, 'suggested_by', public.face(m.suggested_by, viewer),
    'club', (select jsonb_build_object('slug', c.slug, 'name', c.name, 'town', c.town, 'booking_url', c.booking_url, 'can_scan', c.partner_status = 'active',
               'new', not exists (select 1 from public.scans s where s.user_id = viewer and s.club_id = c.id and not s.flagged),
               'new_for', (select count(*)::int from unnest(public.match_people(m.id)) q
                            where not exists (select 1 from public.scans s where s.user_id = q and s.club_id = c.id and not s.flagged)))
               from public.clubs c where c.id = m.club_id),
    'booked', m.booked_at is not null, 'booked_by', public.face(m.booked_by, viewer), 'booking_url', m.booking_url,
    'guest_code', case when m.started_by = viewer and m.status in ('asking', 'on') and exists (select 1 from public.match_players p where p.match_id = m.id and p.guest and p.user_id is null) then m.guest_code end,
    'scanned_by', public.face(m.scanned_by, viewer), 'scanned_at', m.scanned_at,
    'i_scanned', exists (select 1 from public.scans s where s.user_id = viewer and s.club_id = m.club_id and not s.flagged
                            and abs(extract(epoch from s.scanned_at - m.starts_at)) <= 3600 * public.setting_int('match.scan_hours', 3)),
    'score_by', ((m.starts_at + make_interval(days => public.setting_int('match.score_days', 7))) at time zone 'Europe/London')::date,
    'sets', public.flip_sets(m.sets, us = 'b'), 'finished', m.finished,
    'result', case when m.winner is null then null when m.winner = 'draw' then 'draw' when m.winner = us then 'won' else 'lost' end,
    'scored_by', public.face(m.scored_by, viewer, public.can_name(viewer, m.scored_by) or mine is not null), 'i_scored', coalesce(m.scored_by = viewer, false),
    'can_confirm', public.can_confirm(m, viewer),
    'game_id', m.game_id, 'league_id', m.league_id);
end $$;

/** Who can choose or swap a side's pair: its captain, or a member who's playing on it. The starter can too, on their side. */
create or replace function public.can_pick_pair(m public.matches, which text, player uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.crew_of(player) = case which when 'a' then m.crew_a else m.crew_b end
     and (player = public.captain_of(case which when 'a' then m.crew_a else m.crew_b end)
          or (m.kind <> 'league' and m.status <> 'choosing' and exists (select 1 from public.match_players p where p.match_id = m.id and p.user_id = player and p.side = which and not p.guest))
          or (m.kind = 'crew' and m.started_by = player));
$$;
revoke execute on function public.can_pick_pair(public.matches, text, uuid) from public, anon, authenticated;
revoke execute on function public.match_view(uuid, uuid) from public, anon, authenticated;

create or replace function public.crew_match(match uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null then public.match_view(match, auth.uid()) end;
$$;
revoke execute on function public.crew_match(uuid) from public, anon;
grant execute on function public.crew_match(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Starting one
-- ---------------------------------------------------------------------------
/** Once a side changes or a time is suggested: "on" when there's a time and all four have said yes, else "asking". */
create or replace function public.match_settle(target_match uuid, by_who uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  ready boolean;
begin
  select * into m from public.matches where id = target_match;
  if m.status not in ('asking', 'on') then return m.status; end if;
  ready := m.starts_at is not null and m.club_id is not null
           and (select count(*) = 4 from public.match_players where match_id = m.id and user_id is not null and answer = 'in');
  if ready and m.status = 'asking' then
    update public.matches set status = 'on' where id = m.id;
    perform public.match_note(m.id, 'crew_match_on', public.match_people(m.id), by_who);
    return 'on';
  elsif not ready and m.status = 'on' then
    update public.matches set status = 'asking' where id = m.id;
    return 'asking';
  end if;
  return m.status;
end $$;
revoke execute on function public.match_settle(uuid, uuid) from public, anon, authenticated;

/** Is this player fine as a guest: a real account that isn't held or blocked, and not in the Crew? */
create or replace function public.guest_ok(asker uuid, player uuid, crew bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = player and p.handle is not null and p.held_at is null)
     and public.crew_of(player) is distinct from crew and not public.blocked_between(asker, player);
$$;
revoke execute on function public.guest_ok(uuid, uuid, bigint) from public, anon, authenticated;

create or replace function public.ids_of(handles text[])
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.id order by array_position(array(select ltrim(btrim(h), '@')::extensions.citext from unnest(handles) h), p.handle)), '{}')
    from public.profiles p where p.handle = any (array(select ltrim(btrim(h), '@')::extensions.citext from unnest(handles) h));
$$;
revoke execute on function public.ids_of(text[]) from public, anon, authenticated;

/** Players a Rival could field that this viewer may name. Someone private who isn't a friend is left out. */
create or replace function public.rival_players(crew bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare uid uuid := auth.uid(); today date := (now() at time zone 'Europe/London')::date;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if public.crew_of(uid) is null or not (crew = public.crew_of(uid) or public.can_challenge(uid, public.crew_of(uid), crew)) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(public.face(m.user_id, uid) || jsonb_build_object('captain', m.user_id = public.captain_of(crew),
        -- Free days are for friends and Crew mates only.
        'free', case when m.user_id = uid or m.user_id = any (public.circle_of(uid))
                     then (select to_jsonb(f.day) from public.free_between(array[m.user_id], today, today + 13) f where not public.part_gone(f.day, f.part) order by f.day limit 1) end)
        order by m.user_id = uid desc, m.joined_at, m.id)
      from public.crew_members m
     where m.crew_id = crew and m.left_at is null and public.can_name(uid, m.user_id) and not public.blocked_between(uid, m.user_id)), '[]'::jsonb);
end $$;
revoke execute on function public.rival_players(bigint) from public, anon;
grant execute on function public.rival_players(bigint) to authenticated;

/**
 * Starts a match. `partner` is who plays with me. With no `rival` it's inside my Crew and `against` is two players;
 * someone from outside the Crew comes in as a guest, and '+link' keeps a place for whoever opens the guest link.
 * With a `rival`, `against` is two of theirs, or null to let their captain choose.
 */
create or replace function public.start_match(partner text, against text[] default null, rival bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
  names text[];
  ids uuid[] := array[null, null, null, null]::uuid[];
  outside boolean[] := array[false, false, false, false];
  i integer;
  new_id uuid;
  code text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return jsonb_build_object('result', 'no_crew'); end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then return jsonb_build_object('result', 'held'); end if;
  if not public.crew_allowed(uid) then return jsonb_build_object('result', 'pro'); end if;
  if rival = us then rival := null; end if;
  if partner is null or (rival is null and coalesce(cardinality(against), 0) <> 2) or (against is not null and cardinality(against) <> 2) then
    return jsonb_build_object('result', 'players');
  end if;
  if rival is not null and not public.can_challenge(uid, us, rival) then return jsonb_build_object('result', 'no_crew_there'); end if;

  names := array[null, partner] || coalesce(against, array[null, null]::text[]);
  ids[1] := uid;
  for i in 2 .. 4 loop
    if names[i] = '+link' then
      if rival is not null or code is not null then return jsonb_build_object('result', 'players'); end if;
      outside[i] := true;
      code := public.random_code(10);
      continue;
    end if;
    continue when names[i] is null and rival is not null and i > 2;
    ids[i] := (public.ids_of(array[names[i]]))[1];
    if ids[i] is null or ids[i] = any (ids[1:i - 1]) then return jsonb_build_object('result', 'players'); end if;
    if rival is not null and i > 2 then
      if public.crew_of(ids[i]) is distinct from rival or not public.can_name(uid, ids[i]) or public.blocked_between(uid, ids[i]) then return jsonb_build_object('result', 'players'); end if;
    elsif public.crew_of(ids[i]) is distinct from us then
      if rival is not null or not public.guest_ok(uid, ids[i], us) then return jsonb_build_object('result', 'players'); end if;
      outside[i] := true;
    end if;
  end loop;
  if (outside[3] and outside[4]) then return jsonb_build_object('result', 'guests'); end if;

  if (select count(*) from public.matches m where m.started_by = uid and m.status in ('choosing', 'asking', 'on') and (m.starts_at is null or m.starts_at > now()))
     >= public.setting_int('match.max_open', 10) then return jsonb_build_object('result', 'too_many'); end if;
  if rival is not null and not public.knows_crew(uid, us, rival) and exists (
       select 1 from public.matches m where m.crew_a = us and m.crew_b = rival and m.off_reason = 'declined'
          and m.updated_at > now() - make_interval(days => public.setting_int('crew.ask_again_days', 7))) then
    return jsonb_build_object('result', 'asked_lately');
  end if;
  if rival is not null and against is null and exists (select 1 from public.matches m where m.crew_a = us and m.crew_b = rival and m.status = 'choosing') then
    return jsonb_build_object('result', 'already');
  end if;

  insert into public.matches (kind, crew_a, crew_b, status, started_by, guest_code)
  values (case when rival is null then 'crew' else 'rival' end, us, coalesce(rival, us), case when rival is not null and against is null then 'choosing' else 'asking' end, uid, code)
  returning id into new_id;
  insert into public.match_players (match_id, side, slot, user_id, guest, answer)
    select new_id, case when g <= 2 then 'a' else 'b' end, case when g in (1, 3) then 1 else 2 end, ids[g], outside[g], null from generate_series(1, 4) g;
  if rival is not null and against is null then
    perform public.match_note(new_id, 'crew_match_challenge', array[public.captain_of(rival)], uid);
    perform public.match_note(new_id, 'crew_match_picked', array[ids[2]], uid);
  else
    perform public.match_note(new_id, 'crew_match_picked', ids, uid);
  end if;
  return jsonb_build_object('result', 'sent', 'id', new_id, 'code', code);
end $$;
revoke execute on function public.start_match(text, text[], bigint) from public, anon;
grant execute on function public.start_match(text, text[], bigint) to authenticated;

/** Do these two Crews know each other: a friend of mine is in it, or we've played it? */
create or replace function public.knows_crew(player uuid, us bigint, them bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crew_members m where m.crew_id = them and m.left_at is null and m.user_id = any (public.friend_ids(player)))
      or exists (select 1 from public.crew_fixtures f where f.status = 'on' and us in (f.from_crew, f.to_crew) and them in (f.from_crew, f.to_crew))
      or exists (select 1 from public.matches m where m.status in ('on', 'done') and us in (m.crew_a, m.crew_b) and them in (m.crew_a, m.crew_b) and m.crew_a <> m.crew_b);
$$;
revoke execute on function public.knows_crew(uuid, bigint, bigint) from public, anon, authenticated;

/** Chooses or swaps my side's two. A captain answering a challenge uses this too. Newcomers still have to say yes. */
create or replace function public.pick_match_pair(match uuid, pair text[], side text default null)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.matches;
  mine text;
  crew bigint;
  ids uuid[];
  outside boolean[] := array[false, false];
  i integer;
  was uuid[];
  kept jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches where id = match for update;
  if m.id is null or m.status not in ('choosing', 'asking', 'on') or (m.starts_at is not null and m.starts_at < now()) then return 'closed'; end if;
  mine := coalesce(case when m.kind = 'crew' then side end, public.side_of(m.id, uid), case when m.kind <> 'crew' and public.crew_of(uid) = m.crew_b then 'b' else 'a' end);
  if mine not in ('a', 'b') or not public.can_pick_pair(m, mine, uid) then return 'not_yours'; end if;
  if m.status = 'choosing' and mine = 'a' and pair is null then return 'not_yours'; end if;
  crew := case mine when 'a' then m.crew_a else m.crew_b end;
  if coalesce(cardinality(pair), 0) <> 2 then return 'players'; end if;
  ids := array[(public.ids_of(array[pair[1]]))[1], (public.ids_of(array[pair[2]]))[1]];
  if ids[1] is null or ids[2] is null or ids[1] = ids[2] then return 'players'; end if;
  was := public.match_people(m.id, mine);
  if ids && public.match_people(m.id, case mine when 'a' then 'b' else 'a' end) then return 'players'; end if;
  for i in 1 .. 2 loop
    if public.crew_of(ids[i]) is distinct from crew then
      if m.kind <> 'crew' or not (ids[i] = any (was) or public.guest_ok(uid, ids[i], crew)) then return 'players'; end if;
      outside[i] := true;
    end if;
    if m.kind = 'league' and not ids[i] = any (was) and not exists (
         select 1 from public.crew_members cm where cm.crew_id = crew and cm.user_id = ids[i] and cm.left_at is null
            and cm.joined_at < now() - make_interval(days => public.setting_int('league.joined_days', 7))) then return 'too_new'; end if;
  end loop;
  if outside[1] and outside[2] then return 'guests'; end if;
  -- Whoever stays keeps their answer.
  select coalesce(jsonb_object_agg(p.user_id::text, p.answer), '{}') into kept from public.match_players p where p.match_id = m.id and p.side = mine and p.user_id is not null;
  update public.match_players p set user_id = null, answer = null where p.match_id = m.id and p.side = mine;
  for i in 1 .. 2 loop
    update public.match_players p set user_id = ids[i], guest = outside[i],
           answer = coalesce(kept ->> ids[i]::text, case when ids[i] = uid and m.starts_at is not null then 'in' end)
     where p.match_id = m.id and p.side = mine and p.slot = i;
  end loop;
  if m.status = 'choosing' and mine = 'b' then
    update public.matches set status = 'asking' where id = m.id;
    perform public.match_note(m.id, 'crew_match_accepted', public.match_people(m.id, 'a'), uid);
  end if;
  perform public.match_note(m.id, 'crew_match_picked', array(select x from unnest(ids) x where not x = any (was)), uid);
  perform public.match_note(m.id, 'crew_match_swapped', array(select x from unnest(was) x where not x = any (ids)), uid);
  perform public.match_settle(m.id, uid);
  return 'saved';
end $$;
revoke execute on function public.pick_match_pair(uuid, text[], text) from public, anon;
grant execute on function public.pick_match_pair(uuid, text[], text) to authenticated;

/** Inside a Crew, before it's played: puts me with someone else from the four. */
create or replace function public.swap_match_partner(match uuid, partner text)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.matches;
  mate public.match_players;
  other public.match_players;
  mine public.match_players;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches where id = match for update;
  select * into mine from public.match_players where match_id = match and user_id = uid;
  select * into other from public.match_players where match_id = match and user_id = (public.ids_of(array[partner]))[1];
  if m.id is null or m.kind <> 'crew' or m.status not in ('asking', 'on') or mine.user_id is null or mine.guest or other.user_id is null or other.user_id = uid then return 'not_yours'; end if;
  if other.side = mine.side then return 'saved'; end if;
  select * into mate from public.match_players where match_id = match and side = mine.side and slot <> mine.slot;
  if (other.guest and mine.guest) or (mate.guest and exists (select 1 from public.match_players where match_id = match and side = other.side and slot <> other.slot and guest)) then return 'guests'; end if;
  update public.match_players set user_id = null where match_id = match and (side, slot) in ((mate.side, mate.slot), (other.side, other.slot));
  update public.match_players set user_id = other.user_id, guest = other.guest, answer = other.answer where match_id = match and side = mate.side and slot = mate.slot;
  update public.match_players set user_id = mate.user_id, guest = mate.guest, answer = mate.answer where match_id = match and side = other.side and slot = other.slot;
  return 'saved';
end $$;
revoke execute on function public.swap_match_partner(uuid, text) from public, anon;
grant execute on function public.swap_match_partner(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- A day, a club and a booking
-- ---------------------------------------------------------------------------
/** The next two weeks: when all four are free, when my pair is, and who hasn't said. */
create or replace function public.match_free(match uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Europe/London')::date;
  mine text := public.side_of(match, auth.uid());
  people uuid[];
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if mine is null then return null; end if;
  people := public.match_people(match);
  return (
    with f as (select x.day, x.part, x.user_id from public.free_between(people, today, today + 41) x where not public.part_gone(x.day, x.part)),
         s as (select day, part, count(distinct user_id)::int as n, count(distinct user_id) filter (where user_id = any (public.match_people(match, mine)))::int as ours from f group by day, part)
    select jsonb_build_object(
      'all', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'part', part) order by day, array_position(array['morning', 'afternoon', 'evening'], part)) from s where n = 4), '[]'::jsonb),
      'ours', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'part', part) order by day, array_position(array['morning', 'afternoon', 'evening'], part)) from s where ours = 2 and n < 4), '[]'::jsonb),
      'unsaid', public.faces(array(select q from unnest(people) q where not exists (select 1 from f where f.user_id = q)), uid)));
end $$;
revoke execute on function public.match_free(uuid) from public, anon;
grant execute on function public.match_free(uuid) to authenticated;

/** One of the four suggests a club, day and time. Everyone else has to say yes to it. */
create or replace function public.suggest_match_time(match uuid, club_slug text, starts timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.matches;
  club bigint;
  problem text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches where id = match for update;
  if m.id is null or m.status not in ('asking', 'on') or (m.status = 'on' and m.starts_at < now()) then return 'closed'; end if;
  if public.side_of(m.id, uid) is null then return 'not_yours'; end if;
  select id into club from public.clubs c where c.slug = club_slug and public.club_is_listed(c.status);
  problem := public.fixture_date_problem(club, starts);
  if problem is not null then return problem; end if;
  if m.kind = 'league' and (starts at time zone 'Europe/London')::date > (select l.ends_on from public.leagues l where l.id = m.league_id) then return 'league_over'; end if;
  update public.matches set club_id = club, starts_at = starts, suggested_by = uid, status = 'asking', booked_by = null, booked_at = null, booking_url = null,
         tomorrow_at = null, nudged_at = null,
         offered_a = case when public.side_of(m.id, uid) = 'a' then coalesce(offered_a, now()) else offered_a end,
         offered_b = case when public.side_of(m.id, uid) = 'b' then coalesce(offered_b, now()) else offered_b end where id = m.id;
  update public.match_players set answer = case when user_id = uid then 'in' end where match_id = m.id;
  perform public.match_note(m.id, 'crew_match_time', public.match_people(m.id), uid);
  return 'sent';
end $$;
revoke execute on function public.suggest_match_time(uuid, text, timestamptz) from public, anon;
grant execute on function public.suggest_match_time(uuid, text, timestamptz) to authenticated;

/** "I can play" or "I can't". Turning a challenge down as captain, or pulling out before there's a time, uses "no" too. */
create or replace function public.answer_match(match uuid, yes boolean)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.matches;
  res text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches where id = match for update;
  if m.id is null or m.status not in ('choosing', 'asking', 'on') or (m.starts_at is not null and m.starts_at < now()) then return 'closed'; end if;
  if m.status = 'choosing' and not yes and public.captain_of(m.crew_b) = uid then
    update public.matches set status = 'off', off_reason = 'declined' where id = m.id;
    perform public.match_note(m.id, 'crew_match_no', public.match_people(m.id, 'a'), uid);
    return 'declined';
  end if;
  if public.side_of(m.id, uid) is null then return 'not_yours'; end if;
  if yes and m.starts_at is null then return 'no_time'; end if;
  update public.match_players set answer = case when yes then 'in' else 'out' end where match_id = m.id and user_id = uid;
  res := public.match_settle(m.id, uid);
  if not yes then perform public.match_note(m.id, 'crew_match_out', public.match_people(m.id), uid); end if;
  return case when yes and res = 'on' then 'on' when yes then 'in' else 'out' end;
end $$;
revoke execute on function public.answer_match(uuid, boolean) from public, anon;
grant execute on function public.answer_match(uuid, boolean) to authenticated;

/** Tells whoever hasn't answered, at most twice a day. */
create or replace function public.nudge_match(match uuid)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.matches;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches where id = match for update;
  if m.id is null or public.side_of(m.id, uid) is null or m.status not in ('choosing', 'asking') then return 'closed'; end if;
  if m.nudged_at > now() - interval '12 hours' then return 'lately'; end if;
  update public.matches set nudged_at = now() where id = m.id;
  if m.status = 'choosing' then
    perform public.match_note(m.id, 'crew_match_challenge', array[public.captain_of(m.crew_b)], uid);
  else
    perform public.match_note(m.id, case when m.starts_at is null then 'crew_match_picked' else 'crew_match_time' end,
      array(select user_id from public.match_players where match_id = m.id and answer is null and user_id is not null), uid);
  end if;
  return 'sent';
end $$;
revoke execute on function public.nudge_match(uuid) from public, anon;
grant execute on function public.nudge_match(uuid) to authenticated;

/** Calls a match off, or takes a challenge back. The starter or either captain, before it's played. A League match can't be. */
create or replace function public.call_off_match(match uuid)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.matches;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches where id = match for update;
  if m.id is null or m.kind = 'league' or m.status not in ('choosing', 'asking', 'on') then return 'closed'; end if;
  if uid is distinct from m.started_by and uid is distinct from public.captain_of(m.crew_a) and uid is distinct from public.captain_of(m.crew_b) then return 'not_yours'; end if;
  update public.matches set status = 'off', off_reason = 'called_off' where id = m.id;
  perform public.match_note(m.id, 'crew_match_off', public.match_people(m.id) || case when m.status = 'choosing' then array[public.captain_of(m.crew_b)] else '{}'::uuid[] end, uid);
  return 'off';
end $$;
revoke execute on function public.call_off_match(uuid) from public, anon;
grant execute on function public.call_off_match(uuid) to authenticated;

/** One of the four says the court is booked, with the link the others can join from if there is one. */
create or replace function public.book_match(match uuid, link text default null)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.matches;
  url text := nullif(btrim(coalesce(link, '')), '');
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches where id = match for update;
  if m.id is null or m.status not in ('asking', 'on') or m.starts_at is null then return 'closed'; end if;
  if public.side_of(m.id, uid) is null then return 'not_yours'; end if;
  if url is not null and (url !~ '^https://[^\s/]+\.[^\s]+$' or char_length(url) > 500) then return 'link'; end if;
  update public.matches set booked_by = uid, booked_at = now(), booking_url = coalesce(url, booking_url) where id = m.id;
  if m.booked_at is null then perform public.match_note(m.id, 'crew_match_booked', public.match_people(m.id), uid); end if;
  return 'booked';
end $$;
revoke execute on function public.book_match(uuid, text) from public, anon;
grant execute on function public.book_match(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Guests
-- ---------------------------------------------------------------------------
/** People to play as a guest: friends, players from my last few games, and anyone by name. Private players only by their exact username. */
create or replace function public.find_guests(words text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
  q text := lower(ltrim(btrim(coalesce(words, '')), '@'));
  today date := (now() at time zone 'Europe/London')::date;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  return jsonb_build_object(
    'friends', coalesce((select jsonb_agg(public.face(p.id, uid) || jsonb_build_object('free',
          (select to_jsonb(f.day) from public.free_between(array[p.id], today, today + 13) f where not public.part_gone(f.day, f.part) order by f.day limit 1)) order by p.handle)
        from public.profiles p where p.id = any (public.friend_ids(uid)) and public.guest_ok(uid, p.id, us)
         and (q = '' or position(q in lower(p.handle::text)) > 0 or position(q in lower(coalesce(p.display_name, ''))) > 0)), '[]'::jsonb),
    'lately', coalesce((select jsonb_agg(public.face(x.user_id, uid) || jsonb_build_object('club', x.club, 'day', x.day) order by x.day desc) from (
          select distinct on (o.user_id) o.user_id, c.name as club, (g.starts_at at time zone 'Europe/London')::date as day
            from public.game_players me join public.games g on g.id = me.game_id and g.cancelled_at is null and g.starts_at between now() - interval '60 days' and now()
            join public.game_players o on o.game_id = g.id and o.status = 'in' and o.user_id <> uid
            join public.clubs c on c.id = g.club_id join public.profiles p on p.id = o.user_id
           where me.user_id = uid and me.status = 'in' and not o.user_id = any (public.friend_ids(uid)) and public.guest_ok(uid, o.user_id, us)
             and (q = '' or position(q in lower(p.handle::text)) > 0 or position(q in lower(coalesce(p.display_name, ''))) > 0)
           order by o.user_id, g.starts_at desc) x), '[]'::jsonb),
    'others', case when char_length(q) < 2 then '[]'::jsonb else coalesce((select jsonb_agg(public.face(x.id, uid) order by x.o, x.handle) from (
          select p.id, p.handle, case when lower(p.handle::text) = q then 0 when position(q in lower(p.handle::text)) = 1 then 1 else 2 end as o
            from public.profiles p
           where p.id <> uid and not p.id = any (public.friend_ids(uid)) and public.guest_ok(uid, p.id, us)
             and (lower(p.handle::text) = q or (public.board_visible(p.id) and (position(q in lower(p.handle::text)) > 0 or position(q in lower(coalesce(p.display_name, ''))) > 0)))
           order by o, p.handle limit 20) x), '[]'::jsonb) end);
end $$;
revoke execute on function public.find_guests(text) from public, anon;
grant execute on function public.find_guests(text) to authenticated;

/** What someone with a guest link sees before they join. Anyone can open it, so there are first names only and no times. */
create or replace function public.match_link(code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('by', coalesce(p.display_name, p.handle::text), 'crew', c.name, 'head_path', l.head_path,
    'open', m.status in ('asking', 'on') and exists (select 1 from public.match_players x where x.match_id = m.id and x.guest and x.user_id is null))
    from public.matches m join public.crews c on c.id = m.crew_a left join public.profiles p on p.id = m.started_by left join public.player_looks l on l.user_id = p.id
   where m.guest_code = match_link.code and char_length(code) between 6 and 20;
$$;
revoke execute on function public.match_link(text) from public;
grant execute on function public.match_link(text) to anon, authenticated;

create or replace function public.join_match(code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  m public.matches;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches x where x.guest_code = join_match.code for update;
  if m.id is null then return jsonb_build_object('result', 'gone'); end if;
  if public.side_of(m.id, uid) is not null then return jsonb_build_object('result', 'joined', 'id', m.id); end if;
  if m.status not in ('asking', 'on') then return jsonb_build_object('result', 'gone'); end if;
  if m.started_by is null or not public.guest_ok(m.started_by, uid, m.crew_a) then return jsonb_build_object('result', 'not_you'); end if;
  update public.match_players p set user_id = uid where p.match_id = m.id and p.guest and p.user_id is null;
  if not found then return jsonb_build_object('result', 'gone'); end if;
  perform public.match_note(m.id, 'crew_match_guest', array[m.started_by], uid);
  return jsonb_build_object('result', 'joined', 'id', m.id);
end $$;
revoke execute on function public.join_match(text) from public, anon;
grant execute on function public.join_match(text) to authenticated;

-- ---------------------------------------------------------------------------
-- A normal game that becomes a match
-- ---------------------------------------------------------------------------
/** What a game would count as, or null: four players in, all from one Crew (one guest a side at most), or two pairs from two Crews. */
create or replace function public.game_as_match(target_game uuid, viewer uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  g public.games;
  us bigint := public.crew_of(viewer);
  people uuid[];
  mates uuid[];
  others uuid[];
  them bigint;
begin
  select * into g from public.games where id = target_game;
  if us is null or g.id is null or g.cancelled_at is not null or g.starts_at < now() - interval '3 hours' or not public.crew_allowed(viewer)
     or exists (select 1 from public.matches where game_id = g.id) then return null; end if;
  select array_agg(user_id order by created_at) into people from public.game_players where game_id = g.id and status = 'in';
  if coalesce(cardinality(people), 0) <> 4 or not viewer = any (people) then return null; end if;
  select coalesce(array_agg(x) filter (where public.crew_of(x) = us and x <> viewer), '{}'), coalesce(array_agg(x) filter (where public.crew_of(x) is distinct from us), '{}')
    into mates, others from unnest(people) x;
  if cardinality(others) = 2 and public.crew_of(others[1]) = public.crew_of(others[2]) then
    them := public.crew_of(others[1]);
    return jsonb_build_object('kind', 'rival', 'rival', them, 'rival_name', (select name from public.crews where id = them), 'mine', to_jsonb(mates), 'theirs', to_jsonb(others), 'guests', '[]'::jsonb);
  elsif cardinality(others) = 0 then
    return jsonb_build_object('kind', 'crew', 'mine', to_jsonb(array[mates[1]]), 'theirs', to_jsonb(mates[2:3]), 'guests', '[]'::jsonb);
  elsif cardinality(others) = 1 then
    return jsonb_build_object('kind', 'crew', 'mine', to_jsonb(array[mates[1]]), 'theirs', to_jsonb(array[mates[2], others[1]]), 'guests', to_jsonb(others));
  elsif cardinality(others) = 2 and cardinality(mates) = 1 then
    return jsonb_build_object('kind', 'crew', 'mine', to_jsonb(array[others[1]]), 'theirs', to_jsonb(array[mates[1], others[2]]), 'guests', to_jsonb(others));
  end if;
  return null;
end $$;
revoke execute on function public.game_as_match(uuid, uuid) from public, anon, authenticated;

create or replace function public.match_offer(game uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when o is not null then jsonb_build_object('kind', o ->> 'kind', 'rival_name', o ->> 'rival_name',
      'guests', public.faces(array(select x::uuid from jsonb_array_elements_text(o -> 'guests') x), auth.uid())) end
    from (select public.game_as_match(game, auth.uid()) as o) q;
$$;
revoke execute on function public.match_offer(uuid) from public, anon;
grant execute on function public.match_offer(uuid) to authenticated;

create or replace function public.match_from_game(game uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  g public.games;
  o jsonb;
  us bigint;
  new_id uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into g from public.games where id = game for update;
  o := public.game_as_match(game, uid);
  if o is null then return jsonb_build_object('result', 'no'); end if;
  us := public.crew_of(uid);
  insert into public.matches (kind, crew_a, crew_b, status, started_by, club_id, starts_at, suggested_by, booking_url, booked_at, booked_by, game_id)
  values (o ->> 'kind', us, coalesce((o ->> 'rival')::bigint, us), 'on', uid, g.club_id, g.starts_at, g.host, case when g.booking_url ~ '^https://' then g.booking_url end,
          case when g.booking_url is not null or exists (select 1 from public.game_players p where p.game_id = g.id and p.booked) then now() end,
          case when g.booking_url is not null then g.host end, g.id)
  returning id into new_id;
  insert into public.match_players (match_id, side, slot, user_id, guest, answer) values
    (new_id, 'a', 1, uid, false, 'in'),
    (new_id, 'a', 2, (o -> 'mine' ->> 0)::uuid, (o -> 'guests') ? (o -> 'mine' ->> 0), 'in'),
    (new_id, 'b', 1, (o -> 'theirs' ->> 0)::uuid, (o -> 'guests') ? (o -> 'theirs' ->> 0), 'in'),
    (new_id, 'b', 2, (o -> 'theirs' ->> 1)::uuid, (o -> 'guests') ? (o -> 'theirs' ->> 1), 'in');
  perform public.match_check_in(x, g.club_id, s.scanned_at) from unnest(public.match_people(new_id)) x join public.scans s on s.user_id = x and s.club_id = g.club_id and not s.flagged
    where abs(extract(epoch from s.scanned_at - g.starts_at)) <= 3600 * public.setting_int('match.scan_hours', 3);
  perform public.match_note(new_id, 'crew_match_made', public.match_people(new_id), uid);
  return jsonb_build_object('result', 'made', 'id', new_id);
end $$;
revoke execute on function public.match_from_game(uuid) from public, anon;
grant execute on function public.match_from_game(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- The scan and the score
-- ---------------------------------------------------------------------------
/** A scan proves any match this player has at that club within three hours. */
create or replace function public.match_check_in(player uuid, club bigint, at timestamptz)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.matches m set scanned_by = player, scanned_at = at,
         status = case when m.status = 'off' then 'on' else m.status end, off_reason = null
   where m.club_id = club and m.scanned_at is null and (m.status = 'on' or m.off_reason = 'no_scan')
     and exists (select 1 from public.match_players p where p.match_id = m.id and p.user_id = player)
     and abs(extract(epoch from at - m.starts_at)) <= 3600 * public.setting_int('match.scan_hours', 3);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.match_check_in(uuid, bigint, timestamptz) from public, anon, authenticated;

create or replace function public.scans_check_in()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('padelhunt.forecast', true) = 'on' or new.flagged then return null; end if;
  perform public.event_check_in(new.user_id, new.club_id, new.id, new.scanned_at);
  perform public.match_check_in(new.user_id, new.club_id, new.scanned_at);
  return null;
end $$;

/** Adds the score, ours first: [[6,4],[3,6],[10,7]]. Any of the four can. "finished" is false when time ran out. */
create or replace function public.score_match(match uuid, sets jsonb, finished boolean default true)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.matches;
  mine text;
  problem text;
  stored jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches where id = match for update;
  mine := public.side_of(match, uid);
  if m.id is null or mine is null then return 'not_yours'; end if;
  if not (m.status = 'on' or m.off_reason in ('not_played')) or m.starts_at is null or m.starts_at > now() then return 'closed'; end if;
  if m.starts_at < now() - make_interval(days => public.setting_int('match.score_days', 7)) then return 'too_late'; end if;
  if public.match_needs_scan(m) then return 'no_scan'; end if;
  problem := public.score_problem(sets, coalesce(finished, true));
  if problem is not null then return problem; end if;
  stored := public.flip_sets(sets, mine = 'b');
  update public.matches x set status = 'done', off_reason = null, sets = stored, finished = coalesce(score_match.finished, true), winner = public.sets_winner(stored, coalesce(score_match.finished, true)),
         scored_by = uid, scored_side = mine, scored_at = now() where x.id = m.id returning * into m;
  perform public.match_note(m.id, 'crew_match_score', public.match_confirmers(m), uid);
  return 'sent';
end $$;
revoke execute on function public.score_match(uuid, jsonb, boolean) from public, anon;
grant execute on function public.score_match(uuid, jsonb, boolean) to authenticated;

create or replace function public.match_confirmers(m public.matches)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x), '{}') from (
    select distinct q as x from unnest(public.match_people(m.id) || public.captain_of(m.crew_a) || public.captain_of(m.crew_b)) q
     where q is not null and public.can_confirm(m, q)) y;
$$;
revoke execute on function public.match_confirmers(public.matches) from public, anon, authenticated;

/** Confirms a score, or sends back the right one (ours first), which the other side then confirms. */
create or replace function public.answer_match_score(match uuid, sets jsonb default null, finished boolean default true)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.matches;
  mine text;
  stored jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches where id = match for update;
  if m.id is null or not public.can_confirm(m, uid) then return 'not_yours'; end if;
  if sets is null then
    update public.matches set confirmed_by = uid, confirmed_at = now() where id = m.id;
    perform public.match_note(m.id, 'crew_match_counts', public.match_people(m.id), uid);
    return 'confirmed';
  end if;
  if public.score_problem(sets, coalesce(finished, true)) is not null then return public.score_problem(sets, coalesce(finished, true)); end if;
  mine := case m.scored_side when 'a' then 'b' else 'a' end;
  -- What the sender sees first: their own side if they played, otherwise side a inside a Crew and their Crew between two.
  stored := public.flip_sets(sets, coalesce(public.side_of(m.id, uid), case when m.crew_a <> m.crew_b and public.crew_of(uid) = m.crew_b then 'b' else 'a' end) = 'b');
  update public.matches x set sets = stored, finished = coalesce(answer_match_score.finished, true), winner = public.sets_winner(stored, coalesce(answer_match_score.finished, true)),
         scored_by = uid, scored_side = mine, scored_at = now() where x.id = m.id returning * into m;
  perform public.match_note(m.id, 'crew_match_fixed', public.match_confirmers(m), uid);
  return 'sent';
end $$;
revoke execute on function public.answer_match_score(uuid, jsonb, boolean) from public, anon;
grant execute on function public.answer_match_score(uuid, jsonb, boolean) to authenticated;

/** "We didn't play". Someone else from the four can still add a score if that's wrong. */
create or replace function public.match_not_played(match uuid)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  m public.matches;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into m from public.matches where id = match for update;
  if m.id is null or public.side_of(match, uid) is null or m.status <> 'on' or m.starts_at > now() or m.kind = 'league' then return 'closed'; end if;
  update public.matches set status = 'off', off_reason = 'not_played' where id = m.id;
  perform public.match_note(m.id, 'crew_match_unplayed', public.match_people(m.id), uid);
  return 'off';
end $$;
revoke execute on function public.match_not_played(uuid) from public, anon;
grant execute on function public.match_not_played(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Tables: best six of the last ten, by Season
-- ---------------------------------------------------------------------------
/**
 * Every counted result as one row for each player on it who isn't a guest. For "crew" pass the same Crew twice.
 */
create or replace function public.match_rows(which text, us bigint, them bigint, season date)
returns table (match_id uuid, at timestamptz, user_id uuid, crew_id bigint, r text, pts integer, sets_up integer, games_up integer)
language sql stable security definer set search_path = '' as $$
  select m.id, m.starts_at, p.user_id, case p.side when 'a' then m.crew_a else m.crew_b end,
         case when m.winner = 'draw' then 'd' when m.winner = p.side then 'w' else 'l' end,
         case when m.winner = 'draw' then 1 when m.winner = p.side then 3 else 0 end,
         case p.side when 'a' then t.sets_a - t.sets_b else t.sets_b - t.sets_a end,
         case p.side when 'a' then t.games_a - t.games_b else t.games_b - t.games_a end
    from public.matches m join public.match_players p on p.match_id = m.id and p.user_id is not null and not p.guest
    cross join lateral public.sets_tally(m.sets, m.finished) t
   where m.kind = which and m.status = 'done' and m.confirmed_at is not null
     and ((m.crew_a = us and m.crew_b = them) or (m.crew_a = them and m.crew_b = us))
     and public.season_start((m.starts_at at time zone 'Europe/London')::date) = season;
$$;
revoke execute on function public.match_rows(text, bigint, bigint, date) from public, anon, authenticated;

/** Ranks the players in a Crew or Rivals table. `form` is oldest first, and `counts` says which of them are in the best six. */
create or replace function public.match_standings(which text, us bigint, them bigint, season date)
returns table (user_id uuid, crew_id bigint, pts integer, played integer, form jsonb, rnk integer)
language sql stable security definer set search_path = '' as $$
  with r as (select x.*, row_number() over (partition by x.user_id order by x.at desc, x.match_id) as age from public.match_rows(which, us, them, season) x),
       ten as (select r.*, row_number() over (partition by r.user_id order by r.pts desc, r.at desc, r.match_id) as best from r where r.age <= public.setting_int('table.last', 10)),
       t as (
         select ten.user_id, coalesce(sum(ten.pts) filter (where ten.best <= b.n), 0)::int as pts, count(*)::int as played, count(*) filter (where ten.r = 'w')::int as wins,
                sum(ten.sets_up)::int as sets_up, sum(ten.games_up)::int as games_up,
                jsonb_agg(jsonb_build_object('r', ten.r, 'counts', ten.best <= b.n) order by ten.at, ten.match_id) as form
           from ten cross join (select public.setting_int('table.best', 6) as n) b group by ten.user_id),
       people as (select cm.user_id, cm.crew_id from public.crew_members cm where cm.crew_id in (us, them) and cm.left_at is null)
  select p.user_id, p.crew_id, coalesce(t.pts, 0), coalesce(t.played, 0), coalesce(t.form, '[]'::jsonb),
         rank() over (order by coalesce(t.pts, 0) desc, coalesce(t.wins, 0) desc, coalesce(t.sets_up, 0) desc, coalesce(t.games_up, 0) desc)::int
    from people p left join t on t.user_id = p.user_id
   where t.user_id is not null or which = 'crew';
$$;
revoke execute on function public.match_standings(text, bigint, bigint, date) from public, anon, authenticated;

create or replace function public.board_rows(which text, us bigint, them bigint, season date, viewer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.face(s.user_id, viewer, public.can_name(viewer, s.user_id))
           || jsonb_build_object('ours', s.crew_id = us, 'rank', s.rnk, 'pts', s.pts, 'played', s.played, 'form', s.form) order by s.rnk, s.user_id = viewer desc, s.user_id), '[]'::jsonb)
    from public.match_standings(which, us, them, season) s;
$$;
revoke execute on function public.board_rows(text, bigint, bigint, date, uuid) from public, anon, authenticated;

/** One Crew's points against a Rival this Season: its best six results from the last ten between them. */
create or replace function public.rival_points(us bigint, them bigint, season date, out ours integer, out theirs integer, out played integer, out form jsonb)
language sql stable security definer set search_path = '' as $$
  with m as (select x.id, x.starts_at, case when x.winner = 'draw' then 'd' when (x.winner = 'a') = (x.crew_a = us) then 'w' else 'l' end as r
               from public.matches x where x.kind = 'rival' and x.status = 'done' and x.confirmed_at is not null
                and ((x.crew_a = us and x.crew_b = them) or (x.crew_a = them and x.crew_b = us))
                and public.season_start((x.starts_at at time zone 'Europe/London')::date) = season),
       ten as (select * from m order by starts_at desc, id limit (select public.setting_int('table.last', 10))),
       p as (select *, case r when 'w' then 3 when 'd' then 1 else 0 end as a, case r when 'l' then 3 when 'd' then 1 else 0 end as b from ten),
       q as (select *, row_number() over (order by a desc, starts_at desc, id) as na, row_number() over (order by b desc, starts_at desc, id) as nb from p)
  select coalesce(sum(a) filter (where na <= public.setting_int('table.best', 6)), 0)::int, coalesce(sum(b) filter (where nb <= public.setting_int('table.best', 6)), 0)::int,
         (select count(*)::int from m), coalesce(jsonb_agg(jsonb_build_object('r', r, 'counts', na <= public.setting_int('table.best', 6)) order by starts_at, id), '[]'::jsonb) from q;
$$;
revoke execute on function public.rival_points(bigint, bigint, date) from public, anon, authenticated;

/** Matches that need me, first those waiting on my answer. */
create or replace function public.matches_for(player uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.id, m.kind, m.status, m.crew_a, m.crew_b, m.starts_at, m.scored_at, m.created_at, m as whole, p.side, p.answer from public.matches m left join public.match_players p on p.match_id = m.id and p.user_id = player
     where (p.user_id is not null or public.crew_of(player) in (m.crew_a, m.crew_b))
       and (m.status in ('choosing', 'asking', 'on') or (m.status = 'done' and m.confirmed_at is null)))
  select jsonb_build_object(
    'to_confirm', coalesce((select jsonb_agg(public.match_view(x.id, player) order by x.scored_at) from mine x where x.status = 'done' and public.can_confirm(x.whole, player)), '[]'::jsonb),
    'to_pick', coalesce((select jsonb_agg(public.match_view(x.id, player) order by x.created_at) from mine x where x.status = 'choosing' and x.crew_b = public.crew_of(player) and public.captain_of(x.crew_b) = player), '[]'::jsonb),
    'to_answer', coalesce((select jsonb_agg(public.match_view(x.id, player) order by x.starts_at) from mine x where x.status = 'asking' and x.side is not null and x.answer is null and x.starts_at > now()), '[]'::jsonb),
    'to_score', coalesce((select jsonb_agg(public.match_view(x.id, player) order by x.starts_at) from mine x where x.status = 'on' and x.side is not null and x.starts_at < now() - interval '1 hour'), '[]'::jsonb),
    'coming', coalesce((select jsonb_agg(public.match_view(y.id, player) order by y.starts_at) from (select x.id, x.starts_at from mine x where x.status = 'on' and x.starts_at > now() - interval '1 hour' order by x.side is null, x.starts_at limit 10) y), '[]'::jsonb),
    'waiting', coalesce((select jsonb_agg(public.match_view(y.id, player) order by y.created_at desc) from (select x.id, x.created_at from mine x where x.side is not null
        and (x.status = 'choosing' or (x.status = 'asking' and (x.starts_at is null or x.answer is not null))) order by x.created_at desc limit 20) y), '[]'::jsonb));
$$;
revoke execute on function public.matches_for(uuid) from public, anon, authenticated;

create or replace function public.my_matches()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return public.matches_for(auth.uid());
end $$;
revoke execute on function public.my_matches() from public, anon;
grant execute on function public.my_matches() to authenticated;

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
    'ended', case when not exists (select 1 from public.crew_seasons_seen s where s.user_id = uid and s.season = before) and exists (select 1 from public.match_rows('crew', us, us, before))
                  then public.season_view(before) || jsonb_build_object('rows', public.board_rows('crew', us, us, before, uid)) end);
end $$;
revoke execute on function public.crew_board() from public, anon;
grant execute on function public.crew_board() to authenticated;

/** Every Rival, soonest match first. A Crew becomes one once a match with it is set or played. */
create or replace function public.my_rivals()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
  season date := public.season_start((now() at time zone 'Europe/London')::date);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('crew', public.crew_card(r.them, uid), 'ours', p.ours, 'theirs', p.theirs, 'played', p.played, 'next', r.next)
                                    order by r.next nulls last, p.played desc, r.them)
      from (select case when m.crew_a = us then m.crew_b else m.crew_a end as them, min(m.starts_at) filter (where m.status = 'on' and m.starts_at > now()) as next
              from public.matches m where m.kind = 'rival' and us in (m.crew_a, m.crew_b) and (m.status = 'on' or (m.status = 'done' and m.confirmed_at is not null)) group by 1) r
      cross join lateral public.rival_points(us, r.them, season) p), '[]'::jsonb);
end $$;
revoke execute on function public.my_rivals() from public, anon;
grant execute on function public.my_rivals() to authenticated;

/** One Rival's table: both Crews' points, then the players from both, and the next match between us. */
create or replace function public.rival_board(crew bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  us bigint;
  season date := public.season_start((now() at time zone 'Europe/London')::date);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  if us is null or crew = us or not exists (select 1 from public.matches m where m.kind = 'rival' and us in (m.crew_a, m.crew_b) and crew in (m.crew_a, m.crew_b) and m.status in ('on', 'done')) then return null; end if;
  return (select jsonb_build_object('season', public.season_view(season), 'us', public.crew_card(us, uid), 'them', public.crew_card(crew, uid),
      'ours', p.ours, 'theirs', p.theirs, 'played', p.played, 'form', p.form, 'rows', public.board_rows('rival', us, crew, season, uid),
      'next', (select public.match_view(m.id, uid) from public.matches m where m.kind = 'rival' and us in (m.crew_a, m.crew_b) and crew in (m.crew_a, m.crew_b) and m.status = 'on' and m.starts_at > now() order by m.starts_at limit 1),
      'recent', coalesce((select jsonb_agg(public.match_view(x.id, uid) order by x.starts_at desc) from (
          select m.id, m.starts_at from public.matches m where m.kind = 'rival' and us in (m.crew_a, m.crew_b) and crew in (m.crew_a, m.crew_b) and m.status = 'done' order by m.starts_at desc limit 20) x), '[]'::jsonb))
    from public.rival_points(us, crew, season) p);
end $$;
revoke execute on function public.rival_board(bigint) from public, anon;
grant execute on function public.rival_board(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Leaving, merging, tidying
-- ---------------------------------------------------------------------------
/** Someone who leaves their Crew gives up their place in its matches that aren't played yet. */
create or replace function public.matches_on_leave()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  if new.left_at is null or old.left_at is not null then return null; end if;
  for m in update public.match_players p set user_id = null, answer = null from public.matches x
            where x.id = p.match_id and p.user_id = new.user_id and not p.guest and x.status in ('choosing', 'asking', 'on') and (x.starts_at is null or x.starts_at > now())
              and new.crew_id = case p.side when 'a' then x.crew_a else x.crew_b end
            returning x.id loop
    perform public.match_settle(m.id, new.user_id);
    perform public.match_note(m.id, 'crew_match_gap', public.match_people(m.id), new.user_id);
  end loop;
  return null;
end $$;
create trigger matches_on_leave after update of left_at on public.crew_members for each row execute function public.matches_on_leave();

/** Runs every hour: closes what ran out, asks for scores, and lets a score nobody answered count. */
create or replace function public.match_jobs(at timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  local_now timestamp := at at time zone 'Europe/London';
  m record;
  n integer := 0;
begin
  for m in update public.matches set status = 'off', off_reason = 'no_answer'
            where kind <> 'league' and ((status = 'asking' and starts_at < at) or (status in ('choosing', 'asking') and starts_at is null and updated_at < at - make_interval(days => public.setting_int('match.answer_days', 14))))
            returning id loop n := n + 1; end loop;
  for m in update public.matches x set status = 'off', off_reason = 'no_scan'
            where x.status = 'on' and x.kind <> 'league' and x.starts_at < at - make_interval(hours => public.setting_int('match.scan_hours', 3)) and public.match_needs_scan(x)
            returning x.id loop
    perform public.match_note(m.id, 'crew_match_unscanned', public.match_people(m.id), null);
    n := n + 1;
  end loop;
  update public.matches set status = 'off', off_reason = 'no_score'
   where status = 'on' and kind <> 'league' and starts_at < at - make_interval(days => public.setting_int('match.score_days', 7));
  for m in update public.matches set confirmed_at = at where status = 'done' and confirmed_at is null and scored_at < at - make_interval(days => public.setting_int('match.auto_days', 7)) returning id loop
    perform public.match_note(m.id, 'crew_match_counts', public.match_people(m.id), null);
    n := n + 1;
  end loop;
  -- The captain has had two days: tell the players who can confirm it now.
  for m in select x.id, x.scored_by, x as r from public.matches x where x.status = 'done' and x.confirmed_at is null and x.last_call_at is null and x.scored_at < at - make_interval(days => public.setting_int('match.captain_days', 2)) loop
    update public.matches set last_call_at = at where id = m.id;
    perform public.match_note(m.id, 'crew_match_score', public.match_confirmers(m.r), m.scored_by);
  end loop;
  if extract(hour from local_now) < 9 or extract(hour from local_now) >= 21 then return n; end if;
  for m in update public.matches set tomorrow_at = at where status = 'on' and tomorrow_at is null and (starts_at at time zone 'Europe/London')::date = local_now::date + 1 and created_at < at - interval '3 hours' returning id loop
    perform public.match_note(m.id, 'crew_match_tomorrow', public.match_people(m.id), null);
    n := n + 1;
  end loop;
  -- Two hours after the start, and once more with two days left.
  for m in update public.matches x set asked_score_at = at
            where x.status = 'on' and not public.match_needs_scan(x) and x.starts_at < at - interval '2 hours'
              and (x.asked_score_at is null or (x.starts_at < at - make_interval(days => public.setting_int('match.score_days', 7) - 2) and x.asked_score_at < x.starts_at + interval '3 days'))
            returning x.id, x.starts_at loop
    perform public.match_note(m.id, case when m.starts_at < at - interval '3 days' then 'crew_match_unscored' else 'crew_match_how' end, public.match_people(m.id), null);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.match_jobs(timestamptz) from public, anon, authenticated;
select cron.schedule('match-jobs', '12 * * * *', $$select public.match_jobs()$$);

create or replace function public.move_crew_games_on_merge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.crew_matches set club_id = new.merged_into where club_id = new.id;
  update public.crew_fixture_dates set club_id = new.merged_into where club_id = new.id;
  update public.matches set club_id = new.merged_into where club_id = new.id;
  return new;
end $$;

/** When people are free, leaving out any part of a day they already have a game or a match in. */
create or replace function public.free_between(people uuid[], from_day date, to_day date)
returns table (user_id uuid, day date, part text) language sql stable security definer set search_path = '' as $$
  with marked as (
    select s.user_id, s.day, s.part from public.free_slots s
     where s.user_id = any (people) and s.day between from_day and to_day
    union
    select w.user_id, d::date, w.part
      from public.free_weekly w
      join generate_series(from_day::timestamp, to_day::timestamp, interval '1 day') d on extract(isodow from d) = w.weekday
     where w.user_id = any (people)
  )
  select m.user_id, m.day, m.part from marked m
   where not exists (select 1 from public.game_players gp join public.games g on g.id = gp.game_id
                      where gp.user_id = m.user_id and gp.status = 'in' and g.cancelled_at is null
                        and (g.starts_at at time zone 'Europe/London')::date = m.day and public.day_part(g.starts_at) = m.part)
     and not exists (select 1 from public.match_players mp join public.matches x on x.id = mp.match_id
                      where mp.user_id = m.user_id and x.status = 'on'
                        and (x.starts_at at time zone 'Europe/London')::date = m.day and public.day_part(x.starts_at) = m.part);
$$;

-- ---------------------------------------------------------------------------
-- What each message says
-- ---------------------------------------------------------------------------
alter table public.player_notifications drop constraint player_notifications_kind_check;
alter table public.player_notifications add constraint player_notifications_kind_check check (kind in (
  'club_joined', 'prize_held', 'prize_expiring', 'prize_released', 'crown_won', 'crown_on_board', 'crown_nudge', 'report_fixed', 'crew_invite', 'crew_joined',
  'crew_quest_done', 'crew_name_removed', 'game_invite', 'game_interest', 'game_in', 'game_out', 'game_changed', 'game_cancelled', 'game_tomorrow', 'game_on',
  'friend_request', 'friend_accepted', 'game_match', 'game_court_ask', 'game_court_yes', 'court_free', 'crew_score', 'crew_score_fixed', 'crew_challenge',
  'crew_challenge_yes', 'crew_challenge_no', 'crew_challenge_dates', 'crew_fixture_ask', 'crew_fixture_off', 'crew_fixture_score', 'crew_fixture_tomorrow', 'crew_season',
  'event_new', 'event_invite', 'event_place', 'event_offer', 'event_tomorrow', 'event_changed', 'event_off', 'event_message', 'event_removed',
  -- New here, and in the next few migrations.
  'crew_match_challenge', 'crew_match_picked', 'crew_match_accepted', 'crew_match_swapped', 'crew_match_no', 'crew_match_time', 'crew_match_on', 'crew_match_out', 'crew_match_off',
  'crew_match_booked', 'crew_match_guest', 'crew_match_made', 'crew_match_score', 'crew_match_fixed', 'crew_match_counts', 'crew_match_unplayed', 'crew_match_unscanned', 'crew_match_gap',
  'crew_match_tomorrow', 'crew_match_how', 'crew_match_unscored', 'crew_match_soon', 'crew_level', 'crew_league_open', 'crew_league_on', 'crew_league_won', 'crew_league_over',
  'game_soon', 'game_how', 'event_soon', 'event_last_call', 'season_won', 'season_over', 'season_coin'));

/** "7pm" or "7:30pm". */
create or replace function public.clock(at timestamptz)
returns text language sql stable set search_path = '' as $$
  select to_char(t, case when extract(minute from t) = 0 then 'FMHH12am' else 'FMHH12:MIam' end) from (select at at time zone 'Europe/London' as t) x;
$$;
create or replace function public.match_message(note text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  with x as (
    select m.*, coalesce('@' || by.handle::text, 'Someone') as who, by.handle is not null as known, c.name as club, public.game_when(m.starts_at) as at_text,
           coalesce(o.name, 'Another Crew') as rival,
           ((m.starts_at + make_interval(days => public.setting_int('match.score_days', 7))) at time zone 'Europe/London')::date as score_by
      from public.matches m left join public.clubs c on c.id = m.club_id left join public.profiles by on by.id = (extra ->> 'by')::uuid
      left join public.crews o on o.id = case when public.crew_of(player) = m.crew_a then m.crew_b else m.crew_a end
     where m.id = (extra ->> 'match_id')::uuid)
  select t || jsonb_build_object('url', case when note in ('crew_match_soon') then '/scan' else '/match/' || x.id end) from x cross join lateral (select case
    when note = 'crew_match_challenge' and x.status = 'choosing' then jsonb_build_object('title', x.rival || ' want a match', 'body', 'Pick your two players.')
    when note = 'crew_match_picked' and x.status in ('choosing', 'asking', 'on') then jsonb_build_object('title', 'You''re in a ' || case x.kind when 'crew' then 'Crew Match' when 'rival' then 'Rival match' else 'League match' end, 'body', x.who || ' picked you to play.')
    when note = 'crew_match_accepted' and x.status = 'asking' then jsonb_build_object('title', x.rival || ' said yes', 'body', 'They''ve picked their two. Suggest a time.')
    when note = 'crew_match_swapped' then jsonb_build_object('title', 'You''re not playing this one', 'body', x.who || ' put someone else in.')
    when note = 'crew_match_no' then jsonb_build_object('title', 'Not this time', 'body', x.rival || ' can''t play this one.')
    when note = 'crew_match_time' and x.status = 'asking' and x.starts_at is not null then jsonb_build_object('title', x.who || ' suggests a time', 'body', x.at_text || ' at ' || x.club || '.')
    when note = 'crew_match_on' and x.status = 'on' then jsonb_build_object('title', 'All four are in', 'body', x.at_text || ' at ' || x.club || '.')
    when note = 'crew_match_out' and x.status in ('asking', 'on') then jsonb_build_object('title', x.who || ' can''t play', 'body', 'Suggest another time, or swap a player.')
    when note = 'crew_match_off' then jsonb_build_object('title', 'Match called off', 'body', x.who || ' called it off.')
    when note = 'crew_match_booked' and x.status = 'on' then jsonb_build_object('title', 'Court booked', 'body', x.at_text || ' at ' || x.club || '.')
    when note = 'crew_match_guest' then jsonb_build_object('title', x.who || ' joined your match', 'body', 'They opened your link.')
    when note = 'crew_match_made' then jsonb_build_object('title', 'Your game is a Crew Match now', 'body', x.at_text || ' at ' || x.club || '.')
    when note = 'crew_match_score' and x.status = 'done' and x.confirmed_at is null then jsonb_build_object('title', x.who || ' added a score', 'body', 'Check it and confirm.')
    when note = 'crew_match_fixed' and x.status = 'done' and x.confirmed_at is null then jsonb_build_object('title', x.who || ' fixed the score', 'body', 'Check it and confirm.')
    when note = 'crew_match_counts' then (select case when x.winner = 'draw' then jsonb_build_object('title', 'Your draw is confirmed', 'body', case when p.guest then 'Thanks for playing.' else '1 point.' end)
             when x.winner = p.side then jsonb_build_object('title', 'Your win is confirmed', 'body', case when p.guest then 'Thanks for playing.' when x.kind = 'crew' then '3 points in your Crew table.' else '3 points for your Crew.' end)
             else jsonb_build_object('title', 'Your score is confirmed', 'body', 'Play again and take one back.') end from public.match_players p where p.match_id = x.id and p.user_id = player)
    when note = 'crew_match_unplayed' and x.status = 'off' then jsonb_build_object('title', x.who || ' says you didn''t play', 'body', 'If you did, add the score.')
    when note = 'crew_match_unscanned' and x.status = 'off' then jsonb_build_object('title', 'Nobody scanned in', 'body', 'So this match doesn''t count.')
    when note = 'crew_match_gap' then jsonb_build_object('title', 'Your match needs a player', 'body', 'Someone has left their Crew.')
    when note = 'crew_match_tomorrow' and x.status = 'on' then jsonb_build_object('title', 'You''re playing tomorrow', 'body', x.club || ', ' || x.at_text || '.')
    when note = 'crew_match_how' and x.status = 'on' then jsonb_build_object('title', 'How did it go?', 'body', 'Add the score.')
    when note = 'crew_match_unscored' and x.status = 'on' then jsonb_build_object('title', 'Your match needs a score', 'body', 'Add it by ' || to_char(x.score_by, 'FMDD FMMonth') || '.')
    when note = 'crew_match_soon' and x.status = 'on' and x.starts_at > now() then case extra ->> 'stage'
        when '10' then jsonb_build_object('title', 'Ten minutes to go', 'body', 'Scan in at ' || x.club || '.')
        else jsonb_build_object('title', 'Your match is at ' || public.clock(x.starts_at), 'body', 'Scan in when you get to ' || x.club || '.') end
  end as t) y where t is not null;
$$;

revoke execute on function public.match_message(text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.calendar_message(kind text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when kind in ('game_match', 'court_free', 'game_court_ask', 'game_court_yes') then public.court_message(kind, player, extra)
              when kind like 'crew_match%' then public.match_message(kind, player, extra)
              when kind like 'crew%' then public.crew_game_message(kind, player, extra)
              when kind like 'event%' then public.event_message_words(kind, player, extra) end;
$$;

-- ---------------------------------------------------------------------------
-- Scores added since migration 61 come along
-- ---------------------------------------------------------------------------
create temporary table moved_scores as select id as old_id, gen_random_uuid() as id from public.crew_matches;
insert into public.matches (id, kind, crew_a, crew_b, status, started_by, club_id, starts_at, sets, finished, winner, scored_by, scored_side, scored_at, confirmed_at, created_at)
  select v.id, 'crew', m.crew_id, m.crew_id, 'done', m.added_by, m.club_id, (m.played_on + time '12:00') at time zone 'Europe/London', m.sets, m.finished, m.winner, m.added_by,
         case m.waiting_on when 'a' then 'b' else 'a' end, m.scored_at, case when public.score_counts(m.scored_at, m.agreed_at) then coalesce(m.agreed_at, now()) end, m.created_at
    from public.crew_matches m join moved_scores v on v.old_id = m.id;
insert into public.match_players (match_id, side, slot, user_id, answer)
  select v.id, p.side, p.slot, p.who, 'in' from moved_scores v join public.crew_matches m on m.id = v.old_id
    cross join lateral (values ('a', 1, m.a1), ('a', 2, m.a2), ('b', 1, m.b1), ('b', 2, m.b2)) p(side, slot, who);
drop table moved_scores;

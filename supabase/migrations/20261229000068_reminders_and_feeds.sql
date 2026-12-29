-- Reminders to scan, a wider window for events, and the pages that pull it all together (Sam, 29 Dec).
--   * 30 and 10 minutes before every planned game, Crew Match and event, everyone playing is told to scan in. It stops
--     for someone who already has. This takes the place of the message as a game starts.
--   * An event scan counts from an hour before the start to an hour after the end, and Double XP covers the same time.
--     Someone who hasn't scanned by the end is told they still can.
--   * Matches are on the calendar and Home. A game that became a match is only shown once, as the match.

update public.settings set value = '60', description = 'Minutes before an event that a scan counts for it' where key = 'events.scan_early_minutes';
insert into public.settings (key, value, description, is_public) values
  ('events.scan_early_minutes', '60', 'Minutes before an event that a scan counts for it', false),
  ('events.scan_late_minutes', '60', 'Minutes after an event that a scan still counts for it', false)
on conflict (key) do nothing;

create or replace function public.event_scan_from(e public.club_events)
returns timestamptz language sql stable security definer set search_path = '' as $$ select e.starts_at - make_interval(mins => public.setting_int('events.scan_early_minutes', 60)) $$;
create or replace function public.event_scan_until(e public.club_events)
returns timestamptz language sql stable security definer set search_path = '' as $$ select e.ends_at + make_interval(mins => public.setting_int('events.scan_late_minutes', 60)) $$;
revoke execute on function public.event_scan_from(public.club_events) from public, anon, authenticated;
revoke execute on function public.event_scan_until(public.club_events) from public, anon, authenticated;

create or replace function public.event_check_in(player uuid, club bigint, scan bigint, at timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare n integer;
begin
  insert into public.club_event_scans (event_id, user_id, scan_id, first_visit)
    select e.id, player, scan, not exists (select 1 from public.scans s where s.user_id = player and s.club_id = club and s.id <> scan and not s.flagged)
      from public.club_events e join public.club_event_people p on p.event_id = e.id and p.user_id = player and p.state = 'going'
     where e.club_id = club and e.status = 'live'
       and at between public.event_scan_from(e) and public.event_scan_until(e)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.event_view(target_event uuid, viewer uuid, here geography)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select jsonb_build_object(
    'id', e.id, 'kind', e.kind, 'title', e.title, 'details', e.details, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
    'day', (e.starts_at at time zone 'Europe/London')::date, 'part', public.day_part(e.starts_at),
    'level', e.level, 'adults_only', e.adults_only, 'booking', e.booking, 'booking_url', e.booking_url, 'price_pence', e.price_pence,
    'places', e.places, 'taken', case when e.booking = 'list' then public.event_taken(e.id) end,
    'waiting', (select count(*)::int from public.club_event_people w where w.event_id = e.id and w.state = 'waiting'),
    'off', e.status = 'off', 'off_message', e.off_message, 'over', e.ends_at < now(),
    'scan_open', now() between public.event_scan_from(e) and public.event_scan_until(e), 'scan_until', public.event_scan_until(e), 'weekly', e.repeats,
    'double_xp', exists (select 1 from public.club_boosts b where b.event_id = e.id),
    'gold', public.club_tier(c.id) = 'gold',
    'club', jsonb_build_object('slug', c.slug, 'name', c.name, 'town', c.town, 'can_scan', c.partner_status = 'active'),
    'metres', round(extensions.st_distance(c.location, here)),
    'bagged', exists (select 1 from public.scans s where s.user_id = viewer and s.club_id = c.id and not s.flagged),
    'im_free', exists (select 1 from public.free_between(array[viewer], (e.starts_at at time zone 'Europe/London')::date, (e.starts_at at time zone 'Europe/London')::date) f
                        where f.part = public.day_part(e.starts_at)),
    'mine', (select case when p.state = 'offered' and p.offered_until <= now() then 'out' else p.state end from public.club_event_people p where p.event_id = e.id and p.user_id = viewer),
    'offered_until', (select p.offered_until from public.club_event_people p where p.event_id = e.id and p.user_id = viewer and p.state = 'offered'),
    'scanned', exists (select 1 from public.club_event_scans s where s.event_id = e.id and s.user_id = viewer),
    'going', (select count(*)::int from public.club_event_people p where p.event_id = e.id and p.state = 'going'),
    'friends', public.faces((select coalesce(array_agg(p.user_id), '{}') from public.club_event_people p
                              where p.event_id = e.id and p.state = 'going' and p.user_id = any (public.circle_of(viewer))), viewer))
  from public.club_events e join public.clubs c on c.id = e.club_id
  where e.id = target_event and e.status <> 'draft' and public.club_is_listed(c.status);
$$;

/** Double XP on an event always covers the time a scan counts for it, also when the event moves. */
create or replace function public.event_boost_window()
returns trigger language plpgsql security definer set search_path = '' as $$
declare e public.club_events;
begin
  if new.event_id is null then return new; end if;
  select * into e from public.club_events where id = new.event_id;
  if e.id is not null then new.starts_at := public.event_scan_from(e); new.ends_at := public.event_scan_until(e); end if;
  return new;
end $$;
create trigger club_boosts_event_window before insert or update on public.club_boosts for each row execute function public.event_boost_window();
create or replace function public.event_moves_boost()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.club_boosts set starts_at = starts_at where event_id = new.id;
  return null;
end $$;
create trigger club_events_move_boost after update of starts_at, ends_at on public.club_events for each row
  when (new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at) execute function public.event_moves_boost();
revoke execute on function public.event_boost_window() from public, anon, authenticated;
revoke execute on function public.event_moves_boost() from public, anon, authenticated;
update public.club_boosts set starts_at = starts_at where event_id is not null and ends_at > now();

-- ---------------------------------------------------------------------------
-- Thirty and ten minutes before
-- ---------------------------------------------------------------------------
-- One row for each reminder sent, so nobody gets one twice. A new time is a new row.
create table public.scan_reminders (
  ref uuid not null,
  starts_at timestamptz not null,
  stage text not null check (stage in ('30', '10', 'last')),
  sent_at timestamptz not null default now(),
  primary key (ref, starts_at, stage)
);
alter table public.scan_reminders enable row level security;
revoke all on public.scan_reminders from anon, authenticated;

/** Runs every minute. Only at clubs with a code to scan. */
create or replace function public.send_scan_reminders(at timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  x record;
  p uuid;
  n integer := 0;
begin
  for x in
    with soon as (
      select 'game' as kind, g.id, g.starts_at, g.club_id, array(select user_id from public.game_players where game_id = g.id and status = 'in') as people
        from public.games g where g.cancelled_at is null and g.starts_at > at and g.starts_at <= at + interval '30 minutes' and not exists (select 1 from public.matches m where m.game_id = g.id)
      union all
      select 'match', m.id, m.starts_at, m.club_id, public.match_people(m.id) from public.matches m where m.status = 'on' and m.starts_at > at and m.starts_at <= at + interval '30 minutes'
      union all
      select 'event', e.id, e.starts_at, e.club_id, array(select user_id from public.club_event_people where event_id = e.id and state = 'going')
        from public.club_events e where e.status = 'live' and e.starts_at > at and e.starts_at <= at + interval '30 minutes'
      union all
      select 'last', e.id, e.starts_at, e.club_id, array(select q.user_id from public.club_event_people q where q.event_id = e.id and q.state = 'going' and not exists (select 1 from public.club_event_scans s where s.event_id = e.id and s.user_id = q.user_id))
        from public.club_events e where e.status = 'live' and e.ends_at <= at and e.ends_at > at - interval '15 minutes'),
    due as (select s.*, case when s.kind = 'last' then 'last' when s.starts_at <= at + interval '10 minutes' then '10' else '30' end as stage from soon s join public.clubs c on c.id = s.club_id and c.partner_status = 'active'),
    sent as (insert into public.scan_reminders (ref, starts_at, stage, sent_at) select id, starts_at, stage, at from due on conflict do nothing returning ref, stage)
    select d.* from due d join sent on sent.ref = d.id and sent.stage = d.stage
  loop
    foreach p in array x.people loop
      -- Someone who's scanned there in the last three hours is done.
      continue when exists (select 1 from public.scans s where s.user_id = p and s.club_id = x.club_id and not s.flagged and s.scanned_at > at - interval '3 hours' and s.scanned_at <= at) and x.kind <> 'last';
      perform public.add_note(p, case x.kind when 'game' then 'game_soon' when 'match' then 'crew_match_soon' when 'event' then 'event_soon' else 'event_last_call' end,
        case x.kind when 'game' then jsonb_build_object('game_id', x.id, 'stage', x.stage) when 'match' then jsonb_build_object('match_id', x.id, 'stage', x.stage) else jsonb_build_object('event_id', x.id, 'stage', x.stage) end);
      n := n + 1;
    end loop;
  end loop;
  delete from public.scan_reminders where sent_at < at - interval '7 days';
  return n;
end $$;
revoke execute on function public.send_scan_reminders(timestamptz) from public, anon, authenticated;

select cron.unschedule('padelhunt-game-start');
select cron.schedule('scan-reminders', '* * * * *', $$select public.send_scan_reminders()$$);
drop trigger games_new_start on public.games;
drop function public.games_new_start();
drop function public.game_start_notes(timestamptz);

create or replace function public.game_jobs(at timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  local_now timestamp := at at time zone 'Europe/London';
  g record;
  p record;
  n integer := 0;
begin
  delete from public.game_guests x using public.games gm where gm.id = x.game_id and gm.starts_at < at - interval '30 days';
  if extract(hour from local_now) < 9 or extract(hour from local_now) >= 21 then return 0; end if;
  for g in update public.games set reminded_at = at
            where cancelled_at is null and reminded_at is null
              and (starts_at at time zone 'Europe/London')::date = local_now::date + 1
              and not exists (select 1 from public.matches m where m.game_id = games.id)
              and created_at < at - interval '3 hours'   -- no reminder for a game only just planned
            returning id loop
    for p in select user_id from public.game_players where game_id = g.id and status = 'in' loop
      perform public.add_note(p.user_id, 'game_tomorrow', jsonb_build_object('game_id', g.id));
      n := n + 1;
    end loop;
  end loop;
  -- A couple of hours after the start: how did it go?
  for g in update public.games x set asked_score_at = at
            where x.cancelled_at is null and x.asked_score_at is null and x.starts_at < at - interval '2 hours' and x.starts_at > at - interval '1 day'
              and not exists (select 1 from public.matches m where m.game_id = x.id) and not exists (select 1 from public.game_scores s where s.game_id = x.id)
              and (select count(*) from public.game_players q where q.game_id = x.id and q.status = 'in') >= 2 returning x.id loop
    for p in select user_id from public.game_players where game_id = g.id and status = 'in' loop
      perform public.add_note(p.user_id, 'game_how', jsonb_build_object('game_id', g.id));
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

create or replace function public.soon_message(note text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when note in ('game_soon', 'game_how') then (
      select case when note = 'game_how' then jsonb_build_object('title', 'How was your game?', 'body', 'Add the score.', 'url', '/game/' || g.id)
                  when g.starts_at <= now() then null
                  when extra ->> 'stage' = '10' then jsonb_build_object('title', 'Ten minutes to go', 'body', 'Scan in at ' || c.name || '.', 'url', '/scan')
                  else jsonb_build_object('title', 'Your game is at ' || public.clock(g.starts_at), 'body', 'Scan in when you get to ' || c.name || '.', 'url', '/scan') end
        from public.games g join public.clubs c on c.id = g.club_id where g.id = (extra ->> 'game_id')::uuid and g.cancelled_at is null
         and exists (select 1 from public.game_players p where p.game_id = g.id and p.user_id = player and p.status = 'in'))
    else (
      select case when note = 'event_last_call' then case when public.event_scan_until(e) > now() then jsonb_build_object('title', 'You can still scan in', 'body', e.title || ' counts until ' || public.clock(public.event_scan_until(e)) || '.', 'url', '/scan') end
                  when e.starts_at <= now() then null
                  when extra ->> 'stage' = '10' then jsonb_build_object('title', 'Ten minutes to go', 'body', 'Scan in at ' || c.name || '.', 'url', '/scan')
                  else jsonb_build_object('title', e.title || ' is at ' || public.clock(e.starts_at), 'body', 'Scan in when you get to ' || c.name || '.', 'url', '/scan') end
        from public.club_events e join public.clubs c on c.id = e.club_id where e.id = (extra ->> 'event_id')::uuid and e.status = 'live'
         and exists (select 1 from public.club_event_people p where p.event_id = e.id and p.user_id = player and p.state = 'going')) end;
$$;
revoke execute on function public.soon_message(text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.calendar_message(kind text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when kind in ('game_soon', 'game_how', 'event_soon', 'event_last_call') then public.soon_message(kind, player, extra)
              when kind in ('game_match', 'court_free', 'game_court_ask', 'game_court_yes') then public.court_message(kind, player, extra)
              when kind like 'crew_match%' then public.match_message(kind, player, extra)
              when kind = 'crew_level' then public.level_message(extra)
              when kind like 'crew_league%' then public.league_message(kind, player, extra)
              when kind like 'crew%' then public.crew_game_message(kind, player, extra)
              when kind like 'season%' then public.season_message(kind, player, extra)
              when kind like 'event%' then public.event_message_words(kind, player, extra) end;
$$;

-- ---------------------------------------------------------------------------
-- Calendar, Home and Compete
-- ---------------------------------------------------------------------------
create or replace function public.my_calendar(from_day date, to_day date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  uid uuid := auth.uid();
  people uuid[];
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if from_day is null or to_day is null or to_day < from_day or to_day - from_day > 62 then
    raise exception 'Pick up to two months' using errcode = '22023';
  end if;
  people := public.friend_ids(uid);
  return jsonb_build_object(
    'games', coalesce((
      select jsonb_agg(x.v order by x.starts_at) from (
        select g.starts_at, public.game_view(g.id, uid) as v
          from public.games g
         where g.starts_at >= (from_day::timestamp at time zone 'Europe/London')
           and g.starts_at < ((to_day + 1)::timestamp at time zone 'Europe/London')
           and g.cancelled_at is null
           and not exists (select 1 from public.matches m where m.game_id = g.id)
           and (exists (select 1 from public.game_players gp where gp.game_id = g.id and gp.user_id = uid and gp.status <> 'out')
                or (g.friends_can_see and g.host = any (people)
                    and not exists (select 1 from public.game_players gp
                                     where gp.game_id = g.id and gp.user_id = uid and gp.status = 'out')))
         order by g.starts_at limit 200) x
       where x.v is not null), '[]'::jsonb),
    'scans', coalesce((
      select jsonb_agg(jsonb_build_object('day', s.scan_day, 'slug', c.slug, 'name', c.name,
                                          'new', not exists (select 1 from public.scans b where b.user_id = uid and not b.flagged
                                                              and b.club_id = s.club_id and b.scan_day < s.scan_day))
                       order by s.scan_day, s.id)
        from public.scans s join public.clubs c on c.id = s.club_id
       where s.user_id = uid and not s.flagged and s.scan_day between from_day and to_day), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(public.event_view(e.id, uid, null) order by e.starts_at)
        from public.club_events e
       where e.status = 'live' and e.starts_at >= (from_day::timestamp at time zone 'Europe/London')
         and e.starts_at < ((to_day + 1)::timestamp at time zone 'Europe/London')
         and exists (select 1 from public.club_event_people p where p.event_id = e.id and p.user_id = uid and p.state in ('going', 'waiting', 'offered'))), '[]'::jsonb),
    'matches', coalesce((
      select jsonb_agg(public.match_view(m.id, uid) order by m.starts_at) from public.matches m
       where m.starts_at >= (from_day::timestamp at time zone 'Europe/London') and m.starts_at < ((to_day + 1)::timestamp at time zone 'Europe/London')
         and (m.status in ('on', 'done') or (m.status = 'asking' and exists (select 1 from public.match_players p where p.match_id = m.id and p.user_id = uid)))
         and (public.crew_of(uid) in (m.crew_a, m.crew_b) or exists (select 1 from public.match_players p where p.match_id = m.id and p.user_id = uid))), '[]'::jsonb),
    'fixtures', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'day', (d.starts_at at time zone 'Europe/London')::date, 'starts_at', d.starts_at,
                                          'home', d.home_crew = public.crew_of(uid), 'club', c.name, 'slug', c.slug, 'them', o.name,
                                          'in', exists (select 1 from public.crew_fixture_players p where p.date_id = d.id and p.user_id = uid and p.coming))
                       order by d.starts_at)
        from public.crew_fixture_dates d join public.crew_fixtures f on f.id = d.fixture_id and f.status = 'on'
        join public.crews o on o.id = case when f.from_crew = public.crew_of(uid) then f.to_crew else f.from_crew end
        left join public.clubs c on c.id = d.club_id
       where public.crew_of(uid) in (f.from_crew, f.to_crew)
         and d.starts_at >= (from_day::timestamp at time zone 'Europe/London')
         and d.starts_at < ((to_day + 1)::timestamp at time zone 'Europe/London')), '[]'::jsonb));
end $$;

create or replace function public.game_detail(game uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select case when auth.uid() is not null then public.game_view(game, auth.uid()) || jsonb_build_object('match_id', (select m.id from public.matches m where m.game_id = game and public.match_view(m.id, auth.uid()) is not null)) end;
$$;

/** My Season in one line: points, my place in the county, and who's just ahead. */
create or replace function public.season_card(player uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  which date := public.season_start((now() at time zone 'Europe/London')::date);
  t bigint := public.season_table_of(player, public.season_start((now() at time zone 'Europe/London')::date));
begin
  return (with r as materialized (select * from public.season_ranks(which, t)), me as (select * from r where user_id = player),
               up as (select r.* from r, me where r.rnk < me.rnk order by r.rnk desc, r.user_id limit 1)
    select jsonb_build_object('points', coalesce((select points from public.season_players where season = which and user_id = player), 0), 'area', (select name from public.areas where id = t),
      'rank', (select rnk from me), 'private', not public.board_visible(player),
      'ahead', (select public.face(up.user_id, player) || jsonb_build_object('by', up.points - me.points) from up, me),
      'behind', case when (select rnk from me) = 1 then (select public.face(r.user_id, player) || jsonb_build_object('by', me.points - r.points) from r, me where r.user_id <> player order by r.rnk, r.user_id limit 1) end));
end $$;
revoke execute on function public.season_card(uuid) from public, anon, authenticated;

create or replace function public.home_feed()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Europe/London')::date;
  monday date := date_trunc('week', now() at time zone 'Europe/London')::date;
  mine bigint;
  g public.games;
  forecast jsonb;
  next_quest jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  mine := public.crew_of(uid);

  -- My next game: one I host or have a spot in. It stays up for three hours after the start.
  select gm.* into g from public.games gm join public.game_players gp on gp.game_id = gm.id and gp.user_id = uid and gp.status = 'in'
   where gm.cancelled_at is null and gm.starts_at > now() - interval '3 hours' and not exists (select 1 from public.matches x where x.game_id = gm.id) order by gm.starts_at limit 1;
  if g.id is not null then
    select public.quest_forecast(c.slug, greatest(g.starts_at, now())) into forecast from public.clubs c where c.id = g.club_id;
  end if;

  -- The unfinished quest I'm closest to finishing (or, for a stepped quest, to its next step).
  select jsonb_build_object('slug', x.slug, 'title', x.title, 'description', x.description, 'progress', x.progress,
                            'goal', x.next_goal, 'tier', x.tier, 'tier_targets', x.tier_targets, 'xp', x.xp, 'ends_at', x.ends_at)
    into next_quest
    from (select q.slug, q.title, q.description, qp.progress, qp.tier, q.tier_targets, public.quest_xp(q) as xp, q.ends_at, q.sort_order,
                 coalesce((select min(t) from unnest(q.tier_targets) t where t > qp.progress), qp.goal) as next_goal
            from public.quest_progress qp join public.quests q on q.id = qp.quest_id
           where qp.user_id = uid and qp.completed_at is null and qp.progress > 0 and q.audience = 'player'
             and public.quest_is_live(q) and (not q.pro_only or public.is_pro(uid))) x
   where x.next_goal > x.progress
   order by x.next_goal - x.progress, x.progress::numeric / x.next_goal desc, x.sort_order limit 1;

  return jsonb_build_object(
    'today', today,
    'streak', public.week_streak(uid),
    'clubs', (select count(distinct club_id)::int from public.scans where user_id = uid and not flagged),
    'unread', (select count(*)::int from public.player_notifications where user_id = uid and read_at is null
                 and created_at > now() - interval '60 days'),
    'coins', coalesce((select coins from public.player_progress where user_id = uid), 0),
    'next_game', case when g.id is not null then public.game_view(g.id, uid) || jsonb_build_object('forecast', forecast) end,
    'next_match', (select public.match_view(m.id, uid) from public.matches m join public.match_players p on p.match_id = m.id and p.user_id = uid
                    where m.status = 'on' and m.starts_at > now() - interval '3 hours' order by m.starts_at limit 1),
    'to_score', (select public.match_view(m.id, uid) from public.matches m join public.match_players p on p.match_id = m.id and p.user_id = uid
                    where m.status = 'on' and m.starts_at < now() - interval '1 hour' and not public.match_needs_scan(m) order by m.starts_at limit 1),
    'season', public.season_card(uid),
    'week', public.my_calendar(monday, monday + 6),
    'game_invites', (select count(*)::int from public.game_players gp join public.games gm on gm.id = gp.game_id
                      where gp.user_id = uid and gp.status = 'invited' and gm.cancelled_at is null and gm.starts_at > now()),
    'next_quest', next_quest,
    'crew', (select jsonb_build_object('id', c.id, 'name', c.name, 'streak', public.crew_streak(c.id),
                      'members', (select jsonb_agg(jsonb_build_object('handle', p.handle::text, 'head_path', l.head_path)
                                                   order by m.joined_at, m.id)
                                    from public.crew_members m join public.profiles p on p.id = m.user_id
                                    left join public.player_looks l on l.user_id = p.id
                                   where m.crew_id = c.id and m.left_at is null))
               from public.crews c where c.id = mine),
    'crew_invites', (select count(*)::int from public.crew_invites where user_id = uid),
    -- The newest thing a friend or crew mate did, by day only.
    'latest', (public.activity_feed('friends', 3)) -> 'items');
end $$;

/** Everything on the Compete tab in one go. */
create or replace function public.compete_home()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint;
  season date := public.season_start((now() at time zone 'Europe/London')::date);
  lg jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  us := public.crew_of(uid);
  lg := public.my_league();
  return jsonb_build_object('season', public.season_card(uid), 'intro_seen', exists (select 1 from public.season_intros where user_id = uid),
    'ending', exists (select 1 from public.season_results where user_id = uid and seen_at is null),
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
end $$;
revoke execute on function public.compete_home() from public, anon;
grant execute on function public.compete_home() to authenticated;

-- ---------------------------------------------------------------------------
-- Notifications, with the face of whoever each one is about
-- ---------------------------------------------------------------------------
create or replace function public.notification_inbox(max_rows integer default 40)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
    select n.id, n.kind, n.created_at, n.read_at is not null as read,
           m ->> 'title' as title, m ->> 'body' as body, m ->> 'url' as url,
           (select l.head_path from public.player_looks l where l.user_id = (n.extra ->> 'by')::uuid and not public.blocked_between(n.user_id, l.user_id)) as head_path
      from public.player_notifications n
      cross join lateral (select public.push_message(n.id) as m) pm
     where n.user_id = (select auth.uid())
       and n.created_at > now() - interval '60 days'
       and m is not null
     order by n.created_at desc
     limit least(greatest(max_rows, 1), 100)
  ) x;
$$;
revoke execute on function public.notification_inbox(integer) from public, anon;
grant execute on function public.notification_inbox(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- The older notifications, shorter and with the app's words in capitals
-- ---------------------------------------------------------------------------
create or replace function public.push_message(note_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case n.kind
    when 'club_joined' then jsonb_build_object(
      'title', 'A club you wanted just joined',
      'body', c.name || ' is ready to bag.',
      'url', '/club/' || c.slug)
    when 'prize_held' then jsonb_build_object(
      'title', 'Prize held for you',
      'body', r.title || coalesce(' from ' || re.name, '') || '. Go Hunter Pro to claim it.',
      'url', '/pro')
    when 'prize_expiring' then jsonb_build_object(
      'title', case n.stage when '7d' then 'Your prize goes in a week' when '1d' then 'Your prize goes tomorrow'
                            else 'Your prize goes in 2 hours' end,
      'body', r.title || coalesce(' from ' || re.name, '') || '. Claim it with Hunter Pro.',
      'url', '/pro')
    when 'prize_released' then jsonb_build_object(
      'title', 'Prize unlocked',
      'body', r.title || ' is waiting in Rewards.',
      'url', '/rewards')
    when 'crown_won' then jsonb_build_object(
      'title', 'You took the ' || c.name || ' Crown',
      'body', 'Your Crown Coin is in your collection' ||
              case when cw.prize is not null then ', and ' || (cw.prize ->> 'title') || ' is waiting in Rewards.' else '.' end,
      'url', '/crown-win/' || (n.extra ->> 'winner_id'))
    when 'crown_on_board' then jsonb_build_object(
      'title', 'You''re on the board',
      'body', 'You''ve broken into the ' || c.name || ' top 10' ||
              case when n.extra -> 'prize' ->> 'title' is not null
                   then '. This month''s prize is ' || (n.extra -> 'prize' ->> 'title') || '.' else '. Keep it going.' end,
      'url', '/club/' || c.slug || '/crown')
    when 'crown_nudge' then (
      with f1 as (select n.extra -> 'clubs' -> 0 as f, jsonb_array_length(n.extra -> 'clubs') as k)
      select jsonb_build_object(
        'title', case n.stage when 'mid' then 'Halfway through the month'
                              when 'final_week' then 'Final week'
                              when '2d' then '2 days left'
                              else 'Last day for the Crown' end,
        'body', case
          when (select k from f1) > 1 then
            'You''re in the top 10 at ' || (select k from f1) || ' clubs, including ' || public.ordinal(((select f from f1) ->> 'rank')::int)
            || ' at ' || ((select f from f1) ->> 'name') || '. Keep it going.'
          when ((select f from f1) ->> 'rank')::int = 1 then
            'You hold the ' || ((select f from f1) ->> 'name') || ' Crown. Stay ahead to keep it.'
          when ((select f from f1) ->> 'gap')::int = 0 then
            'You''re ' || public.ordinal(((select f from f1) ->> 'rank')::int) || ' at ' || ((select f from f1) ->> 'name')
            || ', level with ' || coalesce((select f from f1) ->> 'ahead', 'the player above') || '. One scan puts you ahead.'
          else
            'You''re ' || public.ordinal(((select f from f1) ->> 'rank')::int) || ' at ' || ((select f from f1) ->> 'name') || ', '
            || ((select f from f1) ->> 'gap') || case when ((select f from f1) ->> 'gap')::int = 1 then ' scan' else ' scans' end
            || ' behind ' || public.ordinal(((select f from f1) ->> 'rank')::int - 1) || '.' end,
        'url', '/club/' || ((select f from f1) ->> 'slug') || '/crown'))
    when 'report_fixed' then jsonb_build_object(
      'title', 'Thanks for your report',
      'body', c.name || '''s page has been fixed.',
      'url', '/club/' || c.slug)
    when 'crew_invite' then (
      select jsonb_build_object('title', 'You''re invited to a Crew',
        'body', '@' || by.handle || ' wants you in ' || coalesce(cr.name, 'their Crew') || '.', 'url', '/crew-invite')
      from public.crews cr join public.crew_invites ci on ci.crew_id = cr.id and ci.user_id = n.user_id
      where cr.id = (n.extra ->> 'crew_id')::bigint)
    when 'crew_joined' then (
      select jsonb_build_object('title', 'Your Crew just grew',
        'body', '@' || by.handle || ' joined ' || coalesce(cr.name, 'your Crew') || '.', 'url', '/crew')
      from public.crews cr where cr.id = (n.extra ->> 'crew_id')::bigint)
    when 'crew_quest_done' then jsonb_build_object(
      'title', 'Your Crew finished a Quest',
      'body', (n.extra ->> 'title') || ' is done, and the Coin is yours.',
      'url', '/quest/' || (n.extra ->> 'quest'))
    when 'crew_name_removed' then jsonb_build_object(
      'title', 'Pick a new Crew name',
      'body', 'The old one broke the rules.',
      'url', '/crew')
    when 'game_invite' then (
      select jsonb_build_object('title', 'You''re invited to play',
        'body', '@' || by.handle || ' has a game at ' || gc.name || ' on ' || public.game_when(g.starts_at) || '.',
        'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_interest' then (
      select jsonb_build_object(
        'title', case when (n.extra ->> 'booked')::boolean then 'A spot''s been booked' else 'Someone wants in' end,
        'body', coalesce('@' || by.handle::text, n.extra ->> 'guest')
                || case when (n.extra ->> 'booked')::boolean then ' says they''ve booked for your game at ' else ' is interested in your game at ' end
                || gc.name || '.',
        'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_out' then (
      select jsonb_build_object('title', 'A spot just opened up',
        'body', '@' || by.handle || ' can''t make your game at ' || gc.name || '.', 'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_in' then (
      select jsonb_build_object('title', 'You''re in',
        'body', 'You have a spot at ' || gc.name || ' on ' || public.game_when(g.starts_at) || '.', 'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_changed' then (
      select jsonb_build_object('title', 'Your game has changed',
        'body', 'It''s now at ' || gc.name || ' on ' || public.game_when(g.starts_at) || '.', 'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_cancelled' then (
      select jsonb_build_object('title', 'Game cancelled',
        'body', 'The game at ' || gc.name || ' on ' || public.game_when(g.starts_at) || ' is off.', 'url', '/calendar')
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid)
    when 'game_tomorrow' then (
      select jsonb_build_object('title', 'You''re playing tomorrow',
        'body', gc.name || ', ' || public.game_when(g.starts_at) || '. Scan in when you get there.', 'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_on' then (
      select jsonb_build_object('title', 'You''re on',
        'body', 'Scan the stand on the desk at ' || gc.name || '.', 'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'friend_request' then (
      select jsonb_build_object('title', 'New friend request',
        'body', '@' || by.handle || ' wants to be friends.', 'url', '/friends')
      from public.friendships f where f.requester = by.id and f.addressee = n.user_id and f.status = 'pending')
    when 'friend_accepted' then (
      select jsonb_build_object('title', 'You''ve got a new friend',
        'body', 'You and @' || by.handle || ' are friends now.', 'url', '/u/' || by.handle)
      from public.friendships f
      where f.status = 'accepted' and by.id in (f.requester, f.addressee) and n.user_id in (f.requester, f.addressee))
    else public.calendar_message(n.kind, n.user_id, n.extra)
  end
  from public.player_notifications n
  left join public.clubs c on c.id = n.club_id
  left join public.held_rewards h on h.id = n.held_reward_id
  left join public.rewards r on r.id = h.reward_id
  left join public.retailers re on re.id = r.retailer_id
  left join public.crown_winners cw on cw.id = (n.extra ->> 'winner_id')::bigint
  left join public.profiles by on by.id = (n.extra ->> 'by')::uuid
  where n.id = note_id;
$function$;

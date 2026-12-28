-- The calendar grows up, part one: days you're free, courts clubs need to fill, and a plan for a quest.
-- Who sees what:
--   * the days someone is free are only ever shown to their friends and their crew;
--   * court alerts are off until a player asks for them, and never more than two a week;
--   * a club sees how many players were told about a court, never who.
-- Suggestions here are plain rules (soonest day, nearest club), and nothing on this page earns anything.

insert into public.settings (key, value, description, is_public) values
  ('free.match_size', '4', 'How many people (with you) must be free at once for the calendar to say it''s a match', false),
  ('courts.alerts_a_week', '2', 'Most court alerts one player gets in seven days', false),
  ('courts.max_open', '12', 'Most free courts one club can have up at once', false)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Notes: every kind this feature needs, here and in the next two migrations
-- ---------------------------------------------------------------------------
alter table public.push_prefs add column events boolean not null default true;

alter table public.player_notifications drop constraint player_notifications_kind_check;
alter table public.player_notifications add constraint player_notifications_kind_check
  check (kind in ('club_joined', 'prize_held', 'prize_expiring', 'prize_released',
                  'crown_won', 'crown_on_board', 'crown_nudge', 'report_fixed',
                  'crew_invite', 'crew_joined', 'crew_quest_done', 'crew_name_removed',
                  'game_invite', 'game_interest', 'game_in', 'game_out', 'game_changed', 'game_cancelled', 'game_tomorrow',
                  'game_on', 'friend_request', 'friend_accepted',
                  -- Free days and last-minute courts
                  'game_match', 'game_court_ask', 'game_court_yes', 'court_free',
                  -- Scores between crew mates, and fixtures between crews
                  'crew_score', 'crew_score_fixed', 'crew_challenge', 'crew_challenge_yes', 'crew_challenge_no', 'crew_challenge_dates',
                  'crew_fixture_ask', 'crew_fixture_off', 'crew_fixture_score', 'crew_fixture_tomorrow', 'crew_season',
                  -- Club events
                  'event_new', 'event_invite', 'event_place', 'event_offer', 'event_tomorrow', 'event_changed', 'event_off',
                  'event_message', 'event_removed'));

/** Adds a crew, game, friend or event note, unless the player has switched that kind off. */
create or replace function public.add_note(player uuid, note_kind text, details jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.player_notifications (user_id, kind, extra)
  select player, note_kind, details
   where player is not null
     and not exists (select 1 from public.push_prefs p where p.user_id = player
                     and ((note_kind like 'crew%' and not p.crew) or (note_kind like 'game%' and not p.games)
                          or (note_kind like 'friend%' and not p.friends) or (note_kind like 'event%' and not p.events)));
$$;

/** Turn crew, game, friend, event or Crown notes on or off. */
create or replace function public.set_note_pref(topic text, wanted boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if topic not in ('crew', 'games', 'crown', 'friends', 'events') then raise exception 'Unknown setting' using errcode = 'P0001'; end if;
  insert into public.push_prefs (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  update public.push_prefs set crew = case when topic = 'crew' then wanted else crew end,
                               games = case when topic = 'games' then wanted else games end,
                               crown = case when topic = 'crown' then wanted else crown end,
                               friends = case when topic = 'friends' then wanted else friends end,
                               events = case when topic = 'events' then wanted else events end,
                               updated_at = now()
   where user_id = auth.uid();
end $$;

-- ---------------------------------------------------------------------------
-- Parts of a day, and the people who can see your days
-- ---------------------------------------------------------------------------

/** Morning until noon, afternoon until five, then evening, in UK time. */
create or replace function public.day_part(at timestamptz)
returns text language sql stable set search_path = '' as $$
  select case when h < 12 then 'morning' when h < 17 then 'afternoon' else 'evening' end
    from (select extract(hour from at at time zone 'Europe/London') as h) x;
$$;

/** A sensible start time for a part of a day, when nobody has picked one. */
create or replace function public.part_start(day date, part text)
returns timestamptz language sql stable set search_path = '' as $$
  select (day + case part when 'morning' then time '10:00' when 'afternoon' then time '14:00' else time '19:00' end) at time zone 'Europe/London';
$$;

/** "Tonight at 7:30pm", "Tomorrow at 9am" or "Sat 16 January at 6pm". */
create or replace function public.near_when(at timestamptz)
returns text language sql stable set search_path = '' as $$
  select case when t::date = n::date then case when extract(hour from t) >= 17 then 'Tonight' else 'Today' end
              when t::date = n::date + 1 then 'Tomorrow'
              else to_char(t, 'FMDy FMDD FMMonth') end || ' at '
         || case when extract(minute from t) = 0 then to_char(t, 'FMHH12am') else to_char(t, 'FMHH12:MIam') end
    from (select at at time zone 'Europe/London' as t, now() at time zone 'Europe/London' as n) x;
$$;

/** Your friends and your crew: the only people who see the days you're free. */
create or replace function public.circle_of(player uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct p.id), '{}')
    from public.profiles p
   where p.id <> player and p.held_at is null
     and (p.id = any (public.friend_ids(player))
          or p.id in (select m.user_id from public.crew_members m where m.crew_id = public.crew_of(player) and m.left_at is null))
     and not public.blocked_between(player, p.id);
$$;
revoke execute on function public.circle_of(uuid) from public, anon, authenticated;

/** A few people as the app shows them: name, face and whether it's you. */
create or replace function public.faces(people uuid[], viewer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'me', p.id = viewer,
                                               'head_path', l.head_path) order by p.id = viewer desc, p.handle), '[]'::jsonb)
    from public.profiles p left join public.player_looks l on l.user_id = p.id where p.id = any (people);
$$;
revoke execute on function public.faces(uuid[], uuid) from public, anon, authenticated;

/** Where a player hunts from: the point given, or else their home club or town. */
create or replace function public.from_point(player uuid, lat double precision, lng double precision)
returns extensions.geography language sql stable security definer set search_path = '' as $$
  select case when lat between -90 and 90 and lng between -180 and 180
              then extensions.st_makepoint(lng, lat)::extensions.geography
              else (public.quest_context_for(player)).home_point end;
$$;
revoke execute on function public.from_point(uuid, double precision, double precision) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Free to play
-- ---------------------------------------------------------------------------
create table public.free_slots (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  part text not null check (part in ('morning', 'afternoon', 'evening')),
  primary key (user_id, day, part)
);
create index free_slots_day_idx on public.free_slots (day, part);

-- "Same every week". While someone has any of these, they stand in for dated days.
create table public.free_weekly (
  user_id uuid not null references auth.users (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  part text not null check (part in ('morning', 'afternoon', 'evening')),
  primary key (user_id, weekday, part)
);

-- One line per match someone has been told about, so it's only news once.
create table public.free_match_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  part text not null,
  primary key (user_id, day, part)
);

alter table public.free_slots enable row level security;
alter table public.free_weekly enable row level security;
alter table public.free_match_notes enable row level security;
create policy free_slots_own on public.free_slots for select using (user_id = (select auth.uid()));
create policy free_weekly_own on public.free_weekly for select using (user_id = (select auth.uid()));
revoke all on public.free_slots, public.free_weekly, public.free_match_notes from anon;
revoke all on public.free_match_notes from authenticated;
revoke insert, update, delete on public.free_slots, public.free_weekly from authenticated;

/** Everything these people have marked as free between two days, less anything they already have a game in. */
create or replace function public.free_between(people uuid[], from_day date, to_day date)
returns table (user_id uuid, day date, part text)
language sql stable security definer set search_path = '' as $$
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
                        and (g.starts_at at time zone 'Europe/London')::date = m.day and public.day_part(g.starts_at) = m.part);
$$;
revoke execute on function public.free_between(uuid[], date, date) from public, anon, authenticated;

/** Has this part of today already gone? */
create or replace function public.part_gone(day date, part text)
returns boolean language sql stable set search_path = '' as $$
  select (day + case part when 'morning' then time '11:00' when 'afternoon' then time '16:00' else time '21:00' end)
         < now() at time zone 'Europe/London';
$$;

/** The soonest slot in the next two weeks when this player and enough of their friends and crew are all free. */
create or replace function public.free_match(player uuid)
returns table (day date, part text, people uuid[])
language sql stable security definer set search_path = '' as $$
  with t as (select (now() at time zone 'Europe/London')::date as d),
  mine as (select f.day, f.part from t cross join lateral public.free_between(array[player], t.d, t.d + 13) f),
  theirs as (select f.* from t cross join lateral public.free_between(public.circle_of(player), t.d, t.d + 13) f)
  select m.day, m.part, array_agg(x.user_id order by x.user_id)
    from mine m join theirs x on x.day = m.day and x.part = m.part
   where not public.part_gone(m.day, m.part)
   group by m.day, m.part
  having count(*) + 1 >= public.setting_int('free.match_size', 4)
   order by m.day, array_position(array['morning', 'afternoon', 'evening'], m.part) limit 1;
$$;
revoke execute on function public.free_match(uuid) from public, anon, authenticated;

/** The days I'm free for the next four weeks, the games I have in them, and a match if there is one. */
create or replace function public.my_free_days()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Europe/London')::date;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return jsonb_build_object(
    'today', today,
    'weekly', exists (select 1 from public.free_weekly where user_id = uid),
    'slots', coalesce((select jsonb_agg(jsonb_build_object('day', f.day, 'part', f.part) order by f.day)
                         from public.free_between(array[uid], today, today + 27) f), '[]'::jsonb),
    'games', coalesce((select jsonb_agg(jsonb_build_object('day', (g.starts_at at time zone 'Europe/London')::date,
                                                             'part', public.day_part(g.starts_at), 'id', g.id) order by g.starts_at)
                         from public.games g join public.game_players gp on gp.game_id = g.id and gp.user_id = uid and gp.status = 'in'
                        where g.cancelled_at is null and g.starts_at >= (today::timestamp at time zone 'Europe/London')
                          and g.starts_at < ((today + 28)::timestamp at time zone 'Europe/London')), '[]'::jsonb),
    'match', (select jsonb_build_object('day', m.day, 'part', m.part, 'starts_at', public.part_start(m.day, m.part),
                                        'people', public.faces(m.people || uid, uid)) from public.free_match(uid) m));
end $$;
revoke execute on function public.my_free_days() from public, anon;
grant execute on function public.my_free_days() to authenticated;

/**
 * Saves the days I'm free: a list of {"day", "part"} covering the next four weeks at most.
 * With `weekly`, the first seven days are kept as the pattern for every week instead.
 * Friends and crew who now have a match are told once per slot.
 */
create or replace function public.save_free_days(slots jsonb, weekly boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Europe/London')::date;
  who uuid;
  m record;
  n integer;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if slots is null or jsonb_typeof(slots) <> 'array' or jsonb_array_length(slots) > 84 then
    raise exception 'Those days don''t look right' using errcode = '22023';
  end if;
  delete from public.free_slots where user_id = uid;
  delete from public.free_weekly where user_id = uid;
  insert into public.free_slots (user_id, day, part)
    select distinct uid, (x ->> 'day')::date, x ->> 'part' from jsonb_array_elements(slots) x
     where (x ->> 'day')::date between today and today + 27 and x ->> 'part' in ('morning', 'afternoon', 'evening');
  select count(distinct day) into n from public.free_slots where user_id = uid;
  if weekly then
    insert into public.free_weekly (user_id, weekday, part)
      select uid, extract(isodow from s.day)::smallint, s.part from public.free_slots s where s.user_id = uid and s.day < today + 7;
    delete from public.free_slots where user_id = uid;
  end if;

  for who in select distinct f.user_id from public.free_between(public.circle_of(uid), today, today + 13) f
              where exists (select 1 from public.free_between(array[uid], f.day, f.day) me where me.part = f.part) limit 40 loop
    select * into m from public.free_match(who);
    if m.day is not null and uid = any (m.people) then
      insert into public.free_match_notes (user_id, day, part) values (who, m.day, m.part) on conflict do nothing;
      if found then
        perform public.add_note(who, 'game_match', jsonb_build_object('day', m.day, 'part', m.part, 'n', cardinality(m.people) + 1));
      end if;
    end if;
  end loop;
  -- Whoever has just saved sees the match on their calendar, so it isn't news to them.
  insert into public.free_match_notes (user_id, day, part) select uid, x.day, x.part from public.free_match(uid) x on conflict do nothing;
  return n;
end $$;
revoke execute on function public.save_free_days(jsonb, boolean) from public, anon;
grant execute on function public.save_free_days(jsonb, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Last-minute courts
-- ---------------------------------------------------------------------------
create table public.court_posts (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs (id) on delete cascade,
  starts_at timestamptz not null,
  minutes smallint not null check (minutes between 30 and 180),
  price_pence integer check (price_pence is null or price_pence between 0 and 50000),
  booking_url text not null check (booking_url ~ '^https://[^\s<>"]+$' and char_length(booking_url) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  told integer not null default 0,
  gone_at timestamptz,
  created_at timestamptz not null default now()
);
create index court_posts_open_idx on public.court_posts (starts_at) where gone_at is null;
create index court_posts_club_idx on public.court_posts (club_id, starts_at);
create trigger audit_court_posts after insert or update or delete on public.court_posts
  for each row execute function public.write_audit();

-- One row for each player who asked to hear about courts. `centre` is rounded to about half a mile.
create table public.court_alerts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  miles smallint not null default 10 check (miles in (5, 10, 25)),
  only_free boolean not null default true,
  only_new boolean not null default false,
  centre extensions.geography(point, 4326) not null,
  updated_at timestamptz not null default now()
);
create index court_alerts_centre_idx on public.court_alerts using gist (centre);

create table public.court_alert_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  post_id bigint not null references public.court_posts (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index court_alert_log_recent_idx on public.court_alert_log (user_id, sent_at);

-- "Ask them first": who was asked about a court, and what they said.
create table public.court_asks (
  post_id bigint not null references public.court_posts (id) on delete cascade,
  asker uuid not null references auth.users (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  answer text check (answer in ('yes', 'no')),
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (post_id, asker, user_id)
);
create index court_asks_user_idx on public.court_asks (user_id);

alter table public.court_posts enable row level security;
alter table public.court_alerts enable row level security;
alter table public.court_alert_log enable row level security;
alter table public.court_asks enable row level security;
create policy court_alerts_own on public.court_alerts for select using (user_id = (select auth.uid()));
create policy court_asks_mine on public.court_asks for select using ((select auth.uid()) in (asker, user_id));
revoke all on public.court_posts, public.court_alert_log from anon, authenticated;
revoke all on public.court_alerts, public.court_asks from anon;
revoke insert, update, delete on public.court_alerts, public.court_asks from authenticated;

/** May the signed-in person run this club's calendar? Its team, or PadelHunt staff who can edit. */
create or replace function public.runs_club(target_club bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_club_member(target_club) or public.has_staff_role(array['editor']::public.staff_role[]);
$$;
revoke execute on function public.runs_club(bigint) from public, anon, authenticated;

/** Who would hear about a court at this club at this time. */
create or replace function public.court_audience(target_club bigint, starts timestamptz)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(a.user_id), '{}')
    from public.court_alerts a
    join public.clubs c on c.id = target_club
    join public.profiles p on p.id = a.user_id and p.held_at is null
   where extensions.st_dwithin(a.centre, c.location, a.miles * 1609.344)
     and (select count(*) from public.court_alert_log l where l.user_id = a.user_id and l.sent_at > now() - interval '7 days')
         < public.setting_int('courts.alerts_a_week', 2)
     and (not a.only_new or not exists (select 1 from public.scans s where s.user_id = a.user_id and s.club_id = target_club and not s.flagged))
     and (not a.only_free or exists (
           select 1 from public.free_between(array[a.user_id], (starts at time zone 'Europe/London')::date, (starts at time zone 'Europe/London')::date) f
            where f.part = public.day_part(starts)));
$$;
revoke execute on function public.court_audience(bigint, timestamptz) from public, anon, authenticated;

/** How many players would be told, for the club to see before it posts. */
create or replace function public.court_reach(club_slug text, starts timestamptz)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare cid bigint;
begin
  select id into cid from public.clubs where slug = club_slug;
  if cid is null or not public.runs_club(cid) then raise exception 'Only the club''s team can see this' using errcode = '42501'; end if;
  return cardinality(public.court_audience(cid, starts));
end $$;
revoke execute on function public.court_reach(text, timestamptz) from public, anon;
grant execute on function public.court_reach(text, timestamptz) to authenticated;

/** A club posts a court that's free today or tomorrow. Returns {"result": "posted", "told": n} or {"result": why not}. */
create or replace function public.post_free_court(club_slug text, starts timestamptz, length_minutes integer, price_pence integer, link text)
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  c public.clubs;
  today date := (now() at time zone 'Europe/London')::date;
  new_id bigint;
  who uuid[];
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into c from public.clubs where slug = club_slug and public.club_is_listed(status);
  if c.id is null or not public.runs_club(c.id) then raise exception 'Only the club''s team can do this' using errcode = '42501'; end if;
  if public.club_tier(c.id) = 'inactive' then return jsonb_build_object('result', 'no_plan'); end if;
  if starts is null or starts < now() then return jsonb_build_object('result', 'past'); end if;
  if (starts at time zone 'Europe/London')::date > today + 1 then return jsonb_build_object('result', 'too_far'); end if;
  if length_minutes is null or length_minutes not between 30 and 180 then return jsonb_build_object('result', 'length'); end if;
  if price_pence is not null and price_pence not between 0 and 50000 then return jsonb_build_object('result', 'price'); end if;
  link := btrim(coalesce(nullif(btrim(link), ''), c.booking_url, ''));
  if link !~ '^https://[^\s<>"]+$' or char_length(link) > 500 then return jsonb_build_object('result', 'booking_url'); end if;
  if (select count(*) from public.court_posts p where p.club_id = c.id and p.gone_at is null and p.starts_at > now())
     >= public.setting_int('courts.max_open', 12) then return jsonb_build_object('result', 'too_many'); end if;
  who := public.court_audience(c.id, starts);
  insert into public.court_posts (club_id, starts_at, minutes, price_pence, booking_url, created_by, told)
  values (c.id, starts, length_minutes, price_pence, link, auth.uid(), cardinality(who)) returning id into new_id;
  insert into public.court_alert_log (user_id, post_id) select u, new_id from unnest(who) u;
  perform public.add_note(u, 'court_free', jsonb_build_object('post_id', new_id)) from unnest(who) u;
  return jsonb_build_object('result', 'posted', 'id', new_id, 'told', cardinality(who));
end $$;
revoke execute on function public.post_free_court(text, timestamptz, integer, integer, text) from public, anon;
grant execute on function public.post_free_court(text, timestamptz, integer, integer, text) to authenticated;

/** The court has been taken. */
create or replace function public.court_gone(post bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare p public.court_posts;
begin
  select * into p from public.court_posts where id = post;
  if p.id is null then return false; end if;
  if not public.runs_club(p.club_id) then raise exception 'Only the club''s team can do this' using errcode = '42501'; end if;
  update public.court_posts set gone_at = coalesce(gone_at, now()) where id = post;
  return true;
end $$;
revoke execute on function public.court_gone(bigint) from public, anon;
grant execute on function public.court_gone(bigint) to authenticated;

/** One free court as this player sees it. */
create or replace function public.court_view(target_post bigint, viewer uuid, here extensions.geography)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'starts_at', p.starts_at, 'minutes', p.minutes, 'price_pence', p.price_pence, 'booking_url', p.booking_url,
    'gone', p.gone_at is not null or p.starts_at < now(),
    'club', jsonb_build_object('slug', c.slug, 'name', c.name, 'town', c.town, 'can_scan', c.partner_status = 'active'),
    'indoor', case when coalesce(c.outdoor_courts, 0) = 0 and c.indoor_courts > 0 then true
                   when coalesce(c.indoor_courts, 0) = 0 and c.outdoor_courts > 0 then false end,
    'metres', round(extensions.st_distance(c.location, here)),
    'bagged', exists (select 1 from public.scans s where s.user_id = viewer and s.club_id = c.id and not s.flagged),
    'im_free', exists (select 1 from public.free_between(array[viewer], d.day, d.day) f where f.part = d.part),
    'friends', public.faces((select coalesce(array_agg(f.user_id), '{}') from public.free_between(public.circle_of(viewer), d.day, d.day) f
                              where f.part = d.part), viewer))
  from public.court_posts p join public.clubs c on c.id = p.club_id
  cross join lateral (select (p.starts_at at time zone 'Europe/London')::date as day, public.day_part(p.starts_at) as part) d
  where p.id = target_post and public.club_is_listed(c.status);
$$;
revoke execute on function public.court_view(bigint, uuid, extensions.geography) from public, anon, authenticated;

/** Courts free today and tomorrow within reach, soonest first. */
create or replace function public.courts_near(lat double precision default null, lng double precision default null, miles integer default 25)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  here extensions.geography;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  here := public.from_point(uid, lat, lng);
  return jsonb_build_object(
    'placed', here is not null,
    'courts', coalesce((
      select jsonb_agg(public.court_view(x.id, uid, here) order by x.starts_at) from (
        select p.id, p.starts_at from public.court_posts p join public.clubs c on c.id = p.club_id
         where p.gone_at is null and p.starts_at > now() and public.club_is_listed(c.status)
           and (here is null or extensions.st_dwithin(c.location, here, least(greatest(miles, 1), 100) * 1609.344))
         order by p.starts_at limit 60) x), '[]'::jsonb));
end $$;
revoke execute on function public.courts_near(double precision, double precision, integer) from public, anon;
grant execute on function public.courts_near(double precision, double precision, integer) to authenticated;

/** One court, with who I've asked, or the friend who asked me. */
create or replace function public.court_detail(post bigint, lat double precision default null, lng double precision default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return public.court_view(post, uid, public.from_point(uid, lat, lng)) || jsonb_build_object(
    'asked', coalesce((select jsonb_agg(jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'head_path', l.head_path, 'me', false,
                                                            'answer', a.answer, 'at', coalesce(a.answered_at, a.created_at))
                                        order by a.answer = 'yes' desc nulls last, p.handle)
                         from public.court_asks a join public.profiles p on p.id = a.user_id left join public.player_looks l on l.user_id = p.id
                        where a.post_id = post and a.asker = uid), '[]'::jsonb),
    'asked_me', (select jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'head_path', l.head_path, 'me', false, 'answer', a.answer)
                   from public.court_asks a join public.profiles p on p.id = a.asker left join public.player_looks l on l.user_id = p.id
                  where a.post_id = post and a.user_id = uid order by a.created_at limit 1));
end $$;
revoke execute on function public.court_detail(bigint, double precision, double precision) from public, anon;
grant execute on function public.court_detail(bigint, double precision, double precision) to authenticated;

/** Asks friends or crew if they'd play, before booking. Returns how many were asked. */
create or replace function public.ask_about_court(post bigint, handles text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  who uuid;
  n integer := 0;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then return 0; end if;
  if not exists (select 1 from public.court_posts where id = post and gone_at is null and starts_at > now()) then return 0; end if;
  for who in select p.id from public.profiles p
              where p.handle = any (coalesce(handles, '{}')::extensions.citext[]) and p.id = any (public.circle_of(uid)) limit 12 loop
    insert into public.court_asks (post_id, asker, user_id) values (post, uid, who) on conflict do nothing;
    if found then
      n := n + 1;
      perform public.add_note(who, 'game_court_ask', jsonb_build_object('post_id', post, 'by', uid));
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.ask_about_court(bigint, text[]) from public, anon;
grant execute on function public.ask_about_court(bigint, text[]) to authenticated;

/** Answers everyone who asked me about this court. */
create or replace function public.answer_court_ask(post bigint, yes boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  a record;
  n integer := 0;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  for a in update public.court_asks set answer = case when yes then 'yes' else 'no' end, answered_at = now()
            where post_id = post and user_id = uid and answer is distinct from case when yes then 'yes' else 'no' end returning asker loop
    n := n + 1;
    if yes then perform public.add_note(a.asker, 'game_court_yes', jsonb_build_object('post_id', post, 'by', uid)); end if;
  end loop;
  return n > 0;
end $$;
revoke execute on function public.answer_court_ask(bigint, boolean) from public, anon;
grant execute on function public.answer_court_ask(bigint, boolean) to authenticated;

/** My court alerts, or null when they're off. */
create or replace function public.my_court_alerts()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('miles', a.miles, 'only_free', a.only_free, 'only_new', a.only_new)
    from public.court_alerts a where a.user_id = auth.uid();
$$;
revoke execute on function public.my_court_alerts() from public, anon;
grant execute on function public.my_court_alerts() to authenticated;

/** Turns court alerts on or changes them. Answers 'on', or 'no_place' when we don't know where to look. */
create or replace function public.set_court_alerts(miles integer, only_free boolean, only_new boolean,
                                                   lat double precision default null, lng double precision default null)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  here extensions.geography;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if miles is null or miles not in (5, 10, 25) then raise exception 'Pick 5, 10 or 25 miles' using errcode = '22023'; end if;
  here := public.from_point(uid, round(lat::numeric, 2)::double precision, round(lng::numeric, 2)::double precision);
  if here is null then return 'no_place'; end if;
  insert into public.court_alerts as a (user_id, miles, only_free, only_new, centre)
  values (uid, miles, coalesce(only_free, true), coalesce(only_new, false), here)
  on conflict (user_id) do update set miles = excluded.miles, only_free = excluded.only_free, only_new = excluded.only_new,
                                      centre = excluded.centre, updated_at = now();
  return 'on';
end $$;
revoke execute on function public.set_court_alerts(integer, boolean, boolean, double precision, double precision) from public, anon;
grant execute on function public.set_court_alerts(integer, boolean, boolean, double precision, double precision) to authenticated;

create or replace function public.stop_court_alerts()
returns void language sql security definer set search_path = '' as $$
  delete from public.court_alerts where user_id = auth.uid();
$$;
revoke execute on function public.stop_court_alerts() from public, anon;
grant execute on function public.stop_court_alerts() to authenticated;

-- When two club listings are merged, its free courts follow the one that is kept.
create or replace function public.move_courts_on_merge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.court_posts set club_id = new.merged_into where club_id = new.id;
  return new;
end $$;
revoke execute on function public.move_courts_on_merge() from public, anon, authenticated;
create trigger clubs_move_courts_on_merge after update of merged_into on public.clubs
  for each row when (new.merged_into is not null and new.merged_into is distinct from old.merged_into)
  execute function public.move_courts_on_merge();

/** Clears out days and courts that are over. */
create or replace function public.calendar_jobs(at timestamptz default now())
returns void language plpgsql security definer set search_path = '' as $$
declare today date := (at at time zone 'Europe/London')::date;
begin
  delete from public.free_slots where day < today;
  delete from public.free_match_notes where day < today;
  delete from public.court_asks a using public.court_posts p where p.id = a.post_id and p.starts_at < at - interval '7 days';
  delete from public.court_alert_log where sent_at < at - interval '30 days';
end $$;
revoke execute on function public.calendar_jobs(timestamptz) from public, anon, authenticated;

do $do$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('padelhunt-calendar', '10 3 * * *', 'select public.calendar_jobs()');
exception when others then
  raise notice 'Calendar tidying is not scheduled: %', sqlerrm;
end $do$;

-- ---------------------------------------------------------------------------
-- Plan a quest: which clubs, on which of my free days
-- ---------------------------------------------------------------------------

/** When to play in a part of a day so that a quest with set hours still counts. */
create or replace function public.quest_play_time(day date, part text, r jsonb)
returns timestamptz language sql stable set search_path = '' as $$
  with t as (select public.part_start(day, part) as usual,
                    case when r #>> '{scan,from_time}' is not null then (day + (r #>> '{scan,from_time}')::time) at time zone 'Europe/London' end as opens)
  select case when opens is not null and public.day_part(opens) = part
               and not public.quest_scan_ok(usual at time zone 'Europe/London', usual, usual, null,
                                            jsonb_build_object('from_time', r #> '{scan,from_time}', 'to_time', r #> '{scan,to_time}'))
              then opens else usual end from t;
$$;

/**
 * Works out how I could finish a quest, or reach its next step: clubs that still count, the nearest first with
 * a nudge for ones that help other quests too, on days I'm free, days a friend is free too first. Games already
 * in my calendar are used before anything new. Nothing is saved. The result is {"result": "ok", ...} or why not:
 * not_found, done, no_place, no_clubs, or no_days (nothing marked as free).
 */
create or replace function public.quest_plan(quest_slug text, lat double precision default null, lng double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  q public.quests;
  ctx public.quest_context;
  here extensions.geography;
  today date := (now() at time zone 'Europe/London')::date;
  last_day date;
  before integer;
  reached integer;
  p integer;
  target integer;
  picked jsonb := '[]';
  cands jsonb;
  days jsonb;
  g record;
  d jsonb;
  c jsonb;
  used text[] := '{}';
  used_days date[] := '{}';
  at timestamptz;
  scan_id bigint;
  finish date;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into q from public.quests qs where qs.slug = quest_slug and qs.audience = 'player' and public.quest_is_live(qs)
     and (not qs.pro_only or public.is_pro(uid));
  if q.id is null or coalesce(q.rule ->> 'count', 'clubs') in ('invites', 'swaps', 'meetups', 'complete_areas')
     or q.rule #>> '{scan,event}' is not null then
    return jsonb_build_object('result', 'not_found');
  end if;
  ctx := public.quest_context_for(uid);
  here := public.from_point(uid, lat, lng);
  if here is null then return jsonb_build_object('result', 'no_place'); end if;
  before := public.quest_progress_for(uid, q, ctx);
  target := coalesce((select min(t) from unnest(q.tier_targets) t where t > before), public.quest_goal_for(uid, q, ctx));
  if target is null then return jsonb_build_object('result', 'not_found'); end if;
  if before >= target then return jsonb_build_object('result', 'done'); end if;
  last_day := least(today + 60, coalesce((q.ends_at at time zone 'Europe/London')::date, today + 60));

  -- Clubs that could count, nearest first. For quests about new clubs, ones I haven't been to.
  select jsonb_agg(to_jsonb(x) order by x.metres) into cands from (
    select cl.id, cl.slug, cl.name, cl.town, round(extensions.st_distance(cl.location, here)) as metres,
           not exists (select 1 from public.scans s where s.user_id = uid and s.club_id = cl.id and not s.flagged) as new_club,
           (select count(distinct s.user_id)::int from public.scans s where s.club_id = cl.id and not s.flagged and s.user_id = any (ctx.friends)) as friends_been,
           not exists (select 1 from public.scans s join public.clubs c2 on c2.id = s.club_id
                        where s.user_id = uid and not s.flagged and c2.town = cl.town) as first_in_town
      from public.clubs cl
     where cl.partner_status = 'active' and public.club_is_listed(cl.status)
       and extensions.st_dwithin(cl.location, here, 160934)
       and public.quest_club_ok(cl, coalesce(q.rule -> 'club', '{}'), ctx, uid, q.id, now(), false)
       and (coalesce(q.rule ->> 'count', 'clubs') not in ('clubs', 'counties', 'groups')
            or not exists (select 1 from public.scans s where s.user_id = uid and s.club_id = cl.id and not s.flagged
                             and (not q.only_scans_in_window or s.scanned_at >= q.starts_at)))
     order by cl.location operator(extensions.<->) here limit greatest(12, (target - before) * 2)) x;
  if cands is null then return jsonb_build_object('result', 'no_clubs'); end if;

  -- What else each of the nearest ones helps with, worth three miles a quest.
  select jsonb_agg(y.c || jsonb_build_object('also', y.also, 'finishes', y.finishes) order by (y.c ->> 'metres')::numeric - 4828 * least(y.n, 3)) into cands
    from (
      select x.c, f.names -> 0 ->> 'title' as also, coalesce((f.names -> 0 ->> 'finishes')::boolean, false) as finishes, coalesce(jsonb_array_length(f.names), 0) as n
        from jsonb_array_elements(cands) with ordinality x(c, ord)
        left join lateral (
          select jsonb_agg(z) as names
            from jsonb_array_elements(case when x.ord <= 10 then public.quest_forecast(x.c ->> 'slug') -> 'quests' else '[]'::jsonb end) z
           where z ->> 'slug' <> q.slug and z ->> 'audience' = 'player') f on true) y;

  -- My free days, with the friends free on each: two days sooner for a day with company.
  select jsonb_agg(jsonb_build_object('day', f.day, 'part', f.part, 'starts_at', public.quest_play_time(f.day, f.part, q.rule),
                                      'friends', public.faces(fr.ids, uid))
                   order by f.day - case when cardinality(fr.ids) > 0 then 2 else 0 end, f.day,
                            array_position(array['evening', 'afternoon', 'morning'], f.part)) into days
    from public.free_between(array[uid], today, last_day) f
    cross join lateral (select coalesce(array_agg(o.user_id), '{}') as ids from public.free_between(public.circle_of(uid), f.day, f.day) o
                         where o.part = f.part) fr
   where not public.part_gone(f.day, f.part)
     and public.quest_scan_ok(public.quest_play_time(f.day, f.part, q.rule) at time zone 'Europe/London',
                              public.quest_play_time(f.day, f.part, q.rule), public.quest_play_time(f.day, f.part, q.rule), now(),
                              coalesce(q.rule -> 'scan', '{}') - 'joined_within_days' - 'new_club_only');

  -- Try it out with pretend scans, then take them all away again.
  reached := before;
  begin
    perform set_config('padelhunt.forecast', 'on', true);
    for g in select gm.id, gm.starts_at, cl.id as club_id, cl.slug, cl.name, cl.town, round(extensions.st_distance(cl.location, here)) as metres
               from public.games gm join public.game_players gp on gp.game_id = gm.id and gp.user_id = uid and gp.status = 'in'
               join public.clubs cl on cl.id = gm.club_id and cl.partner_status = 'active'
              where gm.cancelled_at is null and gm.starts_at > now() and (gm.starts_at at time zone 'Europe/London')::date <= last_day
              order by gm.starts_at limit 20 loop
      exit when reached >= target;
      insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
      values (uid, g.club_id, 'location', g.starts_at, (g.starts_at at time zone 'Europe/London')::date)
      on conflict do nothing returning id into scan_id;
      continue when scan_id is null;
      p := public.quest_progress_for(uid, q, ctx);
      if p > reached then
        reached := p;
        used := used || g.slug;
        used_days := used_days || (g.starts_at at time zone 'Europe/London')::date;
        picked := picked || jsonb_build_object('game_id', g.id, 'starts_at', g.starts_at, 'day', (g.starts_at at time zone 'Europe/London')::date,
                    'part', public.day_part(g.starts_at), 'club', jsonb_build_object('slug', g.slug, 'name', g.name, 'town', g.town, 'metres', g.metres));
      end if;
    end loop;
    for d in select x from jsonb_array_elements(coalesce(days, '[]'::jsonb)) x loop
      exit when reached >= target;
      continue when (d ->> 'day')::date = any (used_days);
      at := (d ->> 'starts_at')::timestamptz;
      for c in select x from jsonb_array_elements(cands) x loop
        continue when c ->> 'slug' = any (used) and coalesce(q.rule ->> 'count', 'clubs') not in ('visits', 'days', 'streak');
        insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
        values (uid, (c ->> 'id')::bigint, 'location', at, (d ->> 'day')::date) on conflict do nothing returning id into scan_id;
        continue when scan_id is null;
        p := public.quest_progress_for(uid, q, ctx);
        if p > reached then
          reached := p;
          used := used || (c ->> 'slug');
          used_days := used_days || (d ->> 'day')::date;
          picked := picked || jsonb_build_object('game_id', null, 'starts_at', at, 'day', d ->> 'day', 'part', d ->> 'part',
                                                 'friends', d -> 'friends', 'club', c - 'id');
          exit;
        end if;
        delete from public.scans where id = scan_id;
      end loop;
    end loop;
    raise exception using errcode = 'PH001', message = 'plan done';
  exception when sqlstate 'PH001' then null;   -- the pretend scans are gone again
  end;

  if jsonb_array_length(picked) = 0 and days is null then return jsonb_build_object('result', 'no_days', 'need', target - before); end if;
  if jsonb_array_length(picked) = 0 then return jsonb_build_object('result', 'no_clubs'); end if;
  select max((x ->> 'day')::date) into finish from jsonb_array_elements(picked) x;
  return jsonb_build_object(
    'result', 'ok', 'from', before, 'to', reached, 'target', target,
    'step', case when q.tier_targets is not null then (enum_range(null::public.badge_tier))[public.quest_steps_reached(q, target)] end,
    'finish', case when reached >= target then finish end,
    'miles', (select round(2 * sum((x #>> '{club,metres}')::numeric) / 1609.344) from jsonb_array_elements(picked) x),
    'visits', (select jsonb_agg(x order by x ->> 'day') from jsonb_array_elements(picked) x),
    'days', (select coalesce(jsonb_agg(x order by x ->> 'day'), '[]'::jsonb) from jsonb_array_elements(coalesce(days, '[]'::jsonb)) x),
    'clubs', (select coalesce(jsonb_agg(x - 'id'), '[]'::jsonb) from jsonb_array_elements(cands) x where not (x ->> 'slug' = any (used))));
end $$;
revoke execute on function public.quest_plan(text, double precision, double precision) from public, anon;
grant execute on function public.quest_plan(text, double precision, double precision) to authenticated;

-- ---------------------------------------------------------------------------
-- The words
-- ---------------------------------------------------------------------------

/** "£36" or "£7.50". */
create or replace function public.pounds(pence integer)
returns text language sql immutable set search_path = '' as $$
  select case when pence is null then null when pence % 100 = 0 then '£' || pence / 100 else '£' || to_char(pence / 100.0, 'FM99990.00') end;
$$;

/** What a free day or free court note says, or null when it's old news. */
create or replace function public.court_message(kind text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case kind
    when 'game_match' then (
      select jsonb_build_object('title', 'It''s a match',
        'body', case (extra ->> 'n')::int when 4 then 'Four' when 5 then 'Five' when 6 then 'Six' else extra ->> 'n' end
                || ' of you are free on ' || to_char((extra ->> 'day')::date, 'FMDay') || ' ' || (extra ->> 'part') || '. Suggest a game.',
        'url', '/calendar')
      where not public.part_gone((extra ->> 'day')::date, extra ->> 'part'))
    else (
      select case kind
        when 'court_free' then jsonb_build_object('title', 'A court''s come free',
          'body', c.name || ', ' || lower(left(public.near_when(p.starts_at), 1)) || substr(public.near_when(p.starts_at), 2)
                  || coalesce(', ' || public.pounds(p.price_pence), '') || '.')
        when 'game_court_ask' then jsonb_build_object('title', 'Fancy a game?',
          'body', '@' || by.handle || ' is asking about a court at ' || c.name || ', '
                  || lower(left(public.near_when(p.starts_at), 1)) || substr(public.near_when(p.starts_at), 2) || '.')
        when 'game_court_yes' then jsonb_build_object('title', '@' || by.handle || ' said yes',
          'body', 'They''ll play at ' || c.name || ', ' || lower(left(public.near_when(p.starts_at), 1)) || substr(public.near_when(p.starts_at), 2) || '.')
      end || jsonb_build_object('url', '/court/' || p.id)
      from public.court_posts p join public.clubs c on c.id = p.club_id
      left join public.profiles by on by.id = (extra ->> 'by')::uuid
      where p.id = (extra ->> 'post_id')::bigint and p.gone_at is null and p.starts_at > now()
        and (kind = 'court_free' or by.id is not null))
  end;
$$;
revoke execute on function public.court_message(text, uuid, jsonb) from public, anon, authenticated;

/** The words for every calendar note. Later migrations add crew games and club events. */
create or replace function public.calendar_message(kind text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when kind in ('game_match', 'court_free', 'game_court_ask', 'game_court_yes') then public.court_message(kind, player, extra) end;
$$;
revoke execute on function public.calendar_message(text, uuid, jsonb) from public, anon, authenticated;

-- As before, with the calendar's own notes passed on.
create or replace function public.push_message(note_id bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case n.kind
    when 'club_joined' then jsonb_build_object(
      'title', 'A club you wanted just joined',
      'body', c.name || ' is collectable now. Go and bag it!',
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
      'body', 'Your Crown coin is in your collection' ||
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
      select jsonb_build_object('title', 'You''re invited to a crew',
        'body', '@' || by.handle || ' wants you in ' || coalesce(cr.name, 'their crew') || '.', 'url', '/crew-invite')
      from public.crews cr join public.crew_invites ci on ci.crew_id = cr.id and ci.user_id = n.user_id
      where cr.id = (n.extra ->> 'crew_id')::bigint)
    when 'crew_joined' then (
      select jsonb_build_object('title', 'Your crew just grew',
        'body', '@' || by.handle || ' joined ' || coalesce(cr.name, 'your crew') || '.', 'url', '/crew')
      from public.crews cr where cr.id = (n.extra ->> 'crew_id')::bigint)
    when 'crew_quest_done' then jsonb_build_object(
      'title', 'Your crew finished a quest',
      'body', (n.extra ->> 'title') || ' is done, and you earned the coin.',
      'url', '/quest/' || (n.extra ->> 'quest'))
    when 'crew_name_removed' then jsonb_build_object(
      'title', 'Pick a new crew name',
      'body', 'Your crew''s name was taken down because it broke the rules.',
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
$$;
revoke execute on function public.push_message(bigint) from public, anon, authenticated;

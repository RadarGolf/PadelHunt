-- Club events: what's on, sign-up lists with a waiting list, scanning in at an event, quests about events, and what clubs see.
-- Who sees what:
--   * players see how many are going and which of their friends, never a stranger's name;
--   * a club sees a first name for its own list, and only totals for everything else;
--   * a total of planned visits is only shown once five or more are coming;
--   * names are deleted 30 days after an event.
-- Signing up earns nothing. An event only counts towards a quest when someone who was going scans in at it.

insert into public.settings (key, value, description, is_public) values
  ('events.basic_limit', '2', 'How many events a Basic club can have live at once', true),
  ('events.offer_minutes', '120', 'How long someone on a waiting list has to take a place', false),
  ('events.scan_early_minutes', '30', 'How long before an event starts a scan counts as being there', false),
  ('events.notes_a_week', '4', 'Most messages about new events one player gets in seven days', false),
  ('events.min_total', '5', 'Fewest players before a club sees a total of planned visits', false),
  ('events.keep_names_days', '30', 'Days after an event before its list is deleted', false)
on conflict (key) do nothing;

create table public.club_events (
  id uuid primary key default gen_random_uuid(),
  club_id bigint not null references public.clubs (id) on delete cascade,
  kind text not null check (kind in ('americano', 'social', 'women', 'beginners', 'coaching', 'tournament', 'open_day')),
  title text not null check (char_length(title) between 3 and 40),
  details text check (details is null or char_length(details) <= 400),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  level text not null default 'all' check (level in ('all', 'beginner', 'improver', '2-4')),
  adults_only boolean not null default true,
  -- link: players book on the club's own page. list: a free event with a PadelHunt sign-up list. Never both.
  booking text not null check (booking in ('link', 'list')),
  booking_url text check (booking_url is null or (booking_url ~ '^https://[^\s<>"]+$' and char_length(booking_url) <= 500)),
  price_pence integer check (price_pence is null or price_pence between 0 and 100000),
  places smallint check (places is null or places between 2 and 500),
  status text not null default 'draft' check (status in ('draft', 'live', 'off')),
  off_message text check (off_message is null or char_length(off_message) <= 200),
  -- Every week: the nights share a series, made a few weeks ahead for as long as `repeats` is on.
  series_id uuid,
  repeats boolean not null default false,
  taps integer not null default 0,        -- booking taps
  -- Kept after the list itself is deleted, for the club's totals.
  listed integer,
  told_at timestamptz,
  reminded_at timestamptz,
  tidied_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '14 hours'),
  check (booking = 'list' or booking_url is not null),
  check (booking = 'link' or (places is not null and coalesce(price_pence, 0) = 0))
);
create index club_events_club_idx on public.club_events (club_id, starts_at);
create index club_events_live_idx on public.club_events (starts_at) where status = 'live';
create index club_events_series_idx on public.club_events (series_id, starts_at);
create trigger club_events_updated_at before update on public.club_events
  for each row execute function public.set_updated_at();
create trigger audit_club_events after insert or delete or update of title, details, starts_at, ends_at, status, booking, booking_url, price_pence, places
  on public.club_events for each row execute function public.write_audit();

create table public.club_event_people (
  id bigint generated always as identity unique,
  event_id uuid not null references public.club_events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  state text not null check (state in ('going', 'waiting', 'offered', 'out', 'removed')),
  first_name text check (first_name is null or char_length(first_name) between 1 and 20),   -- for the club's list, and nothing else
  offered_until timestamptz,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index club_event_people_user_idx on public.club_event_people (user_id, state);

-- Who was there: someone who was going, and scanned in at the club while it was on.
create table public.club_event_scans (
  event_id uuid not null references public.club_events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  scan_id bigint not null references public.scans (id) on delete cascade,
  first_visit boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index club_event_scans_scan_idx on public.club_event_scans (scan_id);
create index club_event_scans_user_idx on public.club_event_scans (user_id);

create table public.club_follows (
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id bigint not null references public.clubs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, club_id)
);
create index club_follows_club_idx on public.club_follows (club_id);

-- "Tell me about new ones", one kind of event at a time. `centre` is rounded to about half a mile.
create table public.event_interests (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('americano', 'social', 'women', 'beginners', 'coaching', 'tournament', 'open_day')),
  centre extensions.geography(point, 4326) not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind)
);
create index event_interests_centre_idx on public.event_interests using gist (centre);

alter table public.club_events enable row level security;
alter table public.club_event_people enable row level security;
alter table public.club_event_scans enable row level security;
alter table public.club_follows enable row level security;
alter table public.event_interests enable row level security;
create policy club_event_people_own on public.club_event_people for select using (user_id = (select auth.uid()));
create policy club_event_scans_own on public.club_event_scans for select using (user_id = (select auth.uid()));
create policy club_follows_own on public.club_follows for select using (user_id = (select auth.uid()));
create policy event_interests_own on public.event_interests for select using (user_id = (select auth.uid()));
-- Events themselves are read through the functions below, which leave out drafts and who is going.
revoke all on public.club_events from anon, authenticated;
revoke all on public.club_event_people, public.club_event_scans, public.club_follows, public.event_interests from anon;
revoke insert, update, delete on public.club_event_people, public.club_event_scans, public.club_follows, public.event_interests from authenticated;

-- A Double XP token used on one event. It stays out of the app's "Double XP week" list.
alter table public.club_boosts add column event_id uuid references public.club_events (id) on delete set null;
create unique index club_boosts_event_idx on public.club_boosts (event_id) where event_id is not null;

create or replace function public.live_boosts()
returns table (club_id bigint, slug text, multiplier smallint, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.club_id, c.slug, b.multiplier, b.starts_at, b.ends_at
  from public.club_boosts b join public.clubs c on c.id = b.club_id
  where b.ends_at > now() and b.starts_at < now() + interval '14 days' and public.club_is_listed(c.status) and b.event_id is null;
$$;

-- ---------------------------------------------------------------------------
-- Places and the waiting list
-- ---------------------------------------------------------------------------

/** Places taken on a list, counting ones offered to someone who hasn't answered yet. */
create or replace function public.event_taken(event uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.club_event_people where event_id = event and (state = 'going' or (state = 'offered' and offered_until > now()));
$$;
revoke execute on function public.event_taken(uuid) from public, anon, authenticated;

/** Offers any free places to the people who have waited longest. Offers that ran out go to the next person. */
create or replace function public.event_fill(event uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  e public.club_events;
  who uuid;
  n integer := 0;
begin
  select * into e from public.club_events where id = event and status = 'live' and booking = 'list' and starts_at > now() for update;
  if e.id is null then return 0; end if;
  update public.club_event_people set state = 'out', offered_until = null where event_id = e.id and state = 'offered' and offered_until <= now();
  while public.event_taken(e.id) < e.places loop
    select user_id into who from public.club_event_people where event_id = e.id and state = 'waiting' order by joined_at, id limit 1;
    exit when who is null;
    update public.club_event_people set state = 'offered',
           offered_until = least(now() + make_interval(mins => public.setting_int('events.offer_minutes', 120)), e.starts_at)
     where event_id = e.id and user_id = who;
    perform public.add_note(who, 'event_offer', jsonb_build_object('event_id', e.id));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.event_fill(uuid) from public, anon, authenticated;

/** The live player quest an event would help with, and how far along it would be after scanning in. */
create or replace function public.event_quest(event_kind text, viewer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug', q.slug, 'title', q.title, 'to', coalesce(p.progress, 0) + 1,
                            'goal', coalesce((select min(t) from unnest(q.tier_targets) t where t > coalesce(p.progress, 0)), q.target))
    from public.quests q left join public.quest_progress p on p.quest_id = q.id and p.user_id = viewer
   where q.audience = 'player' and public.quest_is_live(q) and p.completed_at is null
     and q.rule #>> '{scan,event}' in ('any', event_kind) and (not q.pro_only or public.is_pro(viewer))
   order by q.rule #>> '{scan,event}' = 'any', q.sort_order, q.id limit 1;
$$;
revoke execute on function public.event_quest(text, uuid) from public, anon, authenticated;

/** One event as this player sees it. Drafts are never shown. */
create or replace function public.event_view(target_event uuid, viewer uuid, here extensions.geography)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'kind', e.kind, 'title', e.title, 'details', e.details, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
    'day', (e.starts_at at time zone 'Europe/London')::date, 'part', public.day_part(e.starts_at),
    'level', e.level, 'adults_only', e.adults_only, 'booking', e.booking, 'booking_url', e.booking_url, 'price_pence', e.price_pence,
    'places', e.places, 'taken', case when e.booking = 'list' then public.event_taken(e.id) end,
    'waiting', (select count(*)::int from public.club_event_people w where w.event_id = e.id and w.state = 'waiting'),
    'off', e.status = 'off', 'off_message', e.off_message, 'over', e.ends_at < now(), 'weekly', e.repeats,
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
revoke execute on function public.event_view(uuid, uuid, extensions.geography) from public, anon, authenticated;

create or replace function public.event_detail(event uuid, lat double precision default null, lng double precision default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  v := public.event_view(event, uid, public.from_point(uid, lat, lng));
  if v is null then return null; end if;
  return v || jsonb_build_object('quest', public.event_quest(v ->> 'kind', uid));
end $$;
revoke execute on function public.event_detail(uuid, double precision, double precision) from public, anon;
grant execute on function public.event_detail(uuid, double precision, double precision) to authenticated;

/** What a shared link shows to someone without the app: the event, and nobody who is going. */
create or replace function public.event_link(event uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', e.title, 'kind', e.kind, 'details', e.details, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'level', e.level,
                            'adults_only', e.adults_only, 'price_pence', e.price_pence, 'booking', e.booking, 'off', e.status = 'off',
                            'club', c.name, 'town', c.town, 'slug', c.slug)
    from public.club_events e join public.clubs c on c.id = e.club_id
   where e.id = event and e.status <> 'draft' and public.club_is_listed(c.status);
$$;
grant execute on function public.event_link(uuid) to anon, authenticated;

/**
 * What's on within reach in the next eight weeks, soonest first, one night of each weekly event.
 * `find` matches the event's name, its kind, the club or the town.
 */
create or replace function public.whats_on(lat double precision default null, lng double precision default null, miles integer default 25,
                                           only_kind text default null, find text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  here extensions.geography;
  want text := '%' || replace(replace(replace(lower(btrim(coalesce(find, ''))), '\', ''), '%', ''), '_', '') || '%';
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  here := public.from_point(uid, lat, lng);
  return jsonb_build_object(
    'placed', here is not null,
    'interests', (select coalesce(jsonb_agg(kind), '[]'::jsonb) from public.event_interests where user_id = uid),
    'events', coalesce((
      select jsonb_agg(public.event_view(x.id, uid, here) order by x.starts_at) from (
        select * from (
          select distinct on (coalesce(e.series_id, e.id)) e.id, e.starts_at
            from public.club_events e join public.clubs c on c.id = e.club_id
           where e.status = 'live' and e.ends_at > now() and e.starts_at < now() + interval '56 days' and public.club_is_listed(c.status)
             and (here is null or extensions.st_dwithin(c.location, here, least(greatest(miles, 1), 100) * 1609.344))
             and (only_kind is null or e.kind = only_kind)
             and lower(e.title || ' ' || replace(e.kind, '_', ' ') || ' ' || c.name || ' ' || coalesce(c.town, '')) like want
           order by coalesce(e.series_id, e.id), e.starts_at) y
         order by y.starts_at limit 60) x), '[]'::jsonb));
end $$;
revoke execute on function public.whats_on(double precision, double precision, integer, text, text) from public, anon;
grant execute on function public.whats_on(double precision, double precision, integer, text, text) to authenticated;

/** What's on at one club, and whether I follow it. */
create or replace function public.club_whats_on(club_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cid bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select id into cid from public.clubs where slug = club_slug and public.club_is_listed(status);
  if cid is null then return null; end if;
  return jsonb_build_object(
    'following', exists (select 1 from public.club_follows where user_id = uid and club_id = cid),
    'events', coalesce((select jsonb_agg(public.event_view(x.id, uid, null) order by x.starts_at) from (
        select distinct on (coalesce(e.series_id, e.id)) e.id, e.starts_at from public.club_events e
         where e.club_id = cid and e.status = 'live' and e.ends_at > now() order by coalesce(e.series_id, e.id), e.starts_at) x), '[]'::jsonb),
    'courts', coalesce((select jsonb_agg(public.court_view(p.id, uid, null) order by p.starts_at) from public.court_posts p
                         where p.club_id = cid and p.gone_at is null and p.starts_at > now()), '[]'::jsonb));
end $$;
revoke execute on function public.club_whats_on(text) from public, anon;
grant execute on function public.club_whats_on(text) to authenticated;

create or replace function public.follow_club(club_slug text, following boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cid bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select id into cid from public.clubs where slug = club_slug and public.club_is_listed(status);
  if cid is null then return false; end if;
  if following then
    insert into public.club_follows (user_id, club_id) values (uid, cid) on conflict do nothing;
  else
    delete from public.club_follows where user_id = uid and club_id = cid;
  end if;
  return coalesce(following, false);
end $$;
revoke execute on function public.follow_club(text, boolean) from public, anon;
grant execute on function public.follow_club(text, boolean) to authenticated;

/** "Tell me about new ones". Answers 'on', 'off', or 'no_place' when we don't know where to look. */
create or replace function public.set_event_interest(event_kind text, wanted boolean, lat double precision default null, lng double precision default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  here extensions.geography;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not coalesce(wanted, false) then
    delete from public.event_interests where user_id = uid and kind = event_kind;
    return 'off';
  end if;
  here := public.from_point(uid, round(lat::numeric, 2)::double precision, round(lng::numeric, 2)::double precision);
  if here is null then return 'no_place'; end if;
  insert into public.event_interests (user_id, kind, centre) values (uid, event_kind, here)
  on conflict (user_id, kind) do update set centre = excluded.centre;
  return 'on';
end $$;
revoke execute on function public.set_event_interest(text, boolean, double precision, double precision) from public, anon;
grant execute on function public.set_event_interest(text, boolean, double precision, double precision) to authenticated;

-- ---------------------------------------------------------------------------
-- Going
-- ---------------------------------------------------------------------------

/**
 * Takes a place on a list, or joins the waiting list when it's full. Also how an offered place is taken.
 * Answers 'going', 'waiting', 'adults' (it's 18 and over), 'name', 'over', 'off', 'removed' or 'not_found'.
 */
create or replace function public.join_event(event uuid, first_name text, over_18 boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  e public.club_events;
  mine public.club_event_people;
  answer text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then return 'held'; end if;
  select * into e from public.club_events where id = event and status <> 'draft' and booking = 'list' for update;
  if e.id is null then return 'not_found'; end if;
  if e.status = 'off' then return 'off'; end if;
  if e.ends_at < now() then return 'over'; end if;
  select * into mine from public.club_event_people p where p.event_id = e.id and p.user_id = uid;
  if mine.state = 'removed' then return 'removed'; end if;
  if mine.state = 'going' then return 'going'; end if;
  first_name := coalesce(nullif(btrim(first_name), ''), mine.first_name);
  if first_name is null or char_length(first_name) > 20 or first_name !~ '^[[:alpha:]][[:alpha:] ''’-]*$' or public.text_needs_review(first_name) is not null then return 'name'; end if;
  if e.adults_only and not coalesce(over_18, false) and mine.state is distinct from 'offered' then return 'adults'; end if;
  if (mine.state = 'offered' and mine.offered_until > now())
     or (public.event_taken(e.id) < e.places
         and not exists (select 1 from public.club_event_people w where w.event_id = e.id and w.state = 'waiting' and w.user_id <> uid)) then
    answer := 'going';
  else
    answer := 'waiting';
  end if;
  insert into public.club_event_people as p (event_id, user_id, state, first_name) values (e.id, uid, answer, first_name)
  on conflict (event_id, user_id) do update set state = excluded.state, first_name = excluded.first_name, offered_until = null,
         joined_at = case when p.state = 'waiting' then p.joined_at else now() end;
  return answer;
end $$;
revoke execute on function public.join_event(uuid, text, boolean) from public, anon;
grant execute on function public.join_event(uuid, text, boolean) to authenticated;

/** For events booked on the club's own page: I say I've booked, or that I didn't in the end. */
create or replace function public.say_booked(event uuid, booked boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  e public.club_events;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into e from public.club_events where id = event and booking = 'link' and status = 'live' and ends_at > now();
  if e.id is null then return 'not_found'; end if;
  insert into public.club_event_people (event_id, user_id, state) values (e.id, uid, case when booked then 'going' else 'out' end)
  on conflict (event_id, user_id) do update set state = excluded.state;
  return case when booked then 'going' else 'out' end;
end $$;
revoke execute on function public.say_booked(uuid, boolean) from public, anon;
grant execute on function public.say_booked(uuid, boolean) to authenticated;

/** "I can't make it": gives up a place, an offer or a spot in the queue. The next person is offered it straight away. */
create or replace function public.leave_event(event uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  update public.club_event_people set state = 'out', offered_until = null
   where event_id = event and user_id = auth.uid() and state in ('going', 'waiting', 'offered');
  if not found then return false; end if;
  perform public.event_fill(event);
  return true;
end $$;
revoke execute on function public.leave_event(uuid) from public, anon;
grant execute on function public.leave_event(uuid) to authenticated;

/** Counts a tap on an event's booking button, for the club's totals. */
create or replace function public.tap_event(event uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare club bigint;
begin
  if auth.uid() is null then return; end if;
  update public.club_events set taps = taps + 1 where id = event and status = 'live' and booking = 'link' returning club_id into club;
  if club is not null then perform public.add_use('club_book', club); end if;
end $$;
revoke execute on function public.tap_event(uuid) from public, anon;
grant execute on function public.tap_event(uuid) to authenticated;

/** Tells friends or the whole crew about an event. Each person hears about one event from one friend once. */
create or replace function public.invite_to_event(event uuid, handles text[] default '{}', whole_crew boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  who uuid;
  n integer := 0;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null)
     or not exists (select 1 from public.club_events where id = event and status = 'live' and ends_at > now()) then return 0; end if;
  for who in select p.id from public.profiles p
              where p.id = any (public.circle_of(uid))
                and (p.handle = any (coalesce(handles, '{}')::extensions.citext[])
                     or (coalesce(whole_crew, false) and public.crew_of(p.id) = public.crew_of(uid)))
                and not exists (select 1 from public.club_event_people x where x.event_id = event and x.user_id = p.id and x.state in ('going', 'waiting', 'offered', 'removed'))
                and not exists (select 1 from public.player_notifications n where n.user_id = p.id and n.kind = 'event_invite'
                                  and n.extra ->> 'event_id' = event::text and n.extra ->> 'by' = uid::text)
              order by p.handle limit 40 loop
    perform public.add_note(who, 'event_invite', jsonb_build_object('event_id', event, 'by', uid));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.invite_to_event(uuid, text[], boolean) from public, anon;
grant execute on function public.invite_to_event(uuid, text[], boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Scanning in at an event, and quests that ask for it
-- ---------------------------------------------------------------------------

/** Was this scan made at a club event of this kind ('any' for all of them)? */
create or replace function public.scan_at_event(scan bigint, event_kind text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.club_event_scans x join public.club_events e on e.id = x.event_id
                  where x.scan_id = scan and (event_kind = 'any' or e.kind = event_kind));
$$;
revoke execute on function public.scan_at_event(bigint, text) from public, anon, authenticated;

/** Checks someone in to any event they're going to at this club that is on at this time. Returns how many. */
create or replace function public.event_check_in(player uuid, club bigint, scan bigint, at timestamptz)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.club_event_scans (event_id, user_id, scan_id, first_visit)
    select e.id, player, scan, not exists (select 1 from public.scans s where s.user_id = player and s.club_id = club and s.id <> scan and not s.flagged)
      from public.club_events e join public.club_event_people p on p.event_id = e.id and p.user_id = player and p.state = 'going'
     where e.club_id = club and e.status = 'live'
       and at >= e.starts_at - make_interval(mins => public.setting_int('events.scan_early_minutes', 30)) and at <= e.ends_at
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.event_check_in(uuid, bigint, bigint, timestamptz) from public, anon, authenticated;

-- Triggers fire in name order, so this runs before scans_refresh_quests works out what the scan did.
create or replace function public.scans_check_in()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('padelhunt.forecast', true) = 'on' or new.flagged then return null; end if;
  perform public.event_check_in(new.user_id, new.club_id, new.id, new.scanned_at);
  return null;
end $$;
revoke execute on function public.scans_check_in() from public, anon, authenticated;
create trigger scans_check_in after insert on public.scans for each row execute function public.scans_check_in();

-- The three places that decide whether a scan counts, each with the same new question.
create or replace function public.quest_matches(target_user uuid, q public.quests, ctx public.quest_context)
returns table(scan_id bigint, club_id bigint, scanned_at timestamptz, scan_day date, bucket date) language sql stable security definer set search_path = '' as $$
  with mine as (
    select s.*, min(s.scanned_at) over (partition by s.club_id) as first_at,
           (s.scanned_at at time zone 'Europe/London') as local_at
    from public.scans s where s.user_id = target_user and not s.flagged
  )
  select m.id, m.club_id, m.scanned_at, m.scan_day,
         case q.rule ->> 'per'
           when 'day' then m.scan_day
           when 'weekend' then case when extract(isodow from m.scan_day) in (6, 7)
                                    then m.scan_day - (extract(isodow from m.scan_day)::int - 6) end
           when 'week' then date_trunc('week', m.scan_day)::date
           when 'month' then date_trunc('month', m.scan_day)::date
           else date '2000-01-01' end
  from mine m join public.clubs c on c.id = m.club_id
  where (not q.only_scans_in_window or (m.scanned_at >= q.starts_at and (q.ends_at is null or m.scanned_at < q.ends_at)))
    and public.quest_scan_ok(m.local_at, m.scanned_at, m.first_at, c.partner_since, coalesce(q.rule -> 'scan', '{}'))
    and (q.rule #>> '{scan,event}' is null or public.scan_at_event(m.id, q.rule #>> '{scan,event}'))
    and public.quest_club_ok(c, coalesce(q.rule -> 'club', '{}'), ctx, target_user, q.id, m.first_at, false);
$$;

create or replace function public.quest_scan_counts(s public.scans, q public.quests, ctx public.quest_context)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (not q.only_scans_in_window or (s.scanned_at >= q.starts_at and (q.ends_at is null or s.scanned_at < q.ends_at)))
       and public.quest_scan_ok(s.scanned_at at time zone 'Europe/London', s.scanned_at, mine.first_at, c.partner_since,
                                coalesce(q.rule -> 'scan', '{}'))
       and (q.rule #>> '{scan,event}' is null or public.scan_at_event(s.id, q.rule #>> '{scan,event}'))
       and public.quest_club_ok(c, coalesce(q.rule -> 'club', '{}'), ctx, s.user_id, q.id, mine.first_at, false)
      from public.clubs c
      cross join lateral (select min(f.scanned_at) as first_at from public.scans f
                           where f.user_id = s.user_id and f.club_id = s.club_id and not f.flagged) mine
     where c.id = s.club_id and not s.flagged), false);
$$;

create or replace function public.crew_quest_matches(target_crew bigint, q public.quests)
returns table(scan_id bigint, user_id uuid, club_id bigint, scanned_at timestamptz, scan_day date, bucket date) language sql stable security definer set search_path = '' as $$
  select s.id, s.user_id, s.club_id, s.scanned_at, s.scan_day,
         case q.rule ->> 'per'
           when 'day' then s.scan_day
           when 'weekend' then case when extract(isodow from s.scan_day) in (6, 7)
                                    then s.scan_day - (extract(isodow from s.scan_day)::int - 6) end
           when 'week' then date_trunc('week', s.scan_day)::date
           when 'month' then date_trunc('month', s.scan_day)::date
           else date '2000-01-01' end
  from public.crew_members m
  join public.scans s on s.user_id = m.user_id and not s.flagged
                     and s.scanned_at >= m.joined_at and (m.left_at is null or s.scanned_at < m.left_at)
  join public.clubs c on c.id = s.club_id
  cross join lateral (select min(f.scanned_at) as first_at from public.scans f
                       where f.user_id = s.user_id and f.club_id = s.club_id and not f.flagged) mine
  where m.crew_id = target_crew
    and (not q.only_scans_in_window or (s.scanned_at >= q.starts_at and (q.ends_at is null or s.scanned_at < q.ends_at)))
    and public.quest_scan_ok(s.scanned_at at time zone 'Europe/London', s.scanned_at, mine.first_at, c.partner_since,
                             coalesce(q.rule -> 'scan', '{}'))
    and (q.rule #>> '{scan,event}' is null or public.scan_at_event(s.id, q.rule #>> '{scan,event}'))
    and public.quest_club_ok(c, coalesce(q.rule -> 'club', '{}'), null::public.quest_context, s.user_id, q.id, mine.first_at, false);
$$;

create or replace function public.quest_rule_ok(r jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(r) = 'object'
    and coalesce(r ->> 'count', 'clubs') in
        ('clubs', 'visits', 'days', 'counties', 'groups', 'streak', 'complete_areas', 'meetups', 'invites', 'swaps', 'together')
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

/**
 * Records a scan, as before, and says which event it was for. A second scan on the same day pays nothing for the visit,
 * but still checks the player in to an event that is on now, so an event quest can move.
 */
create or replace function public.record_scan(
  club_slug text, scan_code text, lat double precision default null, lng double precision default null, accuracy_m double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  res jsonb := public.record_scan_rewards(club_slug, scan_code, lat, lng, accuracy_m);
  club bigint;
  s public.scans;
  at timestamptz := coalesce(nullif(current_setting('padelhunt.scan_at', true), '')::timestamptz, now());
  e public.club_events;
  again boolean := false;
  crew bigint;
begin
  if res ->> 'result' not in ('collected', 'visited', 'already_today') then return res; end if;
  select id into club from public.clubs where slug = club_slug;
  if res ->> 'result' = 'already_today' then
    select * into s from public.scans where user_id = uid and club_id = club and scan_day = (at at time zone 'Europe/London')::date and not flagged;
    -- Only from the desk, like any other scan.
    if s.id is null or lat is null or lng is null or accuracy_m is null or accuracy_m > public.setting_int('scan.max_accuracy_m', 150)
       or not exists (select 1 from public.clubs c where c.id = club and extensions.st_dwithin(
             c.location, extensions.st_makepoint(lng, lat)::extensions.geography, public.setting_int('scan.max_distance_m', 300)))
       or public.event_check_in(uid, club, s.id, at) = 0 then return res; end if;
    again := true;
    perform public.refresh_quest_progress(uid);
    crew := public.crew_of(uid);
    if crew is not null then perform public.refresh_crew_quests(crew, uid, s); end if;
  else
    res := res || jsonb_build_object('crew', public.crew_scan_result(uid, club));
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
-- What the club does
-- ---------------------------------------------------------------------------

/** The club this event belongs to, when the signed-in person may run it. */
create or replace function public.my_club_event(event uuid)
returns public.club_events language plpgsql stable security definer set search_path = '' as $$
declare e public.club_events;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into e from public.club_events where id = event;
  if e.id is null or not public.runs_club(e.club_id) then raise exception 'Only the club''s team can do this' using errcode = '42501'; end if;
  return e;
end $$;
revoke execute on function public.my_club_event(uuid) from public, anon, authenticated;

/** Tells followers and nearby players who asked for this kind of event. Once for each event or weekly series. */
create or replace function public.tell_about_event(event uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  e public.club_events;
  who uuid;
  n integer := 0;
begin
  update public.club_events set told_at = now() where id = event and status = 'live' and told_at is null returning * into e;
  if e.id is null then return 0; end if;
  for who in
    select p.id from public.profiles p
     where p.held_at is null
       and (exists (select 1 from public.club_follows f where f.user_id = p.id and f.club_id = e.club_id)
            or exists (select 1 from public.event_interests i join public.clubs c on c.id = e.club_id
                        where i.user_id = p.id and i.kind = e.kind and extensions.st_dwithin(i.centre, c.location, 25 * 1609.344)))
       and (select count(*) from public.player_notifications x where x.user_id = p.id and x.kind = 'event_new' and x.created_at > now() - interval '7 days')
           < public.setting_int('events.notes_a_week', 4)
  loop
    perform public.add_note(who, 'event_new', jsonb_build_object('event_id', e.id));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.tell_about_event(uuid) from public, anon, authenticated;

/** Adds the next nights of every weekly event, five weeks ahead, at the same time by the clock. */
create or replace function public.extend_weekly_events(only_series uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  e public.club_events;
  n integer := 0;
begin
  for e in select distinct on (series_id) * from public.club_events
            where repeats and series_id is not null and (only_series is null or series_id = only_series)
            order by series_id, starts_at desc loop
    continue when public.club_tier(e.club_id) <> 'gold';
    while e.starts_at < now() + interval '28 days' loop
      e.starts_at := ((e.starts_at at time zone 'Europe/London') + interval '7 days') at time zone 'Europe/London';
      e.ends_at := ((e.ends_at at time zone 'Europe/London') + interval '7 days') at time zone 'Europe/London';
      insert into public.club_events (club_id, kind, title, details, starts_at, ends_at, level, adults_only, booking, booking_url, price_pence, places,
                                      status, series_id, repeats, told_at, created_by)
      values (e.club_id, e.kind, e.title, e.details, e.starts_at, e.ends_at, e.level, e.adults_only, e.booking, e.booking_url, e.price_pence, e.places,
              'live', e.series_id, true, now(), e.created_by);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.extend_weekly_events(uuid) from public, anon, authenticated;

/** How many events (a weekly one counts once) this club has live. */
create or replace function public.club_live_events(target_club bigint)
returns integer language sql stable security definer set search_path = '' as $$
  select count(distinct coalesce(series_id, id))::int from public.club_events where club_id = target_club and status = 'live' and ends_at > now();
$$;
revoke execute on function public.club_live_events(bigint) from public, anon, authenticated;

/**
 * Adds an event, or changes one. `form` holds kind, title, details, starts_at, ends_at, level, adults_only, booking, booking_url,
 * price_pence, places, weekly and live (false keeps it as a draft). People who are going hear when the time moves.
 * Changing a weekly event changes the nights after it too. Returns {"result": "saved", "id": ...} or {"result": why not}.
 */
create or replace function public.save_event(club_slug text, form jsonb, event uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  c public.clubs;
  old public.club_events;
  tier text;
  t text := btrim(coalesce(form ->> 'title', ''));
  about text := nullif(btrim(form ->> 'details'), '');
  starts timestamptz := (form ->> 'starts_at')::timestamptz;
  ends timestamptz := (form ->> 'ends_at')::timestamptz;
  book text := form ->> 'booking';
  link text := nullif(btrim(form ->> 'booking_url'), '');
  price integer := nullif(form ->> 'price_pence', '')::int;
  spaces integer := nullif(form ->> 'places', '')::int;
  weekly boolean := coalesce((form ->> 'weekly')::boolean, false);
  live boolean := coalesce((form ->> 'live')::boolean, true);
  shift interval;
  saved uuid;
  p record;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into c from public.clubs where slug = club_slug and public.club_is_listed(status) for update;
  if c.id is null or not public.runs_club(c.id) then raise exception 'Only the club''s team can do this' using errcode = '42501'; end if;
  tier := public.club_tier(c.id);
  if tier = 'inactive' then return jsonb_build_object('result', 'no_plan'); end if;
  if event is not null then
    select * into old from public.club_events where id = event and club_id = c.id;
    if old.id is null or old.status = 'off' or old.ends_at < now() then return jsonb_build_object('result', 'not_found'); end if;
    live := live or old.status = 'live';   -- a live event is called off, never quietly hidden
  end if;
  if char_length(t) not between 3 and 40 or public.text_needs_review(t) is not null then return jsonb_build_object('result', 'title'); end if;
  if char_length(coalesce(about, '')) > 400 or public.text_needs_review(about) is not null then return jsonb_build_object('result', 'details'); end if;
  if coalesce(form ->> 'kind', '') not in ('americano', 'social', 'women', 'beginners', 'coaching', 'tournament', 'open_day') then return jsonb_build_object('result', 'kind'); end if;
  if coalesce(form ->> 'level', 'all') not in ('all', 'beginner', 'improver', '2-4') then return jsonb_build_object('result', 'level'); end if;
  if starts is null or ends is null or ends <= starts or ends > starts + interval '14 hours' then return jsonb_build_object('result', 'times'); end if;
  if starts < now() and starts is distinct from old.starts_at then return jsonb_build_object('result', 'past'); end if;
  if starts > now() + interval '1 year' then return jsonb_build_object('result', 'too_far'); end if;
  if book = 'link' then
    link := coalesce(link, c.booking_url);
    if link is null or link !~ '^https://[^\s<>"]+$' or char_length(link) > 500 then return jsonb_build_object('result', 'booking_url'); end if;
    if price is not null and price not between 0 and 100000 then return jsonb_build_object('result', 'price'); end if;
    spaces := null;
  elsif book = 'list' then
    if spaces is null or spaces not between 2 and 500 then return jsonb_build_object('result', 'places'); end if;
    if coalesce(price, 0) > 0 then return jsonb_build_object('result', 'price'); end if;
    if old.id is not null and spaces < public.event_taken(old.id) then return jsonb_build_object('result', 'places'); end if;
    link := null;
    price := null;
  else
    return jsonb_build_object('result', 'booking');
  end if;
  -- People already on a list can't be moved to a booking page, or the other way round.
  if old.id is not null and old.booking <> book and exists (select 1 from public.club_event_people where event_id = old.id and state in ('going', 'waiting', 'offered')) then
    return jsonb_build_object('result', 'booking');
  end if;
  if weekly and tier <> 'gold' then return jsonb_build_object('result', 'gold'); end if;
  if live and tier <> 'gold' and old.status is distinct from 'live'
     and public.club_live_events(c.id) >= public.setting_int('events.basic_limit', 2) then return jsonb_build_object('result', 'limit'); end if;

  if old.id is null then
    insert into public.club_events (club_id, kind, title, details, starts_at, ends_at, level, adults_only, booking, booking_url, price_pence, places, status, repeats, created_by)
    values (c.id, form ->> 'kind', t, about, starts, ends, coalesce(form ->> 'level', 'all'), coalesce((form ->> 'adults_only')::boolean, true), book, link, price, spaces,
            case when live then 'live' else 'draft' end, weekly, auth.uid()) returning id into saved;
  else
    saved := old.id;
    shift := (starts at time zone 'Europe/London') - (old.starts_at at time zone 'Europe/London');
    -- This night, and for a weekly event the ones after it, moved by the same amount.
    update public.club_events e set kind = form ->> 'kind', title = t, details = about, level = coalesce(form ->> 'level', 'all'),
           adults_only = coalesce((form ->> 'adults_only')::boolean, true), booking = book, booking_url = link, price_pence = price, places = spaces,
           starts_at = ((e.starts_at at time zone 'Europe/London') + shift) at time zone 'Europe/London',
           ends_at = ((e.starts_at at time zone 'Europe/London') + shift + (ends - starts)) at time zone 'Europe/London',
           status = case when live and e.status = 'draft' then 'live' else e.status end, repeats = weekly,
           reminded_at = case when shift = interval '0' then e.reminded_at end
     where e.id = old.id or (old.series_id is not null and e.series_id = old.series_id and e.starts_at > old.starts_at and e.status = 'live');
    update public.club_boosts b set starts_at = e.starts_at - interval '30 minutes', ends_at = e.ends_at from public.club_events e where e.id = b.event_id and e.club_id = c.id and b.starts_at > now();
    if shift <> interval '0' and old.status = 'live' then
      for p in select x.user_id, x.event_id from public.club_event_people x join public.club_events e on e.id = x.event_id
                where (e.id = old.id or (old.series_id is not null and e.series_id = old.series_id and e.starts_at > old.starts_at)) and x.state in ('going', 'waiting', 'offered') loop
        perform public.add_note(p.user_id, 'event_changed', jsonb_build_object('event_id', p.event_id));
      end loop;
    end if;
    if not weekly and old.repeats then
      -- No longer weekly: later nights nobody has joined go, and the rest stand on their own.
      delete from public.club_events e where e.series_id = old.series_id and e.starts_at > starts and e.id <> old.id
         and not exists (select 1 from public.club_event_people x where x.event_id = e.id and x.state in ('going', 'waiting', 'offered'))
         and not exists (select 1 from public.club_boosts b where b.event_id = e.id);
      update public.club_events e set repeats = false where e.series_id = old.series_id;
    end if;
    perform public.event_fill(saved);
  end if;
  if weekly and live then
    update public.club_events set series_id = coalesce(series_id, id) where id = saved;
    perform public.extend_weekly_events((select series_id from public.club_events where id = saved));
  end if;
  if live then perform public.tell_about_event(saved); end if;
  return jsonb_build_object('result', 'saved', 'id', saved);
end $$;
revoke execute on function public.save_event(text, jsonb, uuid) from public, anon;
grant execute on function public.save_event(text, jsonb, uuid) to authenticated;

/** Throws away an event that was never put live. */
create or replace function public.delete_draft_event(event uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare e public.club_events := public.my_club_event(event);
begin
  delete from public.club_events where id = e.id and status = 'draft';
  return found;
end $$;
revoke execute on function public.delete_draft_event(uuid) from public, anon;
grant execute on function public.delete_draft_event(uuid) to authenticated;

/** Calls off one night: tells everyone, takes it off the page and gives back a Double XP token. Returns how many were told. */
create or replace function public.call_off_event(event uuid, message text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  e public.club_events := public.my_club_event(event);
  who uuid;
  n integer := 0;
begin
  message := nullif(btrim(message), '');
  if char_length(coalesce(message, '')) > 200 or public.text_needs_review(message) is not null then return jsonb_build_object('result', 'message'); end if;
  update public.club_events set status = 'off', off_message = message where id = e.id and status = 'live' and ends_at > now();
  if not found then return jsonb_build_object('result', 'not_found'); end if;
  delete from public.club_boosts where event_id = e.id and starts_at > now();
  for who in select user_id from public.club_event_people where event_id = e.id and state in ('going', 'waiting', 'offered') loop
    -- Straight to the inbox, even with event messages off: they were on their way.
    insert into public.player_notifications (user_id, kind, extra) values (who, 'event_off', jsonb_build_object('event_id', e.id));
    n := n + 1;
  end loop;
  return jsonb_build_object('result', 'off', 'told', n);
end $$;
revoke execute on function public.call_off_event(uuid, text) from public, anon;
grant execute on function public.call_off_event(uuid, text) to authenticated;

/** A message to everyone with a place, three a day at most. */
create or replace function public.message_event(event uuid, message text)
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  e public.club_events := public.my_club_event(event);
  who uuid;
  n integer := 0;
begin
  message := btrim(coalesce(message, ''));
  if char_length(message) not between 3 and 200 or public.text_needs_review(message) is not null then return jsonb_build_object('result', 'message'); end if;
  if e.status <> 'live' or e.ends_at < now() then return jsonb_build_object('result', 'not_found'); end if;
  if (select count(distinct x.extra ->> 'message') from public.player_notifications x where x.kind = 'event_message' and x.extra ->> 'event_id' = e.id::text
        and x.created_at > now() - interval '1 day') >= 3 then return jsonb_build_object('result', 'too_many'); end if;
  for who in select user_id from public.club_event_people where event_id = e.id and state = 'going' loop
    perform public.add_note(who, 'event_message', jsonb_build_object('event_id', e.id, 'message', message));
    n := n + 1;
  end loop;
  return jsonb_build_object('result', 'sent', 'told', n);
end $$;
revoke execute on function public.message_event(uuid, text) from public, anon;
grant execute on function public.message_event(uuid, text) to authenticated;

/** Takes someone off the list. They're told, and can't join this one again. */
create or replace function public.remove_from_event(event uuid, person bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  e public.club_events := public.my_club_event(event);
  who uuid;
begin
  update public.club_event_people set state = 'removed', offered_until = null
   where event_id = e.id and id = person and state in ('going', 'waiting', 'offered') returning user_id into who;
  if who is null then return false; end if;
  perform public.add_note(who, 'event_removed', jsonb_build_object('event_id', e.id));
  perform public.event_fill(e.id);
  return true;
end $$;
revoke execute on function public.remove_from_event(uuid, bigint) from public, anon;
grant execute on function public.remove_from_event(uuid, bigint) to authenticated;

/** A Gold club makes one event Double XP with one of its tokens, from 30 minutes before the start until the end. */
create or replace function public.use_token_on_event(event uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  e public.club_events := public.my_club_event(event);
  st jsonb;
  slug text;
begin
  select c.slug into slug from public.clubs c where c.id = e.club_id for update;
  if e.status <> 'live' or e.starts_at < now() then return 'not_found'; end if;
  if exists (select 1 from public.club_boosts where event_id = e.id) then return 'already'; end if;
  st := public.club_boost_status(slug);
  if st ->> 'tier' <> 'gold' then return 'gold'; end if;
  if (st ->> 'left')::int < 1 then return 'no_tokens'; end if;
  if exists (select 1 from public.club_boosts where club_id = e.club_id and starts_at < e.ends_at and ends_at > e.starts_at) then return 'overlap'; end if;
  insert into public.club_boosts (club_id, starts_at, ends_at, source, created_by, event_id)
  values (e.club_id, e.starts_at - interval '30 minutes', e.ends_at, 'token', auth.uid(), e.id);
  return 'on';
end $$;
revoke execute on function public.use_token_on_event(uuid) from public, anon;
grant execute on function public.use_token_on_event(uuid) to authenticated;

/** One event for the club's team: its details, its totals, and first names when it's a PadelHunt list. */
create or replace function public.club_event(event uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e public.club_events := public.my_club_event(event);
begin
  return jsonb_build_object(
    'id', e.id, 'kind', e.kind, 'title', e.title, 'details', e.details, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'level', e.level,
    'adults_only', e.adults_only, 'booking', e.booking, 'booking_url', e.booking_url, 'price_pence', e.price_pence, 'places', e.places,
    'status', e.status, 'over', e.ends_at < now(), 'off_message', e.off_message, 'weekly', e.repeats, 'taps', e.taps,
    'double_xp', exists (select 1 from public.club_boosts b where b.event_id = e.id),
    'going', (select count(*)::int from public.club_event_people where event_id = e.id and state = 'going'),
    'taken', public.event_taken(e.id),
    'waiting', (select count(*)::int from public.club_event_people where event_id = e.id and state = 'waiting'),
    'scanned', (select count(*)::int from public.club_event_scans where event_id = e.id),
    'first_visits', (select count(*)::int from public.club_event_people p where p.event_id = e.id and p.state = 'going'
                       and not exists (select 1 from public.scans s where s.user_id = p.user_id and s.club_id = e.club_id and not s.flagged)),
    'people', case when e.booking = 'list' then coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.first_name, 'state', p.state, 'joined_at', p.joined_at)
                         order by array_position(array['going', 'offered', 'waiting'], p.state), p.joined_at, p.id)
          from public.club_event_people p where p.event_id = e.id and p.state in ('going', 'offered', 'waiting') and p.first_name is not null), '[]'::jsonb) else '[]'::jsonb end);
end $$;
revoke execute on function public.club_event(uuid) from public, anon;
grant execute on function public.club_event(uuid) to authenticated;

/** The dashboard's week ahead: what's on, how many hunters plan to visit, and what players nearby are asking for. */
create or replace function public.club_calendar(club_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c public.clubs;
  tier text;
  monday date := date_trunc('week', now() at time zone 'Europe/London')::date;
  least_shown integer := public.setting_int('events.min_total', 5);
begin
  select * into c from public.clubs where slug = club_slug;
  if c.id is null then raise exception 'Club not found' using errcode = 'P0002'; end if;
  if not (public.is_club_member(c.id) or public.has_staff_role()) then raise exception 'Only the club''s team can see this' using errcode = '42501'; end if;
  tier := public.club_tier(c.id);
  return jsonb_build_object(
    'tier', tier, 'live', public.club_live_events(c.id), 'limit', case when tier = 'gold' then null else public.setting_int('events.basic_limit', 2) end,
    'booking_url', c.booking_url,
    'events', coalesce((
      select jsonb_agg(public.club_event_row(x.id) order by x.starts_at) from (
        select distinct on (coalesce(e.series_id, e.id)) e.id, e.starts_at from public.club_events e
         where e.club_id = c.id and e.status in ('live', 'draft') and e.ends_at > now() order by coalesce(e.series_id, e.id), e.starts_at) x), '[]'::jsonb),
    'courts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'starts_at', p.starts_at, 'minutes', p.minutes, 'price_pence', p.price_pence, 'told', p.told) order by p.starts_at)
                          from public.court_posts p where p.club_id = c.id and p.gone_at is null and p.starts_at > now()), '[]'::jsonb),
    -- Games, events and fixtures in players' calendars. One hunter counts once a week, and small totals stay hidden.
    'planned', (
      with v as (
        select gp.user_id, g.starts_at from public.games g join public.game_players gp on gp.game_id = g.id and gp.status = 'in'
         where g.club_id = c.id and g.cancelled_at is null
        union all
        select p.user_id, e.starts_at from public.club_events e join public.club_event_people p on p.event_id = e.id and p.state = 'going'
         where e.club_id = c.id and e.status = 'live'
        union all
        select p.user_id, d.starts_at from public.crew_fixture_dates d join public.crew_fixtures f on f.id = d.fixture_id and f.status = 'on'
          join public.crew_fixture_players p on p.date_id = d.id and p.coming where d.club_id = c.id
      ), w as (
        select k.i, count(distinct v.user_id)::int as n,
               count(distinct v.user_id) filter (where not exists (select 1 from public.scans s where s.user_id = v.user_id and s.club_id = c.id and not s.flagged))::int as fresh
          from generate_series(0, 3) k(i)
          left join v on v.starts_at > now() and (v.starts_at at time zone 'Europe/London')::date between monday + 7 * k.i and monday + 7 * k.i + 6
         group by k.i)
      select jsonb_agg(case when w.n >= least_shown then jsonb_build_object('hunters', w.n, 'new', w.fresh) end order by w.i) from w),
    -- The kind of event most wanted within ten miles that this club has nothing coming up for.
    'wanted', (select jsonb_build_object('kind', x.kind, 'players', x.n) from (
        select i.kind, count(*)::int as n from public.event_interests i
         where extensions.st_dwithin(i.centre, c.location, 10 * 1609.344)
           and not exists (select 1 from public.club_events e where e.club_id = c.id and e.kind = i.kind and e.status = 'live' and e.ends_at > now())
         group by i.kind having count(*) >= least_shown order by n desc, i.kind limit 1) x));
end $$;

/** One line of the club's own list of events. */
create or replace function public.club_event_row(event uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'title', e.title, 'kind', e.kind, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'status', e.status, 'weekly', e.repeats,
    'booking', e.booking, 'booking_url', e.booking_url, 'price_pence', e.price_pence, 'places', e.places, 'taps', e.taps, 'taken', public.event_taken(e.id),
    'double_xp', exists (select 1 from public.club_boosts b where b.event_id = e.id),
    'going', (select count(*)::int from public.club_event_people p where p.event_id = e.id and p.state = 'going'),
    'first_visits', (select count(*)::int from public.club_event_people p where p.event_id = e.id and p.state = 'going'
                       and not exists (select 1 from public.scans s where s.user_id = p.user_id and s.club_id = e.club_id and not s.flagged)))
  from public.club_events e where e.id = event;
$$;
revoke execute on function public.club_event_row(uuid) from public, anon, authenticated;
revoke execute on function public.club_calendar(text) from public, anon;
grant execute on function public.club_calendar(text) to authenticated;

/** How a club's events did over the last 90 days. Totals only. Who came back is part of Gold. */
create or replace function public.club_event_numbers(club_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  cid bigint;
  tier text;
  gold boolean;
begin
  select id into cid from public.clubs where slug = club_slug;
  if cid is null then raise exception 'Club not found' using errcode = 'P0002'; end if;
  if not (public.is_club_member(cid) or public.has_staff_role()) then raise exception 'Only the club''s team can see this' using errcode = '42501'; end if;
  tier := public.club_tier(cid);
  gold := tier = 'gold';
  return (
    with ev as (
      select e.*, coalesce(e.listed, (select count(*)::int from public.club_event_people p where p.event_id = e.id and p.state = 'going')) as had,
             lower(e.title) as grp
        from public.club_events e where e.club_id = cid and e.status = 'live' and e.ends_at < now() and e.starts_at > now() - interval '90 days'
    ), sc as (
      select x.event_id, x.user_id, x.first_visit,
             x.first_visit and exists (select 1 from public.scans b join public.scans a on a.id = x.scan_id
                                        where b.user_id = x.user_id and b.club_id = cid and not b.flagged and b.scan_day > a.scan_day and b.scan_day <= a.scan_day + 30) as back
        from public.club_event_scans x join ev on ev.id = x.event_id
    ), per as (
      select ev.grp, max(ev.title) as title, count(distinct ev.id)::int as nights, bool_or(ev.booking = 'link') as links,
             sum(ev.taps)::int as taps,
             (select count(*)::int from sc where sc.event_id in (select id from ev e2 where e2.grp = ev.grp)) as scanned,
             (select count(*)::int from sc where sc.first_visit and sc.event_id in (select id from ev e2 where e2.grp = ev.grp)) as firsts,
             (select count(*)::int from sc where sc.back and sc.event_id in (select id from ev e2 where e2.grp = ev.grp)) as back
        from ev group by ev.grp
    ), lists as (
      select coalesce(sum(ev.had), 0)::int as had, coalesce(sum((select count(*) from sc where sc.event_id = ev.id)), 0)::int as came from ev where ev.booking = 'list')
    select jsonb_build_object('tier', tier, 'events', (select count(*)::int from ev), 'scanned', (select count(*)::int from sc),
      'taps', (select coalesce(sum(taps), 0)::int from ev),
      'by_event', (select coalesce(jsonb_agg(jsonb_build_object('title', per.title, 'nights', per.nights, 'taps', case when per.links then per.taps end, 'scanned', per.scanned,
                                                                 'first_visits', case when gold then per.firsts end, 'came_back', case when gold then per.back end)
                                              order by per.scanned desc, per.title), '[]'::jsonb) from per))
      || case when gold then jsonb_build_object('first_visits', (select count(*)::int from sc where first_visit), 'came_back', (select count(*)::int from sc where back),
                                                'no_show', (select case when had > 0 then round(100.0 * greatest(had - came, 0) / had)::int end from lists)) else '{}'::jsonb end);
end $$;
revoke execute on function public.club_event_numbers(text) from public, anon;
grant execute on function public.club_event_numbers(text) to authenticated;

-- When two club listings are merged, events and followers go with the one that is kept.
create or replace function public.move_events_on_merge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.club_events set club_id = new.merged_into where club_id = new.id;
  insert into public.club_follows (user_id, club_id, created_at) select user_id, new.merged_into, created_at from public.club_follows where club_id = new.id on conflict do nothing;
  delete from public.club_follows where club_id = new.id;
  return new;
end $$;
revoke execute on function public.move_events_on_merge() from public, anon, authenticated;
create trigger clubs_move_events_on_merge after update of merged_into on public.clubs
  for each row when (new.merged_into is not null and new.merged_into is distinct from old.merged_into)
  execute function public.move_events_on_merge();

-- ---------------------------------------------------------------------------
-- Jobs
-- ---------------------------------------------------------------------------

/** Every five minutes: offers that ran out go to the next person. */
create or replace function public.event_offers()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  e record;
  n integer := 0;
begin
  for e in select v.id from public.club_events v where v.status = 'live' and v.booking = 'list' and v.starts_at > now()
              and exists (select 1 from public.club_event_people p where p.event_id = v.id
                            and (p.state = 'waiting' or (p.state = 'offered' and p.offered_until <= now()))) loop
    n := n + public.event_fill(e.id);
  end loop;
  return n;
end $$;
revoke execute on function public.event_offers() from public, anon, authenticated;

/** Every hour: a reminder the day before, the next nights of weekly events, and names deleted a month after. */
create or replace function public.event_jobs(at timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  local_now timestamp := at at time zone 'Europe/London';
  e record;
  p record;
  n integer := 0;
begin
  update public.club_events v set listed = (select count(*)::int from public.club_event_people x where x.event_id = v.id and x.state = 'going')
   where v.listed is null and v.status = 'live' and v.ends_at < at;
  with gone as (
    update public.club_events v set tidied_at = at
     where v.tidied_at is null and v.ends_at < at - make_interval(days => public.setting_int('events.keep_names_days', 30)) returning v.id)
  delete from public.club_event_people x using gone where x.event_id = gone.id;
  perform public.extend_weekly_events();
  if extract(hour from local_now) < 9 or extract(hour from local_now) >= 21 then return 0; end if;
  for e in update public.club_events v set reminded_at = at
            where v.status = 'live' and v.reminded_at is null and (v.starts_at at time zone 'Europe/London')::date = local_now::date + 1 returning v.id loop
    for p in select user_id from public.club_event_people where event_id = e.id and state = 'going' and joined_at < at - interval '3 hours' loop
      perform public.add_note(p.user_id, 'event_tomorrow', jsonb_build_object('event_id', e.id));
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.event_jobs(timestamptz) from public, anon, authenticated;

do $do$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('padelhunt-event-offers', '*/5 * * * *', 'select public.event_offers()');
  perform cron.schedule('padelhunt-events', '35 * * * *', 'select public.event_jobs()');
exception when others then
  raise notice 'Event jobs are not scheduled: %', sqlerrm;
end $do$;

-- ---------------------------------------------------------------------------
-- The words
-- ---------------------------------------------------------------------------
create or replace function public.event_message_words(note text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case note
      when 'event_new' then jsonb_build_object('title', 'New at ' || c.name, 'body', e.title || ', ' || public.game_when(e.starts_at) || '.')
      when 'event_invite' then jsonb_build_object('title', 'Fancy this one?', 'body', '@' || by.handle || ' thinks you''d like ' || e.title || ' at ' || c.name || '.')
      when 'event_offer' then jsonb_build_object('title', 'A place has opened up', 'body', e.title || ' at ' || c.name || '. Say yes by '
              || (select case when extract(minute from t) = 0 then to_char(t, 'FMHH12am') else to_char(t, 'FMHH12:MIam') end from (select p.offered_until at time zone 'Europe/London' as t) x)
              || ' or it goes to the next person.')
      when 'event_tomorrow' then jsonb_build_object('title', 'Tomorrow: ' || e.title, 'body', c.name || ', ' || public.game_when(e.starts_at) || '. Scan in when you get there.')
      when 'event_changed' then jsonb_build_object('title', e.title || ' has moved', 'body', 'It''s now on ' || public.game_when(e.starts_at) || ' at ' || c.name || '.')
      when 'event_off' then jsonb_build_object('title', e.title || ' is called off', 'body', coalesce(e.off_message, c.name || ' had to call it off.'))
      when 'event_message' then jsonb_build_object('title', e.title, 'body', c.name || ': ' || (extra ->> 'message'))
      when 'event_removed' then jsonb_build_object('title', 'You''re off the list', 'body', c.name || ' took your name off ' || e.title || '.')
    end || jsonb_build_object('url', '/event/' || e.id)
    from public.club_events e join public.clubs c on c.id = e.club_id
    left join public.profiles by on by.id = (extra ->> 'by')::uuid
    left join public.club_event_people p on p.event_id = e.id and p.user_id = player
   where e.id = (extra ->> 'event_id')::uuid
     and (note = 'event_off' or (e.status = 'live' and e.ends_at > now()))
     and (note <> 'event_invite' or by.id is not null)
     and (note <> 'event_offer' or (p.state = 'offered' and p.offered_until > now()))
     and (note not in ('event_tomorrow', 'event_message') or p.state = 'going');
$$;
revoke execute on function public.event_message_words(text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.calendar_message(kind text, player uuid, extra jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when kind in ('game_match', 'court_free', 'game_court_ask', 'game_court_yes') then public.court_message(kind, player, extra)
              when kind like 'crew%' then public.crew_game_message(kind, player, extra)
              when kind like 'event%' then public.event_message_words(kind, player, extra) end;
$$;

/** My calendar, as before, with the club events I'm going to and my crew's fixtures. */
create or replace function public.my_calendar(from_day date, to_day date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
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

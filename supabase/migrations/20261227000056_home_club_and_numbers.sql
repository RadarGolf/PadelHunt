-- Three things:
--   1. home clubs can be changed once every 30 days, the same as home towns;
--   2. daily totals of how the app is used, with no player attached to any of them;
--   3. the numbers clubs see on their dashboard, and the Health page in Admin.

-- ---------------------------------------------------------------------------
-- 1. Home club
-- ---------------------------------------------------------------------------
-- Not granted to players: a new profiles column can't be read through the API unless it's added to the grant.
alter table public.profiles add column home_club_set_at timestamptz;

create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  wait_days integer := public.setting_int('home.change_days', 30);
begin
  if current_setting('padelhunt.trusted', true) = 'on'
     or coalesce(auth.role(), '') = 'service_role'
     or (session_user = 'postgres' and auth.uid() is null)
     or public.has_staff_role(array['moderator']::public.staff_role[]) then
    return new;
  end if;
  if (new.held_at, new.held_reason, new.public_hidden_at, new.phone_verified_at, new.home_area_set_at,
      new.home_club_set_at, new.invited_by)
     is distinct from (old.held_at, old.held_reason, old.public_hidden_at, old.phone_verified_at, old.home_area_set_at,
      old.home_club_set_at, old.invited_by) then
    raise exception 'Only PadelHunt staff can change these profile fields' using errcode = '42501';
  end if;
  if new.home_club_id is distinct from old.home_club_id then
    if new.home_club_id is not null
       and not exists (select 1 from public.clubs c where c.id = new.home_club_id and public.club_is_listed(c.status)) then
      raise exception 'Pick a club from the list' using errcode = 'P0001';
    end if;
    -- Ten minutes to put a slip right, then it stays for a while: home and friend quests are built on it.
    if old.home_club_set_at < now() - interval '10 minutes'
       and old.home_club_set_at > now() - make_interval(days => wait_days) then
      raise exception 'You can change your home club once every % days', wait_days using errcode = 'P0001';
    end if;
    if old.home_club_set_at is null or old.home_club_set_at < now() - interval '10 minutes' then
      new.home_club_set_at := now();
    end if;
  end if;
  if new.home_area_id is distinct from old.home_area_id then
    if new.home_area_id is null
       or not exists (select 1 from public.areas where id = new.home_area_id and kind in ('city', 'county')) then
      raise exception 'Pick a town, city or county from the list' using errcode = 'P0001';
    end if;
    if old.home_area_set_at is not null
       and old.home_area_set_at < now() - interval '10 minutes'
       and old.home_area_set_at > now() - make_interval(days => wait_days) then
      raise exception 'You can change your home town once every % days', wait_days using errcode = 'P0001';
    end if;
    if old.home_area_set_at is null or old.home_area_set_at < now() - interval '10 minutes' then
      new.home_area_set_at := now();
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Daily totals
-- ---------------------------------------------------------------------------
/** One row per day, kind and club. There is no player, phone or address in here, and there never should be. */
create table public.usage_counts (
  day date not null default (now() at time zone 'Europe/London')::date,
  kind text not null,
  club_id bigint references public.clubs (id) on delete cascade,   -- null for things that aren't about one club
  n integer not null default 1 check (n > 0),
  unique nulls not distinct (day, kind, club_id)
);
create index usage_counts_club_idx on public.usage_counts (club_id, day) where club_id is not null;
alter table public.usage_counts enable row level security;
create policy usage_counts_read on public.usage_counts for select using (public.has_staff_role());
revoke all on public.usage_counts from anon, authenticated;
grant select on public.usage_counts to authenticated;

create or replace function public.add_use(use_kind text, club bigint)
returns void language sql security definer set search_path = '' as $$
  insert into public.usage_counts as u (kind, club_id) values (use_kind, club)
  on conflict (day, kind, club_id) do update set n = u.n + 1;
$$;
revoke execute on function public.add_use(text, bigint) from public, anon, authenticated;

/**
 * Adds one to today's total for something that happened in the app. Unknown kinds are ignored, so an older app
 * never breaks. Only the sign-up steps can be counted before someone has an account.
 */
create or replace function public.count_use(use_kind text, club_slug text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare club bigint;
begin
  if use_kind in ('join_welcome', 'join_account', 'join_town', 'join_hunter', 'join_done') then
    perform public.add_use(use_kind, null);
  elsif auth.uid() is null then
    return;
  elsif use_kind in ('club_view', 'club_book', 'club_directions', 'club_website', 'club_contact', 'game_book') then
    select id into club from public.clubs where slug = club_slug and public.club_is_listed(status);
    if club is not null then perform public.add_use(use_kind, club); end if;
  elsif use_kind in ('scan_open', 'scan_camera_off', 'scan_wrong_code', 'scan_too_far', 'scan_no_location', 'scan_inaccurate',
                     'scan_failed', 'pro_view', 'pro_start') then
    perform public.add_use(use_kind, null);
  end if;
end $$;
revoke execute on function public.count_use(text, text) from public;
grant execute on function public.count_use(text, text) to anon, authenticated;

/** The shared game page being opened, or its booking button tapped. */
create or replace function public.count_game_link(code text, booked boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare club bigint;
begin
  select club_id into club from public.games where link_code = code and char_length(code) = 20 and starts_at > now() - interval '1 day';
  if club is not null then perform public.add_use(case when booked then 'link_book' else 'link_open' end, club); end if;
end $$;
revoke execute on function public.count_game_link(text, boolean) from public;
grant execute on function public.count_game_link(text, boolean) to anon, authenticated;

-- When two club listings are merged, the totals are added together.
create or replace function public.move_usage_on_merge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.usage_counts as u (day, kind, club_id, n)
  select day, kind, new.merged_into, n from public.usage_counts where club_id = new.id
  on conflict (day, kind, club_id) do update set n = u.n + excluded.n;
  delete from public.usage_counts where club_id = new.id;
  return new;
end $$;
revoke execute on function public.move_usage_on_merge() from public, anon, authenticated;
create trigger clubs_move_usage_on_merge after update of merged_into on public.clubs
  for each row when (new.merged_into is not null and new.merged_into is distinct from old.merged_into)
  execute function public.move_usage_on_merge();

-- ---------------------------------------------------------------------------
-- From a suggestion to a visit. This follows one player, so it only happens when they've said yes.
-- ---------------------------------------------------------------------------
create table public.usage_choices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  follow boolean not null,
  answered_at timestamptz not null default now()
);
alter table public.usage_choices enable row level security;
create policy usage_choices_read_own on public.usage_choices for select using (user_id = (select auth.uid()));
revoke all on public.usage_choices from anon, authenticated;
grant select on public.usage_choices to authenticated;

/** A club page a player opened because the app suggested it. Kept for 120 days. */
create table public.suggested_opens (
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id bigint not null references public.clubs (id) on delete cascade,
  day date not null default (now() at time zone 'Europe/London')::date,
  source text not null check (source in ('home', 'quest', 'crew', 'plan')),
  primary key (user_id, club_id, day)
);
create index suggested_opens_day_idx on public.suggested_opens (day);
alter table public.suggested_opens enable row level security;
create policy suggested_opens_read_own on public.suggested_opens for select using (user_id = (select auth.uid()));
revoke all on public.suggested_opens from anon, authenticated;
grant select on public.suggested_opens to authenticated;

/** Yes or no. Saying no also deletes what was kept. */
create or replace function public.set_usage_choice(wanted boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  insert into public.usage_choices (user_id, follow) values (auth.uid(), coalesce(wanted, false))
  on conflict (user_id) do update set follow = excluded.follow, answered_at = now();
  if not coalesce(wanted, false) then delete from public.suggested_opens where user_id = auth.uid(); end if;
end $$;
revoke execute on function public.set_usage_choice(boolean) from public, anon;
grant execute on function public.set_usage_choice(boolean) to authenticated;

create or replace function public.note_suggested_club(club_slug text, came_from text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or came_from is null or came_from not in ('home', 'quest', 'crew', 'plan')
     or not exists (select 1 from public.usage_choices where user_id = auth.uid() and follow) then return; end if;
  insert into public.suggested_opens (user_id, club_id, source)
  select auth.uid(), id, came_from from public.clubs where slug = club_slug and public.club_is_listed(status)
  on conflict do nothing;
end $$;
revoke execute on function public.note_suggested_club(text, text) from public, anon;
grant execute on function public.note_suggested_club(text, text) to authenticated;

create or replace function public.usage_jobs()
returns void language sql security definer set search_path = '' as $$
  delete from public.suggested_opens where day < current_date - 120;
$$;
revoke execute on function public.usage_jobs() from public, anon, authenticated;
do $do$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('padelhunt-usage', '40 3 * * *', 'select public.usage_jobs()');
exception when others then
  raise notice 'Usage tidy-up is not scheduled: %', sqlerrm;
end $do$;

-- ---------------------------------------------------------------------------
-- 3a. What a club sees about itself: the last 30 days against the 30 before. Totals only, never who.
-- ---------------------------------------------------------------------------
create or replace function public.club_numbers(club_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  cid bigint;
  tier text;
  today date := (now() at time zone 'Europe/London')::date;
  out jsonb;
begin
  select id into cid from public.clubs where slug = club_slug;
  if cid is null then raise exception 'Club not found' using errcode = 'P0002'; end if;
  if not (public.is_club_member(cid) or public.has_staff_role()) then
    raise exception 'Only the club''s team can see this' using errcode = '42501';
  end if;
  tier := public.club_tier(cid);
  if tier = 'inactive' then return jsonb_build_object('tier', tier); end if;

  -- Basic: scans, new collectors and booking taps.
  select jsonb_build_object(
    'tier', tier,
    'collectors', (select count(distinct user_id) from public.scans where club_id = cid and not flagged),
    'scans', jsonb_build_array(count(*) filter (where s.recent), count(*) filter (where not s.recent)),
    'new_collectors', jsonb_build_array(count(*) filter (where s.recent and s.first_visit), count(*) filter (where not s.recent and s.first_visit)))
  into out
  from (select x.scan_day > today - 30 as recent,
               not exists (select 1 from public.scans b where b.club_id = cid and b.user_id = x.user_id and not b.flagged and b.scan_day < x.scan_day) as first_visit
          from public.scans x where x.club_id = cid and not x.flagged and x.scan_day > today - 60 and x.scan_day <= today) s;
  out := out || jsonb_build_object('booking_taps', (
    select jsonb_build_array(coalesce(sum(n) filter (where day > today - 30), 0), coalesce(sum(n) filter (where day <= today - 30), 0))
      from public.usage_counts where club_id = cid and kind in ('club_book', 'game_book', 'link_book') and day > today - 60));
  if tier <> 'gold' then return out; end if;

  -- Gold: who comes back, when they come, and what they tap.
  return out || jsonb_build_object(
    'visitors', (select count(distinct user_id) from public.scans where club_id = cid and not flagged and scan_day > today - 30),
    'repeat_visitors', (
      select count(distinct x.user_id) from public.scans x
       where x.club_id = cid and not x.flagged and x.scan_day > today - 30
         and exists (select 1 from public.scans b where b.club_id = cid and b.user_id = x.user_id and not b.flagged and b.scan_day < x.scan_day)),
    'taps', (select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) from (
               select kind, sum(n) as n from public.usage_counts
                where club_id = cid and day > today - 30
                  and kind in ('club_view', 'club_directions', 'club_website', 'club_contact') group by kind) t),
    'weeks', (select jsonb_agg(jsonb_build_object('week', w.week::date, 'scans', (
                       select count(*) from public.scans where club_id = cid and not flagged and scan_day >= w.week::date and scan_day < w.week::date + 7)) order by w.week)
                from generate_series(date_trunc('week', today::timestamp) - interval '11 weeks', date_trunc('week', today::timestamp), interval '1 week') as w(week)),
    -- Monday to Sunday, each split into before noon, noon to 5pm and after 5pm, over 12 weeks.
    'busy', (select jsonb_agg(jsonb_build_array(b.morning, b.afternoon, b.evening) order by b.d) from (
               select d.d, count(s.id) filter (where s.h < 12) as morning, count(s.id) filter (where s.h >= 12 and s.h < 17) as afternoon,
                      count(s.id) filter (where s.h >= 17) as evening
                 from generate_series(1, 7) as d(d)
                 left join (select id, extract(isodow from scan_day)::int as wd, extract(hour from scanned_at at time zone 'Europe/London')::int as h
                              from public.scans where club_id = cid and not flagged and scan_day > today - 84) s on s.wd = d.d
                group by d.d) b));
end $$;
revoke execute on function public.club_numbers(text) from public, anon;
grant execute on function public.club_numbers(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3b. The Health page. Staff only.
-- ---------------------------------------------------------------------------
/** Of players whose first scan was long enough ago, how many scanned again between these two days after it. */
create or replace function public.players_kept(from_day integer, to_day integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  with firsts as (
    select user_id, min(scan_day) as first from public.scans where not flagged group by user_id
  ), old as (
    select * from firsts where first <= current_date - to_day and first > current_date - 365
  )
  select jsonb_build_object('of', count(*), 'n', count(*) filter (where exists (
    select 1 from public.scans s where s.user_id = old.user_id and not s.flagged and s.scan_day between old.first + from_day and old.first + to_day)))
  from old;
$$;
revoke execute on function public.players_kept(integer, integer) from public, anon, authenticated;

create or replace function public.admin_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
  since date := (now() at time zone 'Europe/London')::date - 29;
begin
  if not public.has_staff_role() then raise exception 'Staff only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'players', (select count(*) from public.profiles),
    'weeks', (
      select jsonb_agg(jsonb_build_object(
               'week', w.week::date,
               'joined', (select count(*) from public.profiles where (created_at at time zone 'Europe/London')::date >= w.week::date
                                                                and (created_at at time zone 'Europe/London')::date < w.week::date + 7),
               'active', (select count(distinct user_id) from public.scans where not flagged and scan_day >= w.week::date and scan_day < w.week::date + 7),
               'scans', (select count(*) from public.scans where not flagged and scan_day >= w.week::date and scan_day < w.week::date + 7)) order by w.week)
        from generate_series(date_trunc('week', today::timestamp) - interval '11 weeks', date_trunc('week', today::timestamp), interval '1 week') as w(week)),
    -- People who joined in the last 90 days: how many have scanned once, and come back.
    'joined', (
      select jsonb_build_object('n', count(*), 'first', count(*) filter (where v.days >= 1), 'second', count(*) filter (where v.days >= 2))
        from public.profiles p
        cross join lateral (select count(*) as days from public.scans s where s.user_id = p.id and not s.flagged) v
       where p.created_at > now() - interval '90 days'),
    'week_4', public.players_kept(28, 55),
    'week_12', public.players_kept(84, 111),
    'counts', (select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb)
                 from (select kind, sum(n) as n from public.usage_counts where day >= since group by kind) t),
    'features', jsonb_build_object(
      'quests_finished', (select count(*) from public.quest_progress where completed_at >= since),
      'crew_quests_finished', (select count(*) from public.crew_quest_progress where completed_at >= since),
      'crews', (select count(*) from (select 1 from public.crew_members where left_at is null group by crew_id having count(*) > 1) t),
      'games', (select count(*) from public.games where created_at >= since),
      'games_filled', (select count(*) from public.games g where g.created_at >= since and public.game_taken(g.id) > 1),
      'say_booked', (select count(*) from public.game_players p where p.booked and p.updated_at >= since)
                    + (select count(*) from public.game_guests x where x.booked and x.created_at >= since),
      'pro_paying', (select count(*) from public.pro_memberships where status in ('active', 'grace') and source in ('app_store', 'play_store')),
      'pro_trial', (select count(*) from public.pro_memberships where status = 'trial')),
    'suggested', (
      select jsonb_build_object(
        'said_yes', (select count(*) from public.usage_choices where follow),
        'said_no', (select count(*) from public.usage_choices where not follow),
        'opened', count(*),
        'visited', count(*) filter (where o.visit),
        'new_club', count(*) filter (where o.visit and o.is_new))
      from (select exists (select 1 from public.scans s where s.user_id = x.user_id and s.club_id = x.club_id and not s.flagged
                             and s.scan_day between x.first and x.first + 30) as visit,
                   not exists (select 1 from public.scans s where s.user_id = x.user_id and s.club_id = x.club_id and not s.flagged
                                 and s.scan_day < x.first) as is_new
              from (select user_id, club_id, min(day) as first from public.suggested_opens where day >= today - 89 group by user_id, club_id) x) o),
    'partners', (select count(*) from public.clubs where partner_status = 'active'),
    'partners_scanned', (select count(distinct s.club_id) from public.scans s join public.clubs c on c.id = s.club_id
                          where c.partner_status = 'active' and not s.flagged and s.scan_day >= since),
    'clubs', (
      select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
        select c.slug, c.name, coalesce(s.scans, 0) as scans, coalesce(s.players, 0) as players,
               coalesce(u.views, 0) as views, coalesce(u.bookings, 0) as bookings
          from public.clubs c
          left join (select club_id, count(*) as scans, count(distinct user_id) as players from public.scans
                      where not flagged and scan_day >= since group by club_id) s on s.club_id = c.id
          left join (select club_id, sum(n) filter (where kind = 'club_view') as views,
                            sum(n) filter (where kind in ('club_book', 'game_book', 'link_book')) as bookings
                       from public.usage_counts where day >= since and club_id is not null group by club_id) u on u.club_id = c.id
         where s.club_id is not null or u.club_id is not null
         order by scans desc, bookings desc, views desc, c.name limit 20) t));
end $$;
revoke execute on function public.admin_health() from public, anon;
grant execute on function public.admin_health() to authenticated;

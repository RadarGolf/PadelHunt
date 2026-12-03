-- Stage 5: reviews, reports, moderation and club replies; XP, levels and coins;
-- home town and sign-up questions. Every number here is a setting or a table row, not code.

-- ---------------------------------------------------------------------------
-- Settings (edited in /admin/settings). Re-runnable.
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, description, is_public) values
  ('reviews.require_scan', 'true', 'Only players who scanned a club can review it', true),
  ('reviews.min_live', '5', 'Live reviews a club needs before its player score is shown', true),
  ('reviews.min_account_hours', '24', 'How old an account must be (hours) before it can review', false),
  ('reports.hold_after', '3', 'Open reports that hide an item until a moderator decides', false),
  ('xp.new_club', '100', 'XP for scanning a club for the first time', true),
  ('xp.repeat_visit', '10', 'XP for scanning a club again (at most once a day per club)', true),
  ('xp.quest_default', '250', 'XP for a quest with no XP of its own and no discount reward', true),
  ('home.change_days', '30', 'Days a player waits between home town changes', false)
on conflict (key) do nothing;

create or replace function public.setting_bool(k text, fallback boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::boolean from public.settings where key = k), fallback);
$$;
revoke execute on function public.setting_bool(text, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Profiles: account holds, hidden profiles and home town changes
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column held_at timestamptz,
  add column held_reason text check (held_reason is null or char_length(held_reason) <= 300),
  add column public_hidden_at timestamptz,
  add column home_area_set_at timestamptz;

/**
 * Players can edit their own profile, but not the fields moderators and the game control.
 * Home town can change once every home.change_days (with 10 minutes to fix a mistake).
 */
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
  if (new.held_at, new.held_reason, new.public_hidden_at, new.phone_verified_at, new.home_area_set_at)
     is distinct from (old.held_at, old.held_reason, old.public_hidden_at, old.phone_verified_at, old.home_area_set_at) then
    raise exception 'Only PadelHunt staff can change these profile fields' using errcode = '42501';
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
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------------------------------------------------------------------------
-- Sign-up questions (private: the player and staff only)
-- ---------------------------------------------------------------------------
create table public.player_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  play_frequency text check (play_frequency in ('new', 'monthly', 'weekly', 'several_weekly')),
  play_level text check (play_level in ('beginner', 'improver', 'intermediate', 'advanced')),
  court_preference text check (court_preference in ('indoor', 'outdoor', 'either')),
  travel_miles smallint check (travel_miles between 1 and 200),
  heard_from text check (heard_from in ('instagram', 'youtube', 'tiktok', 'friend', 'club', 'search', 'other')),
  answered_at timestamptz,
  skipped_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger player_preferences_updated_at before update on public.player_preferences
  for each row execute function public.set_updated_at();
alter table public.player_preferences enable row level security;
create policy player_preferences_read on public.player_preferences for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
create policy player_preferences_insert on public.player_preferences for insert
  with check (user_id = (select auth.uid()));
create policy player_preferences_update on public.player_preferences for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.player_preferences from anon;
revoke delete on public.player_preferences from authenticated;

/** Totals only, for staff and partner reports. Never individual answers. */
create or replace function public.player_insights()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when not public.has_staff_role() then null else jsonb_build_object(
    'players', (select count(*) from public.profiles),
    'answered', (select count(*) from public.player_preferences where answered_at is not null),
    'play_frequency', (select coalesce(jsonb_object_agg(play_frequency, n), '{}') from
                        (select play_frequency, count(*) n from public.player_preferences where play_frequency is not null group by 1) t),
    'play_level', (select coalesce(jsonb_object_agg(play_level, n), '{}') from
                    (select play_level, count(*) n from public.player_preferences where play_level is not null group by 1) t),
    'court_preference', (select coalesce(jsonb_object_agg(court_preference, n), '{}') from
                          (select court_preference, count(*) n from public.player_preferences where court_preference is not null group by 1) t),
    'heard_from', (select coalesce(jsonb_object_agg(heard_from, n), '{}') from
                    (select heard_from, count(*) n from public.player_preferences where heard_from is not null group by 1) t),
    'home_towns', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'players', n) order by n desc), '[]') from
                    (select a.name, count(*) n from public.profiles p join public.areas a on a.id = p.home_area_id
                     group by a.name order by n desc limit 20) t)
  ) end;
$$;
revoke execute on function public.player_insights() from public, anon;
grant execute on function public.player_insights() to authenticated;

-- ---------------------------------------------------------------------------
-- Reviews, club replies and reports
-- ---------------------------------------------------------------------------
create type public.content_status as enum ('live', 'held', 'removed');
create type public.report_target as enum ('review', 'reply', 'profile');

create table public.reviews (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  overall smallint not null check (overall between 1 and 5),
  courts smallint check (courts between 1 and 5),
  facilities smallint check (facilities between 1 and 5),
  atmosphere smallint check (atmosphere between 1 and 5),
  value smallint check (value between 1 and 5),
  body text check (body is null or char_length(body) between 1 and 1500),
  played_month date check (played_month is null or played_month = date_trunc('month', played_month)::date),
  verified_visit boolean not null default false,
  status public.content_status not null default 'live',
  hold_reason text,
  removed_reason text check (removed_reason is null or char_length(removed_reason) <= 300),
  moderated_by uuid references auth.users (id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, user_id)
);
create index reviews_club_idx on public.reviews (club_id, status, verified_visit desc, created_at desc);
create index reviews_held_idx on public.reviews (created_at) where status = 'held';
create trigger reviews_updated_at before update on public.reviews
  for each row execute function public.set_updated_at();

create table public.review_replies (
  review_id bigint primary key references public.reviews (id) on delete cascade,
  club_id bigint not null references public.clubs (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 1000),
  status public.content_status not null default 'live',
  hold_reason text,
  removed_reason text check (removed_reason is null or char_length(removed_reason) <= 300),
  moderated_by uuid references auth.users (id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger review_replies_updated_at before update on public.review_replies
  for each row execute function public.set_updated_at();

create table public.reports (
  id bigint generated always as identity primary key,
  target_type public.report_target not null,
  review_id bigint references public.reviews (id) on delete cascade,     -- review, or the reply to it
  profile_id uuid references auth.users (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('spam', 'offensive', 'fake', 'personal_info', 'other')),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'upheld', 'dismissed')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((target_type = 'profile') = (profile_id is not null)),
  check ((target_type = 'profile') = (review_id is null))
);
create unique index reports_once_idx on public.reports
  (reporter_id, target_type, coalesce(review_id, 0), coalesce(profile_id, '00000000-0000-0000-0000-000000000000'));
create index reports_open_idx on public.reports (target_type, review_id, profile_id) where status = 'open';

/** Average stars per club, kept up to date by a trigger so pages never add them up. */
create table public.club_review_stats (
  club_id bigint primary key references public.clubs (id) on delete cascade,
  live_count integer not null default 0,
  verified_count integer not null default 0,
  average numeric(2, 1),
  courts numeric(2, 1),
  facilities numeric(2, 1),
  atmosphere numeric(2, 1),
  value numeric(2, 1),
  updated_at timestamptz not null default now()
);

alter table public.reviews enable row level security;
alter table public.review_replies enable row level security;
alter table public.reports enable row level security;
alter table public.club_review_stats enable row level security;

-- Live reviews are public. Authors see their own (with any removal reason); moderators see all.
create policy reviews_read on public.reviews for select
  using (status = 'live' or user_id = (select auth.uid()) or public.has_staff_role(array['moderator']::public.staff_role[]));
create policy reviews_delete_own on public.reviews for delete using (user_id = (select auth.uid()));
create policy review_replies_read on public.review_replies for select
  using (status = 'live' or public.is_club_member(club_id) or public.has_staff_role(array['moderator']::public.staff_role[]));
create policy reports_read on public.reports for select
  using (reporter_id = (select auth.uid()) or public.has_staff_role(array['moderator']::public.staff_role[]));
create policy club_review_stats_read on public.club_review_stats for select using (true);

revoke all on public.reviews, public.review_replies, public.reports, public.club_review_stats from anon;
grant select on public.reviews, public.review_replies, public.club_review_stats to anon;
revoke insert, update, delete on public.reviews, public.review_replies, public.reports, public.club_review_stats
  from authenticated;
grant delete on public.reviews to authenticated;

create trigger audit_reviews after update or delete on public.reviews
  for each row execute function public.write_audit();
create trigger audit_review_replies after update or delete on public.review_replies
  for each row execute function public.write_audit();

create or replace function public.refresh_review_stats(target_club bigint)
returns void language sql security definer set search_path = '' as $$
  insert into public.club_review_stats as s
    (club_id, live_count, verified_count, average, courts, facilities, atmosphere, value, updated_at)
  select target_club, count(*), count(*) filter (where verified_visit),
         round(avg(overall), 1), round(avg(courts), 1), round(avg(facilities), 1),
         round(avg(atmosphere), 1), round(avg(value), 1), now()
  from public.reviews where club_id = target_club and status = 'live'
  on conflict (club_id) do update set
    live_count = excluded.live_count, verified_count = excluded.verified_count, average = excluded.average,
    courts = excluded.courts, facilities = excluded.facilities, atmosphere = excluded.atmosphere,
    value = excluded.value, updated_at = now();
$$;
revoke execute on function public.refresh_review_stats(bigint) from public, anon, authenticated;

create or replace function public.reviews_refresh_stats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.refresh_review_stats(coalesce(new.club_id, old.club_id));
  if tg_op = 'UPDATE' and new.club_id <> old.club_id then perform public.refresh_review_stats(old.club_id); end if;
  return null;
end $$;
create trigger reviews_refresh_stats after insert or update or delete on public.reviews
  for each row execute function public.reviews_refresh_stats();

/**
 * Automatic check on review and reply text. Returns why it should wait for a moderator, or null.
 * Held, not rejected, so a real review caught by mistake isn't lost.
 */
create or replace function public.text_needs_review(t text)
returns text language sql immutable set search_path = '' as $$
  select case
    when t is null then null
    when t ~* '(https?://|www\.|\.(com|co\.uk|net|org|io)\M)' then 'link'
    when t ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' then 'email address'
    when regexp_replace(t, '[\s()-]', '', 'g') ~ '(\+44|0)7\d{9}' then 'phone number'
    when t ~* '\m(fuck\w*|shit\w*|cunt\w*|twat\w*|wank\w*|bastard\w*|bitch\w*|prick\w*|slag\w*|whore\w*|nigg\w*|fag\w*|retard\w*|spastic\w*|paki\w*)\M'
      then 'language'
    when t ~ '(.)\1{7,}' then 'spam'
    when char_length(t) >= 40 and t = upper(t) and t ~ '[A-Z]' then 'all capitals'
  end;
$$;

/** Write or update the signed-in player's review of a club. One review per player per club. */
create or replace function public.submit_review(
  club_slug text, overall integer, courts integer default null, facilities integer default null,
  atmosphere integer default null, value_score integer default null, body text default null,
  played_month date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  prof record;
  verified boolean;
  clean_body text := nullif(btrim(body), '');
  flag text;
  month date := date_trunc('month', played_month)::date;
  saved record;
begin
  if uid is null then raise exception 'Sign in to rate clubs' using errcode = '28000'; end if;
  select id, name into c from public.clubs where slug = club_slug and public.club_is_listed(status);
  if not found then raise exception 'Club not found' using errcode = 'P0002'; end if;
  select created_at, held_at into prof from public.profiles where id = uid;
  if prof.held_at is not null then
    raise exception 'Your account is on hold, so you can''t post reviews right now' using errcode = 'P0001';
  end if;
  if prof.created_at > now() - make_interval(hours => public.setting_int('reviews.min_account_hours', 24)) then
    raise exception 'New accounts can rate clubs after their first day' using errcode = 'P0001';
  end if;
  if public.is_club_member(c.id) then
    raise exception 'You can''t rate a club you help run' using errcode = 'P0001';
  end if;
  verified := exists (select 1 from public.scans where user_id = uid and club_id = c.id and not flagged);
  if public.setting_bool('reviews.require_scan', true) and not verified then
    raise exception 'Scan in at this club before you rate it' using errcode = 'P0001';
  end if;
  if overall is null or overall not between 1 and 5
     or coalesce(courts, 1) not between 1 and 5 or coalesce(facilities, 1) not between 1 and 5
     or coalesce(atmosphere, 1) not between 1 and 5 or coalesce(value_score, 1) not between 1 and 5 then
    raise exception 'Stars go from 1 to 5' using errcode = 'P0001';
  end if;
  if char_length(clean_body) > 1500 then raise exception 'Keep your review under 1,500 characters' using errcode = 'P0001'; end if;
  if month is not null and (month > now()::date or month < date '2015-01-01') then
    raise exception 'Pick when you played, up to this month' using errcode = 'P0001';
  end if;
  flag := public.text_needs_review(clean_body);

  insert into public.reviews as r
    (club_id, user_id, overall, courts, facilities, atmosphere, value, body, played_month, verified_visit, status, hold_reason)
  values (c.id, uid, overall, courts, facilities, atmosphere, value_score, clean_body, month, verified,
          case when flag is null then 'live' else 'held' end::public.content_status, flag)
  on conflict (club_id, user_id) do update set
    overall = excluded.overall, courts = excluded.courts, facilities = excluded.facilities,
    atmosphere = excluded.atmosphere, value = excluded.value, body = excluded.body,
    played_month = excluded.played_month, verified_visit = excluded.verified_visit,
    -- Editing never escapes a hold or a removal: only a moderator can put it back.
    status = case when r.status = 'live' then excluded.status else r.status end,
    hold_reason = case when r.status = 'live' then excluded.hold_reason else r.hold_reason end
  returning r.id, r.status, r.hold_reason into saved;

  return jsonb_build_object('id', saved.id, 'status', saved.status, 'hold_reason', saved.hold_reason,
                            'club', c.name, 'verified_visit', verified);
end $$;
revoke execute on function public.submit_review(text, integer, integer, integer, integer, integer, text, date) from public, anon;
grant execute on function public.submit_review(text, integer, integer, integer, integer, integer, text, date) to authenticated;

/** A club's single public reply to a review. Owners, managers and staff of that club only. */
create or replace function public.reply_to_review(review bigint, body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  rv record;
  clean_body text := nullif(btrim(body), '');
  flag text;
  saved record;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select id, club_id, status into rv from public.reviews where id = review;
  if not found or rv.status <> 'live' then raise exception 'Review not found' using errcode = 'P0002'; end if;
  if not public.is_club_member(rv.club_id) then raise exception 'Only the club can reply' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then
    raise exception 'Your account is on hold' using errcode = 'P0001';
  end if;
  if clean_body is null then raise exception 'Write a reply first' using errcode = 'P0001'; end if;
  if char_length(clean_body) > 1000 then raise exception 'Keep replies under 1,000 characters' using errcode = 'P0001'; end if;
  flag := public.text_needs_review(clean_body);
  insert into public.review_replies as rr (review_id, club_id, user_id, body, status, hold_reason)
  values (rv.id, rv.club_id, uid, clean_body, case when flag is null then 'live' else 'held' end::public.content_status, flag)
  on conflict (review_id) do update set
    body = excluded.body, user_id = excluded.user_id,
    status = case when rr.status = 'live' then excluded.status else rr.status end,
    hold_reason = case when rr.status = 'live' then excluded.hold_reason else rr.hold_reason end
  returning rr.status, rr.hold_reason into saved;
  return jsonb_build_object('status', saved.status, 'hold_reason', saved.hold_reason);
end $$;
revoke execute on function public.reply_to_review(bigint, text) from public, anon;
grant execute on function public.reply_to_review(bigint, text) to authenticated;

create or replace function public.delete_review_reply(review bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare club bigint;
begin
  select club_id into club from public.review_replies where review_id = review;
  if not found then return; end if;
  if not public.is_club_member(club) then raise exception 'Only the club can remove its reply' using errcode = '42501'; end if;
  -- A reply a moderator removed stays removed (and in the audit log).
  delete from public.review_replies where review_id = review and status <> 'removed';
end $$;
revoke execute on function public.delete_review_reply(bigint) from public, anon;
grant execute on function public.delete_review_reply(bigint) to authenticated;

/**
 * Report a review, a club reply or a profile. Enough open reports (reports.hold_after)
 * hide the item until a moderator decides. Returns 'reported', 'already_reported' or 'held'.
 */
create or replace function public.report_content(
  target public.report_target, reason text, review bigint default null, profile_handle text default null,
  note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  author uuid;
  target_profile uuid;
  open_reports integer;
  threshold integer := public.setting_int('reports.hold_after', 3);
begin
  if uid is null then raise exception 'Sign in to report' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then
    raise exception 'Your account is on hold' using errcode = 'P0001';
  end if;
  if reason not in ('spam', 'offensive', 'fake', 'personal_info', 'other') then
    raise exception 'Pick a reason' using errcode = 'P0001';
  end if;
  if target = 'review' then
    select user_id into author from public.reviews where id = review and status = 'live';
  elsif target = 'reply' then
    select user_id into author from public.review_replies where review_id = review and status = 'live';
    if not found then author := null; review := null; end if;
  else
    select id into target_profile from public.profiles
     where handle = profile_handle::extensions.citext and is_public and public_hidden_at is null;
    author := target_profile;
  end if;
  if (target = 'profile' and target_profile is null) or (target <> 'profile' and review is null)
     or (target = 'review' and author is null) then
    raise exception 'That has already been taken down or doesn''t exist' using errcode = 'P0002';
  end if;
  if author = uid then raise exception 'You can''t report your own post' using errcode = 'P0001'; end if;

  begin
    insert into public.reports (target_type, review_id, profile_id, reporter_id, reason, note)
    values (target, case when target <> 'profile' then review end, target_profile, uid, reason,
            nullif(left(btrim(note), 500), ''));
  exception when unique_violation then
    return 'already_reported';
  end;

  select count(*) into open_reports from public.reports
   where status = 'open' and target_type = target
     and review_id is not distinct from case when target <> 'profile' then review end
     and profile_id is not distinct from target_profile;
  if open_reports >= threshold then
    if target = 'review' then
      update public.reviews set status = 'held', hold_reason = 'reports' where id = review and status = 'live';
    elsif target = 'reply' then
      update public.review_replies set status = 'held', hold_reason = 'reports' where review_id = review and status = 'live';
    else
      perform set_config('padelhunt.trusted', 'on', true);
      update public.profiles set public_hidden_at = now() where id = target_profile and public_hidden_at is null;
      perform set_config('padelhunt.trusted', 'off', true);
    end if;
    return 'held';
  end if;
  return 'reported';
end $$;
revoke execute on function public.report_content(public.report_target, text, bigint, text, text) from public, anon;
grant execute on function public.report_content(public.report_target, text, bigint, text, text) to authenticated;

/**
 * Moderator decision on a review, reply or profile.
 *   approve: put it back live and dismiss its open reports
 *   remove:  take it down (the author sees the reason) and uphold its reports
 * hold_account also stops the author reviewing, replying and reporting.
 */
create or replace function public.moderate(
  target public.report_target, decision text, review bigint default null, profile uuid default null,
  reason text default null, hold_account boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  author uuid;
  why text := nullif(left(btrim(reason), 300), '');
begin
  if not public.has_staff_role(array['moderator']::public.staff_role[]) then
    raise exception 'Moderators only' using errcode = '42501';
  end if;
  if decision not in ('approve', 'remove') then raise exception 'Unknown decision' using errcode = 'P0001'; end if;
  if decision = 'remove' and why is null then raise exception 'Give a reason for the author' using errcode = 'P0001'; end if;

  if target = 'review' then
    update public.reviews set
      status = case when decision = 'approve' then 'live' else 'removed' end::public.content_status,
      hold_reason = null, removed_reason = case when decision = 'remove' then why end,
      moderated_by = uid, moderated_at = now()
    where id = review returning user_id into author;
  elsif target = 'reply' then
    update public.review_replies set
      status = case when decision = 'approve' then 'live' else 'removed' end::public.content_status,
      hold_reason = null, removed_reason = case when decision = 'remove' then why end,
      moderated_by = uid, moderated_at = now()
    where review_id = review returning user_id into author;
  else
    update public.profiles set
      public_hidden_at = null,
      handle = case when decision = 'remove' then null else handle end,
      display_name = case when decision = 'remove' then null else display_name end,
      bio = case when decision = 'remove' then null else bio end
    where id = profile returning id into author;
  end if;
  if author is null then raise exception 'Not found' using errcode = 'P0002'; end if;

  update public.reports set status = case when decision = 'approve' then 'dismissed' else 'upheld' end,
                            decided_by = uid, decided_at = now()
   where status = 'open' and target_type = target
     and review_id is not distinct from case when target <> 'profile' then review end
     and profile_id is not distinct from case when target = 'profile' then profile end;

  if hold_account then
    update public.profiles set held_at = now(), held_reason = coalesce(why, 'Held by a moderator') where id = author;
  end if;
end $$;
revoke execute on function public.moderate(public.report_target, text, bigint, uuid, text, boolean) from public, anon;
grant execute on function public.moderate(public.report_target, text, bigint, uuid, text, boolean) to authenticated;

create or replace function public.set_account_hold(target_user uuid, hold boolean, reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_staff_role(array['moderator']::public.staff_role[]) then
    raise exception 'Moderators only' using errcode = '42501';
  end if;
  update public.profiles
     set held_at = case when hold then now() end,
         held_reason = case when hold then coalesce(nullif(left(btrim(reason), 300), ''), 'Held by a moderator') end
   where id = target_user;
end $$;
revoke execute on function public.set_account_hold(uuid, boolean, text) from public, anon;
grant execute on function public.set_account_hold(uuid, boolean, text) to authenticated;

/** Live reviews for a club page, verified visits first, with the author's public name. */
create view public.club_reviews with (security_invoker = true) as
select r.id, r.club_id, r.overall, r.courts, r.facilities, r.atmosphere, r.value, r.body, r.played_month,
       r.verified_visit, r.created_at, r.updated_at,
       case when p.is_public and p.public_hidden_at is null then p.handle::text end as author_handle,
       case when p.is_public and p.public_hidden_at is null then coalesce(p.display_name, p.handle::text) end as author_name,
       rr.body as reply_body, rr.updated_at as reply_at
from public.reviews r
left join public.profiles p on p.id = r.user_id
left join public.review_replies rr on rr.review_id = r.id and rr.status = 'live'
where r.status = 'live';

-- ---------------------------------------------------------------------------
-- XP, levels and coins
-- ---------------------------------------------------------------------------
create table public.levels (
  level integer primary key check (level between 1 and 200),
  xp_required integer not null unique check (xp_required >= 0),
  coins integer not null default 0 check (coins between 0 and 100000),
  title text check (title is null or char_length(title) <= 40),
  check ((level = 1) = (xp_required = 0))
);
alter table public.levels enable row level security;
create policy levels_read on public.levels for select using (true);
create policy levels_write on public.levels for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.levels from anon;
create trigger audit_levels after insert or update or delete on public.levels
  for each row execute function public.write_audit();

-- Starting curve: quick early levels, real travel later. Tune in /admin/levels.
insert into public.levels (level, xp_required, coins) values
  (1, 0, 0), (2, 200, 100), (3, 500, 100), (4, 900, 100), (5, 1500, 200),
  (6, 2200, 100), (7, 3000, 100), (8, 3900, 100), (9, 4900, 100), (10, 6000, 300),
  (11, 7300, 100), (12, 8750, 100), (13, 10350, 100), (14, 12100, 100), (15, 14000, 400),
  (16, 16000, 100), (17, 18100, 100), (18, 20300, 100), (19, 22600, 100), (20, 25000, 500)
on conflict (level) do nothing;

/**
 * Replaces the whole level table in one go (from /admin/levels), then brings every player's level up to date.
 * rows: [{ level, xp_required, coins, title }], levels 1..n with rising XP.
 */
create or replace function public.save_levels(rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can change levels' using errcode = '42501';
  end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) < 2 then
    raise exception 'Add at least two levels' using errcode = 'P0001';
  end if;
  delete from public.levels where true;
  insert into public.levels (level, xp_required, coins, title)
  select (r ->> 'level')::int, (r ->> 'xp_required')::int, coalesce((r ->> 'coins')::int, 0), nullif(btrim(r ->> 'title'), '')
  from jsonb_array_elements(rows) r;
  if exists (select 1 from (select xp_required, lag(xp_required) over (order by level) as prev,
                                   level, lag(level) over (order by level) as prev_level from public.levels) t
             where (prev is not null and xp_required <= prev) or (prev_level is not null and level <> prev_level + 1))
     or not exists (select 1 from public.levels where level = 1) then
    raise exception 'Levels must run 1, 2, 3… and each needs more XP than the last' using errcode = 'P0001';
  end if;
  for u in select user_id from public.player_progress loop
    perform public.sync_player_progress(u);
  end loop;
  return (select count(*) from public.levels);
end $$;
revoke execute on function public.save_levels(jsonb) from public, anon;
grant execute on function public.save_levels(jsonb) to authenticated;

-- Quests can carry their own XP. Empty means: xp.quest_default, or none if the quest gives a discount code.
alter table public.quests add column xp integer check (xp is null or xp between 0 and 100000);
-- Rewards can be unlocked with coins as well as by quests.
alter table public.rewards add column coin_price integer check (coin_price is null or coin_price between 1 and 1000000);

create table public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount integer not null,
  reason text not null check (reason in ('new_club', 'repeat_visit', 'quest', 'adjustment')),
  scan_id bigint references public.scans (id) on delete cascade,
  quest_id bigint references public.quests (id) on delete set null,
  multiplier smallint not null default 1 check (multiplier between 1 and 5),   -- Double XP tokens (stage 7)
  created_at timestamptz not null default now()
);
create unique index xp_events_scan_idx on public.xp_events (scan_id) where scan_id is not null;
create unique index xp_events_quest_idx on public.xp_events (user_id, quest_id) where reason = 'quest';
create index xp_events_user_idx on public.xp_events (user_id, created_at desc);

create table public.coin_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount integer not null,
  reason text not null check (reason in ('level_up', 'spend', 'adjustment')),
  level integer,
  reward_id bigint references public.rewards (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((reason = 'level_up') = (level is not null))
);
create unique index coin_events_level_idx on public.coin_events (user_id, level) where reason = 'level_up';
create index coin_events_user_idx on public.coin_events (user_id, created_at desc);

create table public.player_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  xp integer not null default 0,
  level integer not null default 1,
  coins integer not null default 0 check (coins >= 0),
  updated_at timestamptz not null default now()
);

alter table public.xp_events enable row level security;
alter table public.coin_events enable row level security;
alter table public.player_progress enable row level security;
create policy xp_events_read on public.xp_events for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
create policy coin_events_read on public.coin_events for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
create policy player_progress_read on public.player_progress for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
revoke all on public.xp_events, public.coin_events, public.player_progress from anon;
revoke insert, update, delete on public.xp_events, public.coin_events, public.player_progress from authenticated;

create or replace function public.quest_xp(q public.quests)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(q.xp, case when q.reward_id is null then public.setting_int('xp.quest_default', 250) else 0 end);
$$;
grant execute on function public.quest_xp(public.quests) to anon, authenticated;

/**
 * Brings a player's XP, level and coins up to date from their scans and finished quests.
 * Safe to run any number of times: each scan and quest pays out once, each level's coins once.
 */
create or replace function public.sync_player_progress(target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  total_xp integer;
  new_level integer;
begin
  insert into public.xp_events (user_id, amount, reason, scan_id)
  select s.user_id,
         case when first_scan then public.setting_int('xp.new_club', 100) else public.setting_int('xp.repeat_visit', 10) end,
         case when first_scan then 'new_club' else 'repeat_visit' end,
         s.id
  from (select s.*, s.id = min(s.id) over (partition by s.club_id) as first_scan
        from public.scans s where s.user_id = target_user and not s.flagged) s
  on conflict (scan_id) where scan_id is not null do nothing;

  -- A scan flagged after the fact stops counting.
  delete from public.xp_events e using public.scans s
   where e.scan_id = s.id and s.flagged and e.user_id = target_user;

  insert into public.xp_events (user_id, amount, reason, quest_id)
  select target_user, public.quest_xp(q), 'quest', q.id
  from public.quest_progress qp join public.quests q on q.id = qp.quest_id
  where qp.user_id = target_user and qp.completed_at is not null and public.quest_xp(q) > 0
  on conflict (user_id, quest_id) where reason = 'quest' do nothing;

  select coalesce(sum(amount * multiplier), 0) into total_xp from public.xp_events where user_id = target_user;
  select coalesce(max(level), 1) into new_level from public.levels where xp_required <= total_xp;

  insert into public.coin_events (user_id, amount, reason, level)
  select target_user, l.coins, 'level_up', l.level from public.levels l
  where l.level > 1 and l.level <= new_level
  on conflict (user_id, level) where reason = 'level_up' do nothing;

  insert into public.player_progress as pp (user_id, xp, level, coins, updated_at)
  values (target_user, total_xp, new_level,
          (select coalesce(sum(amount), 0) from public.coin_events where user_id = target_user), now())
  on conflict (user_id) do update set xp = excluded.xp, level = excluded.level, coins = excluded.coins, updated_at = now();
end $$;
revoke execute on function public.sync_player_progress(uuid) from public, anon, authenticated;

-- The quest engine (runs after every scan) now also pays out XP and coins.
create or replace function public.refresh_quest_progress(target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q public.quests;
  p integer;
  was_done boolean;
begin
  for q in select * from public.quests where public.quest_is_live(quests) and not pro_only loop
    select completed_at is not null into was_done from public.quest_progress
     where user_id = target_user and quest_id = q.id;
    if coalesce(was_done, false) then continue; end if;
    p := public.quest_progress_for(target_user, q);
    if p = 0 and was_done is null then continue; end if;   -- no row until the player starts
    insert into public.quest_progress (user_id, quest_id, progress, completed_at)
    values (target_user, q.id, least(p, q.target), case when p >= q.target then now() end)
    on conflict (user_id, quest_id) do update
      set progress = excluded.progress, completed_at = excluded.completed_at, updated_at = now();
    if p >= q.target then
      if q.badge_id is not null then
        insert into public.user_badges (user_id, badge_id, quest_id) values (target_user, q.badge_id, q.id)
        on conflict do nothing;
      end if;
      perform public.give_quest_reward(target_user, q);
    end if;
  end loop;
  perform public.sync_player_progress(target_user);
end $$;

/** Spend coins to unlock a discount code. Needs a phone check, like every reward. */
create or replace function public.buy_reward(target_reward bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  rw record;
  balance integer;
  res jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select id, title, coin_price, active, expires_at into rw from public.rewards where id = target_reward;
  if not found or rw.coin_price is null or not rw.active or (rw.expires_at is not null and rw.expires_at < now()) then
    return jsonb_build_object('result', 'unavailable');
  end if;
  perform public.sync_player_progress(uid);
  select coins into balance from public.player_progress where user_id = uid for update;
  if exists (select 1 from public.reward_codes where reward_id = rw.id and assigned_to = uid) then
    return jsonb_build_object('result', 'already_given');
  end if;
  if coalesce(balance, 0) < rw.coin_price then
    return jsonb_build_object('result', 'not_enough_coins', 'coins', coalesce(balance, 0), 'price', rw.coin_price);
  end if;
  perform set_config('padelhunt.trusted', 'on', true);
  res := public.grant_reward(uid, rw.id);
  perform set_config('padelhunt.trusted', 'off', true);
  if res ->> 'result' = 'granted' then
    insert into public.coin_events (user_id, amount, reason, reward_id) values (uid, -rw.coin_price, 'spend', rw.id);
    update public.player_progress set coins = coins - rw.coin_price, updated_at = now() where user_id = uid;
  end if;
  return res || jsonb_build_object('coins', (select coins from public.player_progress where user_id = uid));
end $$;
revoke execute on function public.buy_reward(bigint) from public, anon;
grant execute on function public.buy_reward(bigint) to authenticated;

/** The signed-in player's level card. */
create view public.my_progress with (security_invoker = true) as
select pp.xp, pp.level, pp.coins,
       cur.xp_required as level_xp, cur.title as level_title,
       nxt.level as next_level, nxt.xp_required as next_level_xp, nxt.coins as next_level_coins
from public.player_progress pp
left join public.levels cur on cur.level = pp.level
left join public.levels nxt on nxt.level = pp.level + 1
where pp.user_id = (select auth.uid());

-- record_scan also reports XP earned and any level-up.
alter function public.record_scan(text, text, double precision, double precision, double precision)
  rename to record_scan_core;
revoke execute on function public.record_scan_core(text, text, double precision, double precision, double precision)
  from public, anon, authenticated;

create or replace function public.record_scan(
  club_slug text, scan_code text, lat double precision default null, lng double precision default null,
  accuracy_m double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  res jsonb;
begin
  res := public.record_scan_core(club_slug, scan_code, lat, lng, accuracy_m);
  if res ->> 'result' not in ('collected', 'visited') then return res; end if;
  return res || jsonb_build_object(
    'xp', (select coalesce(sum(amount * multiplier), 0) from public.xp_events where user_id = uid and created_at = now()),
    'level', (select level from public.player_progress where user_id = uid),
    'level_up', (select max(level) from public.coin_events where user_id = uid and reason = 'level_up' and created_at = now()),
    'coins', (select coalesce(sum(amount), 0) from public.coin_events
              where user_id = uid and reason = 'level_up' and created_at = now()));
end $$;
revoke execute on function public.record_scan(text, text, double precision, double precision, double precision) from public, anon;
grant execute on function public.record_scan(text, text, double precision, double precision, double precision) to authenticated;

-- Players who scanned before this release get their XP straight away.
do $$
declare u uuid;
begin
  for u in select distinct user_id from public.scans loop
    perform public.sync_player_progress(u);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Player-facing views updated for levels, home town and player scores
-- ---------------------------------------------------------------------------
create or replace view public.my_quests with (security_invoker = true) as
select q.id, q.slug, q.title, q.description, q.kind, q.cadence, q.target, q.starts_at, q.ends_at,
       q.sort_order, q.pro_only, a.name as area_name, b.name as badge_name, b.tier as badge_tier,
       r.title as reward_title,
       coalesce(qp.progress, 0) as progress, qp.completed_at, qp.reward_result,
       public.quest_xp(q) as xp
from public.quests q
left join public.areas a on a.id = q.area_id
left join public.badges b on b.id = q.badge_id
left join public.rewards r on r.id = q.reward_id
left join public.quest_progress qp on qp.quest_id = q.id and qp.user_id = (select auth.uid())
where q.published and (q.starts_at is null or q.starts_at <= now());

create or replace function public.public_profile(profile_handle text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'handle', p.handle,
    'display_name', p.display_name,
    'bio', p.bio,
    'joined', p.created_at,
    'home', (select name from public.areas where id = p.home_area_id),
    'level', coalesce((select level from public.player_progress where user_id = p.id), 1),
    'xp', coalesce((select xp from public.player_progress where user_id = p.id), 0),
    'clubs', (select count(distinct club_id) from public.scans where user_id = p.id and not flagged),
    'counties', (select count(distinct ca.area_id) from public.scans s
                 join public.club_areas ca on ca.club_id = s.club_id
                 join public.areas a on a.id = ca.area_id and a.kind = 'county'
                 where s.user_id = p.id and not s.flagged),
    'badges', coalesce((select jsonb_agg(jsonb_build_object('slug', b.slug, 'name', b.name, 'tier', b.tier,
                                                            'image_path', b.image_path, 'earned_at', ub.earned_at)
                                         order by ub.earned_at desc)
                        from public.user_badges ub join public.badges b on b.id = ub.badge_id
                        where ub.user_id = p.id), '[]'::jsonb),
    'quests', coalesce((select jsonb_agg(jsonb_build_object('slug', q.slug, 'title', q.title,
                                                            'completed_at', qp.completed_at)
                                         order by qp.completed_at desc)
                        from public.quest_progress qp join public.quests q on q.id = qp.quest_id
                        where qp.user_id = p.id and qp.completed_at is not null and q.cadence <> 'achievement'),
                       '[]'::jsonb))
  from public.profiles p
  where p.handle = profile_handle::extensions.citext and p.is_public and p.public_hidden_at is null;
$$;
grant execute on function public.public_profile(text) to anon, authenticated;

/** Home town picker: towns, cities and counties matching what the player types. */
create or replace function public.search_home_areas(q text)
returns table (id bigint, name text, kind public.area_kind, parent text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.name, a.kind, p.name
  from public.areas a left join public.areas p on p.id = a.parent_id
  where a.kind in ('city', 'county') and char_length(btrim(q)) >= 2
    and a.name ilike '%' || replace(replace(btrim(q), '%', ''), '_', '') || '%'
  order by (a.name ilike replace(replace(btrim(q), '%', ''), '_', '') || '%') desc, a.kind, a.name
  limit 12;
$$;
grant execute on function public.search_home_areas(text) to anon, authenticated;

-- Map pins gain the player score (shown once a club has enough live reviews).
create or replace view public.club_map_pins
with (security_invoker = true) as
select
  c.id, c.slug, c.name, c.status, c.partner_status, c.on_chappers_tour,
  c.chappers_rating, c.town, c.location_precision, c.has_booking,
  c.indoor_courts, c.outdoor_courts,
  case when c.indoor_courts is null and c.outdoor_courts is null then null
       else coalesce(c.indoor_courts, 0) + coalesce(c.outdoor_courts, 0) end as total_courts,
  extensions.st_y(c.location::extensions.geometry) as lat,
  extensions.st_x(c.location::extensions.geometry) as lng,
  coalesce((select array_agg(f.slug order by f.slug)
            from public.club_facilities cf join public.facilities f on f.id = cf.facility_id
            where cf.club_id = c.id), '{}') as facilities,
  coalesce((select array_agg(a.slug order by a.slug)
            from public.club_areas ca join public.areas a on a.id = ca.area_id
            where ca.club_id = c.id), '{}') as areas,
  exists (select 1 from public.club_perks pk where pk.club_id = c.id and pk.active) as has_perk,
  c.partner_status = 'active' and exists (
    select 1 from public.quests q
    where q.published and (q.starts_at is null or q.starts_at <= now()) and (q.ends_at is null or q.ends_at > now())
      and q.kind in ('area', 'clubs')
      and ((q.kind = 'clubs' and exists (select 1 from public.quest_clubs qc where qc.quest_id = q.id and qc.club_id = c.id))
        or (q.kind = 'area' and exists (select 1 from public.club_areas ca where ca.area_id = q.area_id and ca.club_id = c.id)))
  ) as in_quest,
  coalesce(rs.live_count, 0) as review_count,
  case when rs.live_count >= coalesce((select (s.value #>> '{}')::integer from public.settings s
                                        where s.key = 'reviews.min_live' and s.is_public), 5)
       then rs.average end as player_score
from public.clubs c
left join public.club_review_stats rs on rs.club_id = c.id
where public.club_is_listed(c.status);

-- Gold extras and Sam's 16 Dec decisions:
--   1. Scans count within 100 m of the club (was 300 m).
--   2. Only Gold clubs can be rated and reviewed, and only Gold clubs have a Club Crown (Sam, 7 Dec).
--   3. Double XP weeks: a Gold club gets 3 one-week Double XP tokens a year and starts them itself.
-- All three are settings, so an admin can change them without code.

insert into public.settings (key, value, description, is_public) values
  ('reviews.gold_only', 'true', 'Only Gold clubs can be rated and reviewed', true),
  ('crowns.gold_only', 'true', 'Only Gold clubs have a Club Crown', true),
  ('gold.double_xp_tokens', '3', 'Double XP weeks a Gold club gets each year', true),
  ('gold.double_xp_days', '7', 'How long one Double XP token lasts, in days', true)
on conflict (key) do nothing;

-- 100 m, unless an admin has already changed it from the old default.
update public.settings set value = '100' where key = 'scan.max_distance_m' and value = '300'::jsonb;

-- ---------------------------------------------------------------------------
-- 2. Reviews and crowns: Gold only
-- ---------------------------------------------------------------------------

/** Whether a club can receive reviews (Gold, unless the setting is off). */
create or replace function public.club_takes_reviews(target_club bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select not public.setting_bool('reviews.gold_only', true) or public.club_tier(target_club) = 'gold';
$$;
grant execute on function public.club_takes_reviews(bigint) to anon, authenticated;

/** Whether a club has a Club Crown (Gold, unless the setting is off). */
create or replace function public.club_has_crown(target_club bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select not public.setting_bool('crowns.gold_only', true) or public.club_tier(target_club) = 'gold';
$$;
grant execute on function public.club_has_crown(bigint) to anon, authenticated;

alter function public.submit_review(text, integer, integer, integer, integer, integer, text, date)
  rename to submit_review_core;
revoke execute on function public.submit_review_core(text, integer, integer, integer, integer, integer, text, date)
  from public, anon, authenticated;

create or replace function public.submit_review(
  club_slug text, overall integer, courts integer default null, facilities integer default null,
  atmosphere integer default null, value_score integer default null, body text default null,
  played_month date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cid bigint;
begin
  select id into cid from public.clubs where slug = club_slug and public.club_is_listed(status);
  if cid is not null and not public.club_takes_reviews(cid) then
    raise exception 'Only Gold clubs can be rated' using errcode = 'P0001';
  end if;
  return public.submit_review_core(club_slug, overall, courts, facilities, atmosphere, value_score, body, played_month);
end $$;
revoke execute on function public.submit_review(text, integer, integer, integer, integer, integer, text, date) from public, anon;
grant execute on function public.submit_review(text, integer, integer, integer, integer, integer, text, date) to authenticated;

-- Crown holders only count at clubs that have a crown, so My crowns and the crowns leaderboard follow.
create or replace function public.crown_holders()
returns table (club_id bigint, user_id uuid, visits integer)
language sql stable security definer set search_path = '' as $$
  select r.club_id, r.user_id, r.visits from public.club_visit_ranks() r
  where r.rnk = 1 and r.visits >= public.setting_int('crowns.min_visits', 2)
    and public.club_has_crown(r.club_id);
$$;

alter function public.club_crown_board(text, integer) rename to club_crown_board_core;
revoke execute on function public.club_crown_board_core(text, integer) from public, anon, authenticated;

/** The crown board, or null at a club without a crown. */
create or replace function public.club_crown_board(club_slug text, max_rows integer default 10)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cid bigint;
begin
  select id into cid from public.clubs where slug = club_slug and public.club_is_listed(status);
  if cid is null or not public.club_has_crown(cid) then return null; end if;
  return public.club_crown_board_core(club_slug, max_rows);
end $$;
grant execute on function public.club_crown_board(text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Double XP weeks
-- ---------------------------------------------------------------------------
create table public.club_boosts (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  multiplier smallint not null default 2 check (multiplier between 2 and 5),
  -- token: one of the plan's free tokens. staff: given by PadelHunt (not counted against tokens).
  source text not null default 'token' check (source in ('token', 'staff')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index club_boosts_club_idx on public.club_boosts (club_id, starts_at desc);

alter table public.club_boosts enable row level security;
-- Boost dates are public (the app shows "Double XP this week"); who started one is not exposed by the views.
create policy club_boosts_read on public.club_boosts for select using (true);
revoke insert, update, delete on public.club_boosts from anon, authenticated;
create trigger audit_club_boosts after insert or update or delete on public.club_boosts
  for each row execute function public.write_audit();

/** The XP multiplier for a scan at a club at a given time (1 when no boost is running). */
create or replace function public.club_boost_at(target_club bigint, at timestamptz)
returns smallint language sql stable security definer set search_path = '' as $$
  select coalesce(max(b.multiplier), 1)::smallint from public.club_boosts b
  where b.club_id = target_club and at >= b.starts_at and at < b.ends_at;
$$;
revoke execute on function public.club_boost_at(bigint, timestamptz) from public, anon, authenticated;

/** Boosts running now or starting in the next 14 days, for the map and club screen. */
create or replace function public.live_boosts()
returns table (club_id bigint, slug text, multiplier smallint, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.club_id, c.slug, b.multiplier, b.starts_at, b.ends_at
  from public.club_boosts b join public.clubs c on c.id = b.club_id
  where b.ends_at > now() and b.starts_at < now() + interval '14 days' and public.club_is_listed(c.status);
$$;
grant execute on function public.live_boosts() to anon, authenticated;

/** A club's Double XP tokens: how many this plan year, how many used, and its boosts. Club team or staff. */
create or replace function public.club_boost_status(club_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  cid bigint;
  tier text;
  allowance integer := public.setting_int('gold.double_xp_tokens', 3);
  used integer;
begin
  select id into cid from public.clubs where slug = club_slug;
  if cid is null then raise exception 'Club not found' using errcode = 'P0002'; end if;
  if not (public.is_club_member(cid) or public.has_staff_role()) then
    raise exception 'Only the club''s team can see this' using errcode = '42501';
  end if;
  tier := public.club_tier(cid);
  select count(*)::int into used from public.club_boosts
   where club_id = cid and source = 'token' and starts_at > now() - interval '365 days';
  return jsonb_build_object(
    'tier', tier,
    'tokens', case when tier = 'gold' then allowance else 0 end,
    'used', used,
    'left', case when tier = 'gold' then greatest(allowance - used, 0) else 0 end,
    'days', public.setting_int('gold.double_xp_days', 7),
    'boosts', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'starts_at', b.starts_at, 'ends_at', b.ends_at,
                                                            'multiplier', b.multiplier, 'source', b.source)
                                         order by b.starts_at desc)
                        from public.club_boosts b where b.club_id = cid and b.ends_at > now() - interval '365 days'),
                       '[]'::jsonb));
end $$;
revoke execute on function public.club_boost_status(text) from public, anon;
grant execute on function public.club_boost_status(text) to authenticated;

/**
 * A Gold club spends one token on a Double XP week starting on a given day (today or up to 60 days ahead).
 * Weeks can't overlap. Staff can also give a club a week without using a token.
 */
create or replace function public.start_double_xp(club_slug text, start_day date default null, as_staff_gift boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cid bigint;
  st jsonb;
  from_at timestamptz;
  to_at timestamptz;
  new_id bigint;
  staff boolean := public.has_staff_role(array['editor']::public.staff_role[]);
  day date := coalesce(start_day, (now() at time zone 'Europe/London')::date);
begin
  select id into cid from public.clubs where slug = club_slug and public.club_is_listed(status);
  if cid is null then raise exception 'Club not found' using errcode = 'P0002'; end if;
  if as_staff_gift and not staff then
    raise exception 'Only staff can give a Double XP week' using errcode = '42501';
  end if;
  if not (public.is_club_member(cid) or staff) then
    raise exception 'Only the club''s team can start Double XP' using errcode = '42501';
  end if;
  if day < (now() at time zone 'Europe/London')::date or day > (now() at time zone 'Europe/London')::date + 60 then
    raise exception 'Pick a start day from today up to 60 days ahead' using errcode = 'P0001';
  end if;
  if not as_staff_gift then
    st := public.club_boost_status(club_slug);
    if st ->> 'tier' <> 'gold' then
      raise exception 'Double XP weeks come with the Gold plan' using errcode = 'P0001';
    end if;
    if (st ->> 'left')::int < 1 then
      raise exception 'No Double XP tokens left this year' using errcode = 'P0001';
    end if;
  end if;
  -- Today's boost starts now; a later day starts at midnight UK time.
  from_at := greatest(now(), (day::timestamp at time zone 'Europe/London'));
  to_at := ((day + public.setting_int('gold.double_xp_days', 7))::timestamp at time zone 'Europe/London');
  if exists (select 1 from public.club_boosts where club_id = cid and starts_at < to_at and ends_at > from_at) then
    raise exception 'That overlaps a Double XP week you already have' using errcode = 'P0001';
  end if;
  insert into public.club_boosts (club_id, starts_at, ends_at, source, created_by)
  values (cid, from_at, to_at, case when as_staff_gift then 'staff' else 'token' end, auth.uid())
  returning id into new_id;
  return jsonb_build_object('id', new_id, 'starts_at', from_at, 'ends_at', to_at);
end $$;
revoke execute on function public.start_double_xp(text, date, boolean) from public, anon;
grant execute on function public.start_double_xp(text, date, boolean) to authenticated;

/** Cancel a boost that hasn't started yet (gives the token back). */
create or replace function public.cancel_double_xp(boost bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from public.club_boosts where id = boost;
  if not found then raise exception 'Not found' using errcode = 'P0002'; end if;
  if not (public.is_club_member(b.club_id) or public.has_staff_role(array['editor']::public.staff_role[])) then
    raise exception 'Only the club''s team can change this' using errcode = '42501';
  end if;
  if b.starts_at <= now() then raise exception 'That Double XP week has already started' using errcode = 'P0001'; end if;
  delete from public.club_boosts where id = boost;
end $$;
revoke execute on function public.cancel_double_xp(bigint) from public, anon;
grant execute on function public.cancel_double_xp(bigint) to authenticated;

-- Scan XP uses the club's boost at the time of the scan. Unchanged otherwise.
create or replace function public.sync_player_progress(target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  total_xp integer;
  new_level integer;
begin
  insert into public.xp_events (user_id, amount, reason, scan_id, multiplier)
  select s.user_id,
         case when first_scan then public.setting_int('xp.new_club', 100) else public.setting_int('xp.repeat_visit', 10) end,
         case when first_scan then 'new_club' else 'repeat_visit' end,
         s.id,
         public.club_boost_at(s.club_id, s.scanned_at)
  from (select s.*, s.id = min(s.id) over (partition by s.club_id) as first_scan
        from public.scans s where s.user_id = target_user and not s.flagged) s
  on conflict (scan_id) where scan_id is not null do nothing;

  delete from public.xp_events e using public.scans s
   where e.scan_id = s.id and s.flagged and e.user_id = target_user;

  insert into public.xp_events (user_id, amount, reason, quest_id, quest_step)
  select target_user, xp, 'quest', quest_id, step from public.quest_payouts(target_user) where xp > 0
  on conflict (user_id, quest_id, quest_step) where reason = 'quest' do nothing;

  insert into public.coin_events (user_id, amount, reason, quest_id, quest_step)
  select target_user, coins, 'quest', quest_id, step from public.quest_payouts(target_user) where coins > 0
  on conflict (user_id, quest_id, quest_step) where reason = 'quest' do nothing;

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

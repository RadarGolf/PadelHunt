-- Critique fixes (Sam, 6 Dec 2026):
--   1. XP retune: the first scan always lands exactly on Level 2, and quest XP grows with effort.
--   2. Club Crowns: most visits at a club in a rolling window (default 90 days) wins the crown.
--   3. Leaderboards: friends, home town and UK, by clubs, visits or crowns.
--   4. Activity feed for friends and home town (day only, never times).
--   5. Physical rewards (the posted PadelHunt coin): claimed with a postal address that only
--      the player and staff can read.

-- ---------------------------------------------------------------------------
-- 1. XP retune. Admin edits win: a value only changes if it still holds the old default.
-- ---------------------------------------------------------------------------

/**
 * Applies the 6 Dec XP numbers. Safe to run again: it only touches values still at the old
 * defaults, so anything an admin changed in the Quest Builder stays. Also run by seed.sql.
 */
create or replace function public.retune_quest_xp()
returns void language plpgsql security definer set search_path = '' as $fn$
begin
  -- New club scan (100) + First Bag (100) = 200 = Level 2. The bonus quests that can also fire on a
  -- first scan (Fresh Paint 100, First Footer 200) stay under Level 3 (600).
  update public.quests q set xp = v.new_xp
  from (values ('first-club', 100, 250), ('fresh-paint', 100, 250), ('first-footer', 200, 500),
               ('clubs-5', 300, 250), ('clubs-10', 600, 250), ('clubs-25', 1200, 250),
               ('clubs-50', 2500, 250), ('the-centurion', 5000, 1000),
               ('counties-3', 300, 250), ('counties-10', 1000, 250), ('half-the-map', 2500, 1000))
       as v(slug, new_xp, old_xp)
  where q.slug = v.slug
    and (q.xp is null or q.xp = v.old_xp
         -- the 10/25/50 milestones were meant to pay 500/750/1000 but kept the 250 default
         or (q.slug, q.xp) in (('clubs-10', 500), ('clubs-25', 750), ('clubs-50', 1000), ('counties-10', 500)));

  update public.quests set title = 'First Bag', description = 'Bag your first club.'
   where slug = 'first-club' and title = 'First Blood';
  update public.badges set name = 'First Bag', description = 'Bagged a first club.'
   where slug = 'first-club' and name = 'First Blood';

  update public.levels set xp_required = 600 where level = 3 and xp_required = 500
    and exists (select 1 from public.levels where level = 4 and xp_required > 600);
end $fn$;
revoke execute on function public.retune_quest_xp() from public, anon, authenticated;
select public.retune_quest_xp();

-- Bring everyone's totals and levels up to date with the new numbers.
do $$
declare u uuid;
begin
  for u in select distinct user_id from public.xp_events loop
    delete from public.xp_events where user_id = u and reason = 'quest';
    perform public.sync_player_progress(u);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Club Crowns
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, description, is_public) values
  ('crowns.window_days', '90', 'Club Crown: days of visits that count (rolling)', true),
  ('crowns.min_visits', '2', 'Club Crown: visits needed before anyone can hold the crown', true)
on conflict (key) do nothing;

/** Players who can appear on boards: public, not hidden by moderators. */
create or replace function public.board_visible(player uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
                 where p.id = player and p.is_public and p.public_hidden_at is null and p.held_at is null);
$$;
revoke execute on function public.board_visible(uuid) from public, anon, authenticated;

/**
 * Visits per player at each club in the crown window, ranked. Rank 1 with enough visits holds
 * the crown. Ties go to whoever got there first (earlier last visit).
 */
create or replace function public.club_visit_ranks()
returns table (club_id bigint, user_id uuid, visits integer, last_visit timestamptz, rnk integer)
language sql stable security definer set search_path = '' as $$
  with v as (
    select s.club_id, s.user_id, count(distinct s.scan_day)::int as visits, max(s.scanned_at) as last_visit
    from public.scans s
    where not s.flagged
      and s.scan_day > (now() at time zone 'Europe/London')::date - public.setting_int('crowns.window_days', 90)
      and public.board_visible(s.user_id)
    group by s.club_id, s.user_id
  )
  select v.club_id, v.user_id, v.visits, v.last_visit,
         (row_number() over (partition by v.club_id order by v.visits desc, v.last_visit asc))::int
  from v;
$$;
revoke execute on function public.club_visit_ranks() from public, anon, authenticated;

/** Who holds each club's crown right now. */
create or replace function public.crown_holders()
returns table (club_id bigint, user_id uuid, visits integer)
language sql stable security definer set search_path = '' as $$
  select r.club_id, r.user_id, r.visits from public.club_visit_ranks() r
  where r.rnk = 1 and r.visits >= public.setting_int('crowns.min_visits', 2);
$$;
revoke execute on function public.crown_holders() from public, anon, authenticated;

/**
 * A club's crown race: the holder, the top players and where the signed-in player stands.
 * Private players never appear, and only visit counts are shown (no dates or times).
 */
create or replace function public.club_crown_board(club_slug text, max_rows integer default 10)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cid bigint;
  cname text;
  need integer := public.setting_int('crowns.min_visits', 2);
  board jsonb;
  holder record;
  mine record;
  my_visits integer;
begin
  select id, name into cid, cname from public.clubs
   where slug = club_slug and public.club_is_listed(status);
  if cid is null then return null; end if;

  create temp table if not exists crown_ranks (club_id bigint, user_id uuid, visits integer, last_visit timestamptz, rnk integer)
    on commit drop;
  delete from crown_ranks where true;
  insert into crown_ranks select * from public.club_visit_ranks() r where r.club_id = cid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', r.rnk, 'handle', p.handle::text, 'name', p.display_name, 'visits', r.visits,
           'me', r.user_id = uid, 'crown', r.rnk = 1 and r.visits >= need) order by r.rnk), '[]')
    into board
    from crown_ranks r join public.profiles p on p.id = r.user_id
   where r.rnk <= greatest(1, least(max_rows, 50));

  select r.user_id, r.visits, p.handle::text as handle into holder
    from crown_ranks r join public.profiles p on p.id = r.user_id
   where r.rnk = 1 and r.visits >= need;

  select r.rnk, r.visits into mine from crown_ranks r where uid is not null and r.user_id = uid;
  -- A private player still sees their own count, unranked.
  select count(distinct s.scan_day)::int into my_visits from public.scans s
   where uid is not null and s.user_id = uid and s.club_id = cid and not s.flagged
     and s.scan_day > (now() at time zone 'Europe/London')::date - public.setting_int('crowns.window_days', 90);

  return jsonb_build_object(
    'club', cname,
    'window_days', public.setting_int('crowns.window_days', 90),
    'min_visits', need,
    'holder', case when holder.user_id is null then null
                   else jsonb_build_object('handle', holder.handle, 'visits', holder.visits, 'me', holder.user_id = uid) end,
    'rows', board,
    'me', case when uid is null then null else jsonb_build_object(
      'visits', coalesce(my_visits, 0),
      'rank', mine.rnk,
      'ranked', public.board_visible(uid),
      'holds', holder.user_id is not distinct from uid and holder.user_id is not null,
      -- visits needed to take the crown (beat the holder, or reach the minimum)
      'to_crown', case when holder.user_id = uid then 0
                       when holder.user_id is null then greatest(need - coalesce(my_visits, 0), 0)
                       else holder.visits - coalesce(my_visits, 0) + 1 end) end);
end $$;
revoke execute on function public.club_crown_board(text, integer) from public;
grant execute on function public.club_crown_board(text, integer) to anon, authenticated;

/** Clubs where the signed-in player holds the crown. */
create or replace function public.my_crowns()
returns table (club_id bigint, slug text, name text, town text, visits integer)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.town, h.visits
  from public.crown_holders() h join public.clubs c on c.id = h.club_id
  where h.user_id = auth.uid()
  order by h.visits desc, c.name;
$$;
revoke execute on function public.my_crowns() from public, anon;
grant execute on function public.my_crowns() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Leaderboards
-- ---------------------------------------------------------------------------

/**
 * scope: friends | town | uk. metric: clubs | visits | crowns. period: month | all.
 * town = players whose home town is the given area (default: the caller's home town).
 * Returns the top rows, the caller's row and how far the caller is from the next place up.
 */
create or replace function public.leaderboard(
  scope text default 'town', metric text default 'clubs', period text default 'month',
  area bigint default null, max_rows integer default 50)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  since date;
  target_area bigint;
  area_name text;
  rows_out jsonb;
  me record;
  above record;
begin
  if scope not in ('friends', 'town', 'uk') or metric not in ('clubs', 'visits', 'crowns')
     or period not in ('month', 'all') then
    raise exception 'Unknown leaderboard' using errcode = '22023';
  end if;
  if scope = 'friends' and uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  since := case when period = 'month'
                then date_trunc('month', (now() at time zone 'Europe/London'))::date
                else '2000-01-01'::date end;
  if scope = 'town' then
    target_area := coalesce(area, (select home_area_id from public.profiles where id = uid));
    if target_area is null then
      return jsonb_build_object('scope', scope, 'metric', metric, 'period', period, 'needs_home', true, 'rows', '[]'::jsonb);
    end if;
    select name into area_name from public.areas where id = target_area;
  end if;

  create temp table if not exists board_scores (user_id uuid primary key, score integer) on commit drop;
  delete from board_scores where true;

  insert into board_scores (user_id, score)
  select p.id,
         case metric
           when 'clubs' then (
             -- clubs bagged in the period (first ever scan of that club falls in it)
             select count(*)::int from (
               select s.club_id from public.scans s where s.user_id = p.id and not s.flagged
               group by s.club_id having min(s.scan_day) >= since) b)
           when 'visits' then (
             select count(*)::int from public.scans s
             where s.user_id = p.id and not s.flagged and s.scan_day >= since)
           else 0 end
  from public.profiles p
  where (public.board_visible(p.id) or p.id = uid)
    and case scope
          when 'friends' then p.id = uid or p.id = any (public.friend_ids(uid))
          when 'town' then p.home_area_id = target_area
          else true end;

  if metric = 'crowns' then
    update board_scores b set score = h.n
      from (select user_id, count(*)::int as n from public.crown_holders() group by user_id) h
     where h.user_id = b.user_id;
  end if;

  -- Zero scores only show for the caller, so boards don't fill with empty rows.
  delete from board_scores where score = 0 and user_id is distinct from uid;

  create temp table if not exists board_ranked (user_id uuid, score integer, rnk integer) on commit drop;
  delete from board_ranked where true;
  insert into board_ranked
  select b.user_id, b.score, (rank() over (order by b.score desc))::int from board_scores b;

  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', r.rnk, 'handle', p.handle::text, 'name', p.display_name, 'score', r.score,
           'me', r.user_id = uid) order by r.rnk, p.handle), '[]')
    into rows_out
    from (select * from board_ranked order by rnk limit greatest(1, least(max_rows, 100))) r
    join public.profiles p on p.id = r.user_id;

  select r.rnk, r.score into me from board_ranked r where uid is not null and r.user_id = uid;
  select r.score, p.handle::text as handle into above
    from board_ranked r join public.profiles p on p.id = r.user_id
   where me.rnk is not null and r.score > me.score order by r.score asc, p.handle limit 1;

  return jsonb_build_object(
    'scope', scope, 'metric', metric, 'period', period, 'area', area_name,
    'players', (select count(*) from board_ranked),
    'rows', rows_out,
    'me', case when uid is null or me.rnk is null then null else jsonb_build_object(
      'rank', me.rnk, 'score', me.score, 'ranked', public.board_visible(uid),
      'next_handle', above.handle, 'to_next', case when above.score is null then null else above.score - me.score + 1 end) end);
end $$;
revoke execute on function public.leaderboard(text, text, text, bigint, integer) from public;
grant execute on function public.leaderboard(text, text, text, bigint, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Activity feed: friends, or the home town when there are no friends yet.
--    Day only, never times, so the feed can't be used to find someone at a club right now.
-- ---------------------------------------------------------------------------
create or replace function public.activity_feed(scope text default 'friends', max_rows integer default 40)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  home bigint;
  people uuid[];
  feed jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if scope not in ('friends', 'town') then raise exception 'Unknown feed' using errcode = '22023'; end if;
  select home_area_id into home from public.profiles where id = uid;
  if scope = 'friends' then
    people := public.friend_ids(uid);
  else
    if home is null then return jsonb_build_object('scope', scope, 'needs_home', true, 'items', '[]'::jsonb); end if;
    select coalesce(array_agg(p.id), '{}') into people from public.profiles p
     where p.home_area_id = home and p.id <> uid;
  end if;
  select coalesce(array_agg(x), '{}') into people from unnest(people) x where public.board_visible(x);

  with firsts as (
    select s.user_id, s.club_id, min(s.scan_day) as day, min(s.id) as first_id
    from public.scans s
    where s.user_id = any (people) and not s.flagged
    group by s.user_id, s.club_id
  ), bagged as (
    select f.*, (row_number() over (partition by f.user_id order by f.day, f.first_id))::int as nth
    from firsts f
  ), quests as (
    select qp.user_id, q.title, (qp.completed_at at time zone 'Europe/London')::date as day
    from public.quest_progress qp join public.quests q on q.id = qp.quest_id
    where qp.user_id = any (people) and qp.completed_at > now() - interval '60 days'
  ), items as (
    select b.user_id, b.day, 'bagged' as kind, c.name as title, c.slug as club_slug, b.nth as n
      from bagged b join public.clubs c on c.id = b.club_id
     where b.day > (now() at time zone 'Europe/London')::date - 60
    union all
    select q.user_id, q.day, 'quest', q.title, null, null from quests q
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'kind', i.kind, 'handle', p.handle::text, 'name', p.display_name, 'day', i.day,
           'title', i.title, 'club_slug', i.club_slug, 'n', i.n) order by i.day desc, i.kind, p.handle), '[]')
    into feed
    from (select * from items order by day desc limit greatest(1, least(max_rows, 100))) i
    join public.profiles p on p.id = i.user_id;

  return jsonb_build_object('scope', scope, 'area', (select name from public.areas where id = home), 'items', feed);
end $$;
revoke execute on function public.activity_feed(text, integer) from public, anon;
grant execute on function public.activity_feed(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Physical rewards (e.g. the PadelHunt metal coin for finishing a county)
-- ---------------------------------------------------------------------------
alter table public.rewards add column kind text not null default 'code' check (kind in ('code', 'physical'));

-- Postal addresses: private. Only the player and staff can read them, never anon.
create table public.reward_shipments (
  id bigint generated always as identity primary key,
  reward_id bigint not null references public.rewards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'needs_address'
    check (status in ('needs_address', 'address_given', 'shipped', 'cancelled')),
  full_name text check (full_name is null or char_length(full_name) between 2 and 80),
  address_line1 text check (address_line1 is null or char_length(address_line1) between 3 and 120),
  address_line2 text check (address_line2 is null or char_length(address_line2) <= 120),
  town text check (town is null or char_length(town) between 2 and 80),
  postcode text check (postcode is null or postcode ~ '^[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}$'),
  created_at timestamptz not null default now(),
  address_at timestamptz,
  shipped_at timestamptz,
  unique (reward_id, user_id)
);
alter table public.reward_shipments enable row level security;
create policy reward_shipments_read on public.reward_shipments for select
  using (user_id = (select auth.uid()) or public.has_staff_role(array['editor']::public.staff_role[]));
revoke all on public.reward_shipments from anon;
revoke insert, update, delete on public.reward_shipments from authenticated;
create trigger audit_reward_shipments after update or delete on public.reward_shipments
  for each row execute function public.write_audit();

/** Same rules as before for codes; physical rewards open a shipment that waits for an address. */
create or replace function public.grant_reward(target_user uuid, target_reward bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  rw record;
  existing text;
  picked record;
  ship record;
begin
  if not (coalesce(auth.role(), '') = 'service_role'
          or (session_user = 'postgres' and auth.uid() is null)
          or current_setting('padelhunt.trusted', true) = 'on'
          or public.has_staff_role(array['editor']::public.staff_role[])) then
    raise exception 'Rewards are only granted by the game' using errcode = '42501';
  end if;
  select * into rw from public.rewards where id = target_reward;
  if not found or not rw.active or (rw.expires_at is not null and rw.expires_at < now()) then
    return jsonb_build_object('result', 'unavailable');
  end if;
  if not exists (select 1 from public.phone_verifications where user_id = target_user) then
    return jsonb_build_object('result', 'needs_phone');
  end if;
  if rw.kind = 'physical' then
    insert into public.reward_shipments (reward_id, user_id) values (target_reward, target_user)
    on conflict (reward_id, user_id) do nothing;
    select id, status into ship from public.reward_shipments where reward_id = target_reward and user_id = target_user;
    return jsonb_build_object('result', case when ship.status = 'needs_address' then 'needs_address' else 'granted' end,
                              'shipment', ship.id, 'title', rw.title);
  end if;
  select code into existing from public.reward_codes where reward_id = target_reward and assigned_to = target_user;
  if existing is not null then
    return jsonb_build_object('result', 'already_given', 'code', existing);
  end if;
  select id, code into picked from public.reward_codes
   where reward_id = target_reward and assigned_to is null
   order by id limit 1 for update skip locked;
  if not found then return jsonb_build_object('result', 'out_of_codes'); end if;
  update public.reward_codes set assigned_to = target_user, assigned_at = now() where id = picked.id;
  return jsonb_build_object('result', 'granted', 'code', picked.code, 'title', rw.title);
end $$;
revoke execute on function public.grant_reward(uuid, bigint) from public, anon;
grant execute on function public.grant_reward(uuid, bigint) to authenticated, service_role;

/** The player gives (or corrects) the postal address for a physical reward. */
create or replace function public.give_shipping_address(
  shipment bigint, full_name text, line1 text, line2 text, town text, postcode text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pc text := upper(regexp_replace(btrim(coalesce(postcode, '')), '\s+', ' ', 'g'));
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if pc !~ ' ' and char_length(pc) between 5 and 7 then
    pc := left(pc, char_length(pc) - 3) || ' ' || right(pc, 3);
  end if;
  update public.reward_shipments rs
     set full_name = nullif(btrim(give_shipping_address.full_name), ''),
         address_line1 = nullif(btrim(line1), ''),
         address_line2 = nullif(btrim(line2), ''),
         town = nullif(btrim(give_shipping_address.town), ''),
         postcode = pc, status = 'address_given', address_at = now()
   where rs.id = shipment and rs.user_id = uid and rs.status in ('needs_address', 'address_given');
  if not found then return 'not_found'; end if;
  update public.quest_progress qp set reward_result = 'granted', updated_at = now()
    from public.quests q
   where qp.quest_id = q.id and qp.user_id = uid and qp.reward_result = 'needs_address'
     and q.reward_id = (select reward_id from public.reward_shipments where id = shipment);
  return 'saved';
end $$;
revoke execute on function public.give_shipping_address(bigint, text, text, text, text, text) from public, anon;
grant execute on function public.give_shipping_address(bigint, text, text, text, text, text) to authenticated;

/** Staff mark a shipment posted (or cancelled). */
create or replace function public.mark_shipment(shipment bigint, new_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can update shipments' using errcode = '42501';
  end if;
  if new_status not in ('shipped', 'cancelled', 'address_given') then
    raise exception 'Unknown status' using errcode = '22023';
  end if;
  update public.reward_shipments
     set status = new_status, shipped_at = case when new_status = 'shipped' then now() end
   where id = shipment;
end $$;
revoke execute on function public.mark_shipment(bigint, text) from public, anon;
grant execute on function public.mark_shipment(bigint, text) to authenticated;

/** The player's physical rewards. */
create view public.my_shipments with (security_invoker = true) as
select rs.id, r.title, r.details, rs.status, rs.full_name, rs.address_line1, rs.address_line2, rs.town,
       rs.postcode, rs.created_at, rs.shipped_at
from public.reward_shipments rs join public.rewards r on r.id = rs.reward_id
where rs.user_id = (select auth.uid());
revoke all on public.my_shipments from anon;
grant select on public.my_shipments to authenticated;

-- Seed the coin reward as an inactive draft for Sam to switch on and attach to quests.
insert into public.retailers (name, website_url)
values ('PadelHunt', 'https://padelhunt.co.uk')
on conflict (name) do nothing;
insert into public.rewards (retailer_id, title, details, kind, active)
select id, 'PadelHunt metal coin', 'A real metal PadelHunt coin, posted to you for finishing a county.', 'physical', false
from public.retailers where name = 'PadelHunt'
  and not exists (select 1 from public.rewards where title = 'PadelHunt metal coin');

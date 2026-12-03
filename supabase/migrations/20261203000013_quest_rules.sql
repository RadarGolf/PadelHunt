-- Quest Builder: every quest is a rule (data), so admins can build almost any quest without code.
-- Adds the club facts and player links the 57 approved base quests need: venue types, nation,
-- coast, M25, island, partner start date, home club, club badge tiers, county neighbours,
-- friends and invite links.

-- ---------------------------------------------------------------------------
-- Club facts
-- ---------------------------------------------------------------------------
insert into public.facilities (slug, label, icon, sort_order, category) values
  ('panoramic', 'Panoramic courts', 'glass', 4, 'courts'),
  ('farm', 'On a farm', 'tractor', 50, 'venue'),
  ('tennis-club', 'Inside a tennis club', 'tennis', 51, 'venue'),
  ('leisure-centre', 'Inside a gym or leisure centre', 'dumbbell', 52, 'venue')
on conflict (slug) do nothing;

alter table public.clubs
  add column nation text check (nation in ('england', 'scotland', 'wales', 'northern-ireland')),
  add column coast_side text check (coast_side in ('west', 'east')),
  add column coast_miles numeric(5, 1) check (coast_miles >= 0),
  add column inside_m25 boolean,
  add column island boolean,
  add column partner_since timestamptz;

comment on column public.clubs.nation is 'UK nation. Filled from the postcode; staff can correct it.';
comment on column public.clubs.coast_side is 'West or east coast of Great Britain, for Coast to Coast. Staff set it.';
comment on column public.clubs.coast_miles is 'Miles to the nearest coast, for Beside the Seaside. Staff set it.';
comment on column public.clubs.partner_since is 'When the club first became a partner (scannable). Fresh Paint uses it.';

/** UK nation from a postcode. Border districts are listed; anything unknown gives null. */
create or replace function public.nation_from_postcode(pc text)
returns text language sql immutable set search_path = '' as $$
  with p as (select upper(regexp_replace(coalesce(pc, ''), '\s', '', 'g')) as v),
       d as (select substring(v from '^([A-Z]{1,2}[0-9][0-9A-Z]?)[0-9][A-Z]{2}$') as district,
                    substring(v from '^([A-Z]{1,2})[0-9]') as area from p)
  select case
    when district is null then null
    when area = 'BT' then 'northern-ireland'
    when district = 'TD15' then 'england'
    when district ~ '^SY(1[5-9]|2[0-5])$' then 'wales'
    when district ~ '^CH[5-8]$' then 'wales'
    when district ~ '^LD' then 'wales'
    when area in ('CF', 'LL', 'NP', 'SA') then 'wales'
    when area in ('AB', 'DD', 'DG', 'EH', 'FK', 'G', 'HS', 'IV', 'KA', 'KW', 'KY', 'ML', 'PA', 'PH', 'TD', 'ZE') then 'scotland'
    when area in ('GY', 'JE', 'IM') then null
    else 'england'
  end from d;
$$;

/**
 * Rough UK nation from a map position, for clubs without a postcode. Good away from the borders;
 * staff can correct any club near one.
 */
create or replace function public.nation_from_location(g extensions.geography)
returns text language plpgsql immutable set search_path = '' as $$
declare
  y double precision := extensions.st_y(g::extensions.geometry);
  x double precision := extensions.st_x(g::extensions.geometry);
  border double precision;
begin
  if g is null then return null; end if;
  if x < -5.4 and y between 54.0 and 55.4 then return 'northern-ireland'; end if;
  if (x < -3.65 and y > 54.6)
     or (x between -3.65 and -3.05 and y > 54.97)
     or (x between -3.05 and -2.03 and y > 54.98 + (x + 3.05) * (55.81 - 54.98) / (3.05 - 2.03))
     or (x > -2.03 and y > 55.81) then
    return 'scotland';
  end if;
  if y > 51.38 and y < 53.5 then
    -- The England–Wales border, south to north, as (latitude, longitude) points.
    select b1.lon + (y - b1.lat) * (b2.lon - b1.lon) / (b2.lat - b1.lat) into border
    from (values (51.38, -2.65), (51.6, -2.68), (52.0, -3.05), (52.5, -3.1), (53.0, -2.95), (53.2, -3.0), (53.25, -3.25), (53.5, -3.25))
         as b1(lat, lon)
    join lateral (select * from (values (51.38, -2.65), (51.6, -2.68), (52.0, -3.05), (52.5, -3.1), (53.0, -2.95),
                                        (53.2, -3.0), (53.25, -3.25), (53.5, -3.25)) as v(lat, lon)
                  where v.lat > b1.lat order by v.lat limit 1) b2 on true
    where y >= b1.lat and y <= b2.lat
    limit 1;
    if x < border then return 'wales'; end if;
  end if;
  return 'england';
end $$;

update public.clubs set nation = coalesce(public.nation_from_postcode(postcode), public.nation_from_location(location))
where nation is null;

create or replace function public.clubs_fill_facts()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.nation is null then
    new.nation := coalesce(public.nation_from_postcode(new.postcode), public.nation_from_location(new.location));
  end if;
  if new.partner_status = 'active' and new.partner_since is null then
    new.partner_since := now();
  end if;
  return new;
end $$;
create trigger clubs_fill_facts before insert or update of postcode, location, partner_status on public.clubs
  for each row execute function public.clubs_fill_facts();
update public.clubs set partner_since = now() where partner_status = 'active' and partner_since is null;

-- Quest facts are staff-only, like status and slug.
create or replace function public.guard_club_member_update()
returns trigger language plpgsql as $$
begin
  if public.has_staff_role(array['editor']::public.staff_role[])
     or coalesce(auth.role(), '') = 'service_role'
     or (session_user = 'postgres' and auth.uid() is null)
     or current_setting('padelhunt.trusted', true) = 'on' then
    return new;
  end if;
  if (new.status, new.partner_status, new.google_place_id, new.osm_ref, new.slug, new.merged_into,
      new.chappers_rating, new.chappers_episode_url, new.on_chappers_tour, new.location, new.has_booking,
      new.nation, new.coast_side, new.coast_miles, new.inside_m25, new.island, new.partner_since)
     is distinct from
     (old.status, old.partner_status, old.google_place_id, old.osm_ref, old.slug, old.merged_into,
      old.chappers_rating, old.chappers_episode_url, old.on_chappers_tour, old.location, old.has_booking,
      old.nation, old.coast_side, old.coast_miles, old.inside_m25, old.island, old.partner_since) then
    raise exception 'Only PadelHunt staff can change these club fields'
      using errcode = '42501';
  end if;
  return new;
end $$;

/**
 * Everything a quest can ask about a club, as simple tags: its facilities, indoor/outdoor from
 * its court counts, its nation, coast side, inside-m25, island and partner.
 */
create or replace function public.club_tags(c public.clubs)
returns text[] language sql stable security definer set search_path = '' as $$
  select array(
    select distinct t from unnest(
      array(select f.slug from public.club_facilities cf join public.facilities f on f.id = cf.facility_id
            where cf.club_id = c.id)
      || array[
        case when c.indoor_courts > 0 then 'indoor' end,
        case when c.outdoor_courts > 0 then 'outdoor' end,
        c.nation,
        case c.coast_side when 'west' then 'west-coast' when 'east' then 'east-coast' end,
        case when c.inside_m25 then 'inside-m25' end,
        case when c.island then 'island' end,
        case when c.partner_status = 'active' then 'partner' end
      ]) as t
    where t is not null);
$$;
revoke execute on function public.club_tags(public.clubs) from public, anon;
grant execute on function public.club_tags(public.clubs) to authenticated;

-- ---------------------------------------------------------------------------
-- County neighbours (Over the Fence). Worked out from club locations; staff can edit.
-- ---------------------------------------------------------------------------
create table public.area_neighbours (
  area_id bigint not null references public.areas (id) on delete cascade,
  neighbour_id bigint not null references public.areas (id) on delete cascade,
  primary key (area_id, neighbour_id),
  check (area_id <> neighbour_id)
);
alter table public.area_neighbours enable row level security;
create policy area_neighbours_read on public.area_neighbours for select using (true);
create policy area_neighbours_write on public.area_neighbours for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.area_neighbours from anon;

/** Adds counties as neighbours when they have clubs within this many miles of each other. Returns pairs added. */
create or replace function public.suggest_county_neighbours(miles numeric default 12)
returns integer language plpgsql security definer set search_path = '' as $$
declare added integer;
begin
  if not (public.has_staff_role(array['editor']::public.staff_role[])
          or (session_user = 'postgres' and auth.uid() is null)) then
    raise exception 'Only editors can change county neighbours' using errcode = '42501';
  end if;
  with county_clubs as (
    select ca.area_id, c.location from public.club_areas ca
    join public.areas a on a.id = ca.area_id and a.kind = 'county'
    join public.clubs c on c.id = ca.club_id and public.club_is_listed(c.status)
  ), pairs as (
    select distinct x.area_id, y.area_id as neighbour_id
    from county_clubs x join county_clubs y
      on x.area_id <> y.area_id and extensions.st_dwithin(x.location, y.location, miles * 1609.344)
  ), ins as (
    insert into public.area_neighbours (area_id, neighbour_id) select * from pairs on conflict do nothing returning 1
  )
  select count(*) into added from ins;
  return added;
end $$;
revoke execute on function public.suggest_county_neighbours(numeric) from public, anon;
grant execute on function public.suggest_county_neighbours(numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- Home club, club badge tiers, friends and invites
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, description, is_public) values
  ('club_badge.silver_visits', '5', 'Visits to one club (on different days) for its Silver badge. Bronze is the first visit.', true),
  ('club_badge.gold_visits', '15', 'Visits to one club (on different days) for its Gold badge.', true),
  ('friends.max', '300', 'Most friends (and pending requests) one player can have.', false)
on conflict (key) do nothing;

/** Visits needed at one club for a badge tier. */
create or replace function public.club_badge_visits(tier text)
returns integer language sql stable security definer set search_path = '' as $$
  select case tier
    when 'gold' then public.setting_int('club_badge.gold_visits', 15)
    when 'silver' then public.setting_int('club_badge.silver_visits', 5)
    else 1 end;
$$;
grant execute on function public.club_badge_visits(text) to anon, authenticated;

alter table public.profiles
  add column home_club_id bigint references public.clubs (id) on delete set null,
  add column invited_by uuid references auth.users (id) on delete set null;

-- Invite codes live apart from profiles, because public profiles are readable by anyone and a
-- code lets its holder become the owner's friend.
create table public.invite_codes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique default encode(extensions.gen_random_bytes(6), 'hex'),
  created_at timestamptz not null default now()
);
alter table public.invite_codes enable row level security;
create policy invite_codes_read_own on public.invite_codes for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
revoke all on public.invite_codes from anon;
revoke insert, update, delete on public.invite_codes from authenticated;

/** The signed-in player's invite code, made the first time they ask. */
create or replace function public.my_invite_code()
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); result text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  insert into public.invite_codes (user_id) values (uid) on conflict (user_id) do nothing;
  select code into result from public.invite_codes where user_id = uid;
  return result;
end $$;
revoke execute on function public.my_invite_code() from public, anon;
grant execute on function public.my_invite_code() to authenticated;

-- Players can't edit who invited them; home club must be a listed club.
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
      new.invited_by)
     is distinct from (old.held_at, old.held_reason, old.public_hidden_at, old.phone_verified_at, old.home_area_set_at,
      old.invited_by) then
    raise exception 'Only PadelHunt staff can change these profile fields' using errcode = '42501';
  end if;
  if new.home_club_id is distinct from old.home_club_id and new.home_club_id is not null
     and not exists (select 1 from public.clubs c where c.id = new.home_club_id and public.club_is_listed(c.status)) then
    raise exception 'Pick a club from the list' using errcode = 'P0001';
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

/** Home club picker: listed clubs matching what the player types. */
create or replace function public.search_clubs(q text)
returns table (id bigint, name text, town text, partner boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.town, c.partner_status = 'active'
  from public.clubs c
  where public.club_is_listed(c.status) and char_length(btrim(q)) >= 2
    and (c.name ilike '%' || replace(replace(btrim(q), '%', ''), '_', '') || '%'
         or c.town ilike replace(replace(btrim(q), '%', ''), '_', '') || '%')
  order by c.partner_status = 'active' desc, (c.name ilike replace(replace(btrim(q), '%', ''), '_', '') || '%') desc, c.name
  limit 12;
$$;
grant execute on function public.search_clubs(text) to anon, authenticated;

create table public.friendships (
  requester uuid not null references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index friendships_pair_idx on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index friendships_addressee_idx on public.friendships (addressee, status);
alter table public.friendships enable row level security;
create policy friendships_read on public.friendships for select
  using ((select auth.uid()) in (requester, addressee) or public.has_staff_role());
revoke all on public.friendships from anon;
revoke insert, update, delete on public.friendships from authenticated;

create or replace function public.friend_ids(target_user uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(case when f.requester = target_user then f.addressee else f.requester end), '{}')
  from public.friendships f
  where f.status = 'accepted' and target_user in (f.requester, f.addressee);
$$;
revoke execute on function public.friend_ids(uuid) from public, anon, authenticated;

/** The signed-in player's friends and requests, with just enough to show them. */
create or replace function public.my_friends()
returns table (user_id uuid, handle text, display_name text, home_club text, state text, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.id, o.handle::text, o.display_name, hc.name,
         case when f.status = 'accepted' then 'friend'
              when f.requester = auth.uid() then 'outgoing' else 'incoming' end,
         coalesce(f.accepted_at, f.created_at)
  from public.friendships f
  join public.profiles o on o.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  left join public.clubs hc on hc.id = o.home_club_id
  where auth.uid() in (f.requester, f.addressee)
  order by f.status = 'pending' and f.addressee = auth.uid() desc, coalesce(f.accepted_at, f.created_at) desc;
$$;
revoke execute on function public.my_friends() from public, anon;
grant execute on function public.my_friends() to authenticated;

/**
 * Ask a player to be friends, by username. If they already asked you, you become friends.
 * Returns sent, accepted, already_friends, already_sent, not_found, self, too_many or held.
 */
create or replace function public.send_friend_request(target_handle text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  other uuid;
  existing public.friendships;
  cap integer := public.setting_int('friends.max', 300);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then return 'held'; end if;
  select id into other from public.profiles
   where handle = ltrim(btrim(target_handle), '@')::extensions.citext and public_hidden_at is null;
  if other is null then return 'not_found'; end if;
  if other = uid then return 'self'; end if;
  select * into existing from public.friendships
   where (requester = uid and addressee = other) or (requester = other and addressee = uid);
  if found then
    if existing.status = 'accepted' then return 'already_friends'; end if;
    if existing.requester = uid then return 'already_sent'; end if;
    update public.friendships set status = 'accepted', accepted_at = now()
     where requester = other and addressee = uid;
    perform public.refresh_quest_progress(uid);
    perform public.refresh_quest_progress(other);
    return 'accepted';
  end if;
  if (select count(*) from public.friendships where uid in (requester, addressee)) >= cap
     or (select count(*) from public.friendships where requester = uid and created_at > now() - interval '1 hour') >= 30 then
    return 'too_many';
  end if;
  insert into public.friendships (requester, addressee) values (uid, other);
  return 'sent';
end $$;
revoke execute on function public.send_friend_request(text) from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;

/** Accept or decline a request someone sent you. */
create or replace function public.respond_friend_request(other uuid, accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if accept then
    update public.friendships set status = 'accepted', accepted_at = now()
     where requester = other and addressee = uid and status = 'pending';
    if not found then return 'not_found'; end if;
    perform public.refresh_quest_progress(uid);
    perform public.refresh_quest_progress(other);
    return 'accepted';
  end if;
  delete from public.friendships where requester = other and addressee = uid and status = 'pending';
  return case when found then 'declined' else 'not_found' end;
end $$;
revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;

/** Unfriend, or cancel a request you sent. Finished quests stay finished. */
create or replace function public.remove_friend(other uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.friendships
  where (requester = auth.uid() and addressee = other) or (requester = other and addressee = auth.uid());
$$;
revoke execute on function public.remove_friend(uuid) from public, anon;
grant execute on function public.remove_friend(uuid) to authenticated;

/**
 * A new player who arrived through a friend's invite link: records who invited them and makes
 * them friends. Only works in the first 7 days after joining, once. Returns the inviter's handle.
 */
create or replace function public.accept_invite(code text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  inviter public.profiles;
  me public.profiles;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into me from public.profiles where id = uid;
  select p.* into inviter from public.profiles p
    join public.invite_codes ic on ic.user_id = p.id
   where ic.code = lower(btrim(accept_invite.code));
  if inviter.id is null or inviter.id = uid then return null; end if;
  if me.invited_by is null and me.created_at > now() - interval '7 days' then
    perform set_config('padelhunt.trusted', 'on', true);
    update public.profiles set invited_by = inviter.id where id = uid;
    perform set_config('padelhunt.trusted', 'off', true);
  end if;
  if exists (select 1 from public.friendships
             where (requester = uid and addressee = inviter.id) or (requester = inviter.id and addressee = uid)) then
    update public.friendships set status = 'accepted', accepted_at = coalesce(accepted_at, now())
     where (requester = uid and addressee = inviter.id) or (requester = inviter.id and addressee = uid);
  else
    insert into public.friendships (requester, addressee, status, accepted_at)
    values (inviter.id, uid, 'accepted', now());
  end if;
  return inviter.handle::text;
end $$;
revoke execute on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Quest rules
-- ---------------------------------------------------------------------------
/** Basic shape check for a quest rule. The admin form checks the details. */
create or replace function public.quest_rule_ok(r jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(r) = 'object'
    and coalesce(r ->> 'count', 'clubs') in
        ('clubs', 'visits', 'days', 'counties', 'groups', 'streak', 'complete_areas', 'meetups', 'invites', 'swaps')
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
    and (r #>> '{club,friend_scanned}' is null or r #>> '{club,friend_scanned}' in ('any', 'before'));
$$;

alter table public.quests
  add column rule jsonb not null default '{"count":"clubs"}' check (public.quest_rule_ok(rule)),
  add column coins integer check (coins is null or coins between 0 and 100000),
  add column category text check (category is null or char_length(category) <= 40);
comment on column public.quests.rule is
  'What counts towards the quest. See src/lib/quest-rules.ts for every option.';

-- Old quest types become rules.
update public.quests set rule = case kind
  when 'total_clubs' then '{"count":"clubs"}'::jsonb
  when 'counties' then '{"count":"counties"}'::jsonb
  when 'clubs' then '{"count":"clubs","club":{"quest_list":true}}'::jsonb
  when 'area' then jsonb_build_object('count', 'clubs', 'club', jsonb_build_object('area_id', area_id))
end;

alter table public.quest_progress add column goal integer;

-- The engine and views below replace everything that used kind and area_id.
drop view public.my_quests;
drop view public.club_map_pins;
drop function public.quest_progress_for(uuid, public.quests);
alter table public.quests drop column kind, drop column area_id;
drop type public.quest_kind;

-- Coins can be a quest reward too.
alter table public.coin_events add column quest_id bigint references public.quests (id) on delete set null;
alter table public.coin_events drop constraint coin_events_reason_check;
alter table public.coin_events add constraint coin_events_reason_check
  check (reason in ('level_up', 'spend', 'adjustment', 'quest'));
create unique index coin_events_quest_idx on public.coin_events (user_id, quest_id) where reason = 'quest';

create type public.quest_context as (
  home_point extensions.geography,
  home_area bigint,
  home_county bigint,
  home_club bigint,
  friends uuid[]
);

/** Where a player calls home, and who their friends are, for quest rules. */
create or replace function public.quest_context_for(target_user uuid)
returns public.quest_context language plpgsql stable security definer set search_path = '' as $$
declare
  ctx public.quest_context;
  area_kind public.area_kind;
begin
  select p.home_club_id, p.home_area_id into ctx.home_club, ctx.home_area
  from public.profiles p where p.id = target_user;
  select a.kind into area_kind from public.areas a where a.id = ctx.home_area;
  if area_kind = 'county' then ctx.home_county := ctx.home_area; end if;
  if ctx.home_county is null and ctx.home_club is not null then
    select ca.area_id into ctx.home_county from public.club_areas ca
    join public.areas a on a.id = ca.area_id and a.kind = 'county'
    where ca.club_id = ctx.home_club limit 1;
  end if;
  if ctx.home_county is null and ctx.home_area is not null then
    -- A home town: the county most of its clubs are in.
    select ca2.area_id into ctx.home_county
    from public.club_areas ca join public.club_areas ca2 on ca2.club_id = ca.club_id
    join public.areas a on a.id = ca2.area_id and a.kind = 'county'
    where ca.area_id = ctx.home_area
    group by ca2.area_id order by count(*) desc limit 1;
  end if;
  select c.location into ctx.home_point from public.clubs c where c.id = ctx.home_club;
  if ctx.home_point is null and ctx.home_area is not null then
    select coalesce(a.centre,
                    (select extensions.st_centroid(extensions.st_collect(c.location::extensions.geometry))::extensions.geography
                     from public.club_areas ca join public.clubs c on c.id = ca.club_id
                     where ca.area_id = ctx.home_area))
      into ctx.home_point from public.areas a where a.id = ctx.home_area;
  end if;
  ctx.friends := public.friend_ids(target_user);
  return ctx;
end $$;
revoke execute on function public.quest_context_for(uuid) from public, anon, authenticated;

/**
 * Does a club pass a quest's club filters? for_target skips the filters that depend on a player's
 * own scans (badge tier, friend scanned it first, first scanners), for counting "every club" goals.
 */
create or replace function public.quest_club_ok(
  c public.clubs, r jsonb, ctx public.quest_context, target_user uuid, quest bigint,
  my_first timestamptz, for_target boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select (
    (coalesce(jsonb_array_length(r -> 'tags_all'), 0) = 0 or to_jsonb(public.club_tags(c)) @> (r -> 'tags_all'))
    and (coalesce(jsonb_array_length(r -> 'tags_any'), 0) = 0
         or exists (select 1 from jsonb_array_elements_text(r -> 'tags_any') t(v) where t.v = any (public.club_tags(c))))
    and (coalesce(jsonb_array_length(r -> 'tags_none'), 0) = 0
         or not exists (select 1 from jsonb_array_elements_text(r -> 'tags_none') t(v) where t.v = any (public.club_tags(c))))
    and (r ->> 'area_id' is null
         or exists (select 1 from public.club_areas ca where ca.club_id = c.id and ca.area_id = (r ->> 'area_id')::bigint))
    and (r ->> 'home' is null or case r ->> 'home'
          when 'area' then exists (select 1 from public.club_areas ca where ca.club_id = c.id and ca.area_id = ctx.home_area)
          when 'county' then exists (select 1 from public.club_areas ca where ca.club_id = c.id and ca.area_id = ctx.home_county)
          when 'neighbours' then exists (select 1 from public.club_areas ca
                                         join public.area_neighbours n on n.neighbour_id = ca.area_id
                                         where ca.club_id = c.id and n.area_id = ctx.home_county)
          when 'club' then c.id = ctx.home_club
          when 'friend_home_club' then exists (select 1 from public.profiles p
                                               where p.id = any (ctx.friends) and p.home_club_id = c.id)
          else false end)
    and (not coalesce((r ->> 'quest_list')::boolean, false)
         or exists (select 1 from public.quest_clubs qc where qc.quest_id = quest and qc.club_id = c.id))
    and (r ->> 'min_courts' is null
         or coalesce(c.indoor_courts, 0) + coalesce(c.outdoor_courts, 0) >= (r ->> 'min_courts')::int)
    and (r ->> 'max_coast_miles' is null or c.coast_miles <= (r ->> 'max_coast_miles')::numeric)
    and (r ->> 'min_miles_from_home' is null
         or extensions.st_distance(c.location, ctx.home_point) >= (r ->> 'min_miles_from_home')::numeric * 1609.344)
    and (r ->> 'max_miles_from_home' is null
         or extensions.st_distance(c.location, ctx.home_point) <= (r ->> 'max_miles_from_home')::numeric * 1609.344)
    and (for_target or r ->> 'badge' is null
         or (select count(*) from public.scans s where s.user_id = target_user and s.club_id = c.id and not s.flagged)
            >= public.club_badge_visits(r ->> 'badge'))
    and (for_target or r ->> 'friend_scanned' is null
         or exists (select 1 from public.scans f
                    where f.user_id = any (ctx.friends) and f.club_id = c.id and not f.flagged
                      and (r ->> 'friend_scanned' = 'any' or f.scanned_at < my_first)))
    and (for_target or r ->> 'first_scanners' is null
         or (select count(distinct s.user_id) from public.scans s
             where s.club_id = c.id and not s.flagged and s.scanned_at < my_first) < (r ->> 'first_scanners')::int)
  ) is true;
$$;
revoke execute on function public.quest_club_ok(public.clubs, jsonb, public.quest_context, uuid, bigint, timestamptz, boolean)
  from public, anon, authenticated;

/** Does a scan pass a quest's time and date filters? Times are UK time. */
create or replace function public.quest_scan_ok(
  local_at timestamp, at timestamptz, first_at timestamptz, partner_since timestamptz, r jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select (
    (r ->> 'from_time' is null or r ->> 'to_time' is null or
     case when (r ->> 'from_time')::time <= (r ->> 'to_time')::time
          then local_at::time >= (r ->> 'from_time')::time and local_at::time < (r ->> 'to_time')::time
          else local_at::time >= (r ->> 'from_time')::time or local_at::time < (r ->> 'to_time')::time end)
    and (coalesce(jsonb_array_length(r -> 'weekdays'), 0) = 0
         or (r -> 'weekdays') @> to_jsonb(extract(isodow from local_at)::int))
    and (r ->> 'month' is null or extract(month from local_at) = (r ->> 'month')::int)
    and (r ->> 'from_day' is null or extract(day from local_at) >= (r ->> 'from_day')::int)
    and (r ->> 'to_day' is null or extract(day from local_at) <= (r ->> 'to_day')::int)
    and (not coalesce((r ->> 'new_club_only')::boolean, false) or at = first_at)
    and (r ->> 'joined_within_days' is null
         or (partner_since is not null and at >= partner_since
             and at < partner_since + make_interval(days => (r ->> 'joined_within_days')::int)))
  ) is true;
$$;

/** A player's scans that count for a quest, each with the period it falls in (for "in one day" quests). */
create or replace function public.quest_matches(target_user uuid, q public.quests, ctx public.quest_context)
returns table (scan_id bigint, club_id bigint, scanned_at timestamptz, scan_day date, bucket date)
language sql stable security definer set search_path = '' as $$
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
    and public.quest_club_ok(c, coalesce(q.rule -> 'club', '{}'), ctx, target_user, q.id, m.first_at, false);
$$;
revoke execute on function public.quest_matches(uuid, public.quests, public.quest_context) from public, anon, authenticated;

/**
 * The number a player needs to reach. For "every club" goals it is the partner clubs matching the
 * rule right now; null when there aren't enough of them (min_all) to make it fair.
 */
create or replace function public.quest_goal_for(target_user uuid, q public.quests, ctx public.quest_context)
returns integer language sql stable security definer set search_path = '' as $$
  select case when coalesce(q.rule ->> 'goal', 'target') <> 'all' then q.target
         else (select case when count(*) >= greatest(coalesce((q.rule ->> 'min_all')::int, 1), 1) then count(*)::int end
               from public.clubs c
               where c.partner_status = 'active' and public.club_is_listed(c.status)
                 and public.quest_club_ok(c, coalesce(q.rule -> 'club', '{}'), ctx, target_user, q.id, null, true)) end;
$$;
revoke execute on function public.quest_goal_for(uuid, public.quests, public.quest_context) from public, anon, authenticated;

/** How far a player is through one quest. */
create or replace function public.quest_progress_for(target_user uuid, q public.quests, ctx public.quest_context)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  r jsonb := q.rule;
  res integer;
begin
  case coalesce(r ->> 'count', 'clubs')
  when 'clubs' then
    select max(n) into res from (select count(distinct m.club_id) n from public.quest_matches(target_user, q, ctx) m
                                 where m.bucket is not null group by m.bucket) x;
  when 'visits' then
    select max(n) into res from (select count(*) n from public.quest_matches(target_user, q, ctx) m
                                 where m.bucket is not null group by m.bucket) x;
  when 'days' then
    select max(n) into res from (select count(distinct m.scan_day) n from public.quest_matches(target_user, q, ctx) m
                                 where m.bucket is not null group by m.bucket) x;
  when 'counties' then
    select max(n) into res from (
      select count(distinct ca.area_id) n from public.quest_matches(target_user, q, ctx) m
      join public.club_areas ca on ca.club_id = m.club_id
      join public.areas a on a.id = ca.area_id and a.kind = 'county'
      where m.bucket is not null group by m.bucket) x;
  when 'groups' then
    -- Each group is a list of tags; a scanned club with any of them ticks the group off.
    select max(n) into res from (
      select count(distinct g.ord) n
      from public.quest_matches(target_user, q, ctx) m
      join public.clubs c on c.id = m.club_id
      cross join lateral jsonb_array_elements(coalesce(r -> 'groups', '[]')) with ordinality g(tags, ord)
      where m.bucket is not null
        and exists (select 1 from jsonb_array_elements_text(g.tags) t(v) where t.v = any (public.club_tags(c)))
      group by m.bucket) x;
  when 'streak' then
    -- Longest run of back-to-back days, weeks or months with a counting scan (optionally at one club).
    select max(n) into res from (
      select count(*) n from (
        select k, idx, idx - row_number() over (partition by k order by idx) as grp
        from (select distinct
                     case when coalesce((r ->> 'streak_same_club')::boolean, false) then m.club_id else 0 end as k,
                     case coalesce(r ->> 'streak_unit', 'day')
                       when 'week' then (date_trunc('week', m.scan_day)::date - date '2000-01-03') / 7
                       when 'month' then extract(year from m.scan_day)::int * 12 + extract(month from m.scan_day)::int
                       else m.scan_day - date '2000-01-01' end as idx
              from public.quest_matches(target_user, q, ctx) m) u
      ) runs group by k, grp) x;
  when 'complete_areas' then
    select count(*) into res from (
      select ca.area_id, count(*) as total,
             count(*) filter (where c.id in (select m.club_id from public.quest_matches(target_user, q, ctx) m)) as done
      from public.areas a
      join public.club_areas ca on ca.area_id = a.id
      join public.clubs c on c.id = ca.club_id
      where a.kind = coalesce(r ->> 'area_kind', 'county')::public.area_kind
        and c.partner_status = 'active' and public.club_is_listed(c.status)
        and public.quest_club_ok(c, coalesce(r -> 'club', '{}'), ctx, target_user, q.id, null, true)
      group by ca.area_id) x
    where total >= greatest(coalesce((r ->> 'min_all')::int, 1), 1) and done >= total;
  when 'meetups' then
    -- Scans where enough friends scanned the same club within the time limit (or the same day).
    select count(*) into res from public.quest_matches(target_user, q, ctx) m
    where (select count(distinct f.user_id) from public.scans f
           where f.user_id = any (ctx.friends) and not f.flagged and f.club_id = m.club_id
             and case when r ->> 'meet_minutes' is null then f.scan_day = m.scan_day
                      else abs(extract(epoch from f.scanned_at - m.scanned_at)) <= (r ->> 'meet_minutes')::int * 60 end)
          >= greatest(coalesce((r ->> 'meet_friends')::int, 1), 1);
  when 'invites' then
    select count(*) into res from public.profiles p
    where p.invited_by = target_user
      and exists (select 1 from public.scans s where s.user_id = p.id and not s.flagged);
  when 'swaps' then
    -- You scan a friend's home club and they scan yours in the same month.
    select count(*) into res from public.profiles fp
    where fp.id = any (ctx.friends) and fp.home_club_id is not null and ctx.home_club is not null
      and exists (select 1 from public.scans a join public.scans b
                    on date_trunc('month', a.scan_day) = date_trunc('month', b.scan_day)
                  where a.user_id = target_user and a.club_id = fp.home_club_id and not a.flagged
                    and b.user_id = fp.id and b.club_id = ctx.home_club and not b.flagged);
  else
    res := 0;
  end case;
  return coalesce(res, 0);
end $$;
revoke execute on function public.quest_progress_for(uuid, public.quests, public.quest_context) from public, anon, authenticated;

/**
 * Recalculates a player's live quests. Finished quests stay finished. A quest whose rule can't be
 * worked out is skipped (and logged) rather than stopping the scan.
 */
create or replace function public.refresh_quest_progress(target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q public.quests;
  ctx public.quest_context := public.quest_context_for(target_user);
  p integer;
  goal integer;
  was_done boolean;
begin
  for q in select * from public.quests where public.quest_is_live(quests) and not pro_only loop
    select completed_at is not null into was_done from public.quest_progress
     where user_id = target_user and quest_id = q.id;
    if coalesce(was_done, false) then continue; end if;
    begin
      p := public.quest_progress_for(target_user, q, ctx);
      goal := public.quest_goal_for(target_user, q, ctx);
    exception when others then
      raise warning 'Quest % (%) could not be worked out: %', q.id, q.slug, sqlerrm;
      continue;
    end;
    if p = 0 and was_done is null then continue; end if;   -- no row until the player starts
    insert into public.quest_progress (user_id, quest_id, progress, goal, completed_at)
    values (target_user, q.id, least(p, coalesce(goal, p)), goal, case when p >= goal then now() end)
    on conflict (user_id, quest_id) do update
      set progress = excluded.progress, goal = excluded.goal, completed_at = excluded.completed_at, updated_at = now();
    if p >= goal then
      if q.badge_id is not null then
        insert into public.user_badges (user_id, badge_id, quest_id) values (target_user, q.badge_id, q.id)
        on conflict do nothing;
      end if;
      perform public.give_quest_reward(target_user, q);
    end if;
  end loop;
  perform public.sync_player_progress(target_user);
end $$;
revoke execute on function public.refresh_quest_progress(uuid) from public, anon, authenticated;

/** A scan can finish quests for the scanner, their friends (squad quests) and whoever invited them. */
create or replace function public.scans_refresh_quests()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  f uuid;
  inviter uuid;
begin
  perform public.refresh_quest_progress(new.user_id);
  foreach f in array public.friend_ids(new.user_id) loop
    perform public.refresh_quest_progress(f);
  end loop;
  select invited_by into inviter from public.profiles where id = new.user_id;
  if inviter is not null and not inviter = any (public.friend_ids(new.user_id)) then
    perform public.refresh_quest_progress(inviter);
  end if;
  return null;
end $$;

-- A new home club or home town can finish home quests straight away.
create or replace function public.profiles_refresh_quests()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.refresh_quest_progress(new.id);
  return null;
end $$;
create trigger profiles_refresh_quests after update of home_club_id, home_area_id on public.profiles
  for each row when (new.home_club_id is distinct from old.home_club_id or new.home_area_id is distinct from old.home_area_id)
  execute function public.profiles_refresh_quests();

/** XP and coins from scans, finished quests and levels. Safe to run any number of times. */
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

  insert into public.coin_events (user_id, amount, reason, quest_id)
  select target_user, q.coins, 'quest', q.id
  from public.quest_progress qp join public.quests q on q.id = qp.quest_id
  where qp.user_id = target_user and qp.completed_at is not null and coalesce(q.coins, 0) > 0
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

/** For the Quest Builder: how many partner clubs pass a rule's club filters right now (ignoring home and friends). */
create or replace function public.quest_rule_club_count(rule jsonb)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  n integer;
  ctx public.quest_context;
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can check quests' using errcode = '42501';
  end if;
  if not public.quest_rule_ok(rule) then return null; end if;
  select count(*) into n from public.clubs c
  where c.partner_status = 'active' and public.club_is_listed(c.status)
    and public.quest_club_ok(c, coalesce(rule -> 'club', '{}') - 'home' - 'min_miles_from_home' - 'max_miles_from_home'
                                - 'quest_list', ctx, null, null, null, true);
  return n;
end $$;
revoke execute on function public.quest_rule_club_count(jsonb) from public, anon;
grant execute on function public.quest_rule_club_count(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Player-facing views
-- ---------------------------------------------------------------------------
/** Live quests with the signed-in player's progress. goal is null for "every club" quests not started yet. */
create view public.my_quests with (security_invoker = true) as
select q.id, q.slug, q.title, q.description, q.rule, q.category, q.cadence, q.target,
       case when coalesce(q.rule ->> 'goal', 'target') = 'all' then qp.goal else coalesce(qp.goal, q.target) end as goal,
       q.starts_at, q.ends_at, q.sort_order, q.pro_only,
       b.name as badge_name, b.tier as badge_tier, r.title as reward_title,
       coalesce(qp.progress, 0) as progress, qp.completed_at, qp.reward_result,
       public.quest_xp(q) as xp, coalesce(q.coins, 0) as coins
from public.quests q
left join public.badges b on b.id = q.badge_id
left join public.rewards r on r.id = q.reward_id
left join public.quest_progress qp on qp.quest_id = q.id and qp.user_id = (select auth.uid())
where q.published and (q.starts_at is null or q.starts_at <= now());

create view public.club_map_pins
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
      and ((coalesce((q.rule #>> '{club,quest_list}')::boolean, false)
            and exists (select 1 from public.quest_clubs qc where qc.quest_id = q.id and qc.club_id = c.id))
        or (q.rule #>> '{club,area_id}' is not null
            and exists (select 1 from public.club_areas ca
                        where ca.area_id = (q.rule #>> '{club,area_id}')::bigint and ca.club_id = c.id)))
  ) as in_quest,
  coalesce(rs.live_count, 0) as review_count,
  case when rs.live_count >= coalesce((select (s.value #>> '{}')::integer from public.settings s
                                        where s.key = 'reviews.min_live' and s.is_public), 5)
       then rs.average end as player_score
from public.clubs c
left join public.club_review_stats rs on rs.club_id = c.id
where public.club_is_listed(c.status);

-- ---------------------------------------------------------------------------
-- Starter content: milestones, Chappers Quest, city/county drafts (unchanged, now as rules)
-- ---------------------------------------------------------------------------
create or replace function public.create_starter_quests(min_partners integer default 3)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m record;
  chappers_id bigint;
  made integer := 0;
  areas_made integer := 0;
  a record;
begin
  if not (public.has_staff_role(array['editor']::public.staff_role[])
          or (session_user = 'postgres' and auth.uid() is null)) then
    raise exception 'Only editors can create quests' using errcode = '42501';
  end if;

  for m in select * from (values
      ('first-club', 'First Blood', 'Collect your first club.', 'bronze', '{"count":"clubs"}', 1, 10),
      ('clubs-5', 'Getting Around', 'Collect 5 clubs.', 'bronze', '{"count":"clubs"}', 5, 11),
      ('clubs-10', 'Double Digits', 'Scan 10 different clubs.', 'silver', '{"count":"clubs"}', 10, 12),
      ('clubs-25', 'Quarter Century', 'Scan 25 different clubs.', 'silver', '{"count":"clubs"}', 25, 13),
      ('clubs-50', 'Ultimate Hunter', 'Scan 50 different clubs.', 'gold', '{"count":"clubs"}', 50, 14),
      ('counties-3', 'Three Counties', 'Collect clubs in 3 counties.', 'bronze', '{"count":"counties"}', 3, 20),
      ('counties-10', 'County Hopper', 'Scan clubs in 10 different counties.', 'gold', '{"count":"counties"}', 10, 21)
    ) as t(slug, name, description, tier, rule, target, sort) loop
    insert into public.badges (slug, name, description, tier)
    values (m.slug, m.name, m.description, m.tier::public.badge_tier) on conflict (slug) do nothing;
    insert into public.quests (slug, title, description, rule, cadence, target, published, badge_id, sort_order, category)
    values (m.slug, m.name, m.description, m.rule::jsonb, 'achievement', m.target, true,
            (select id from public.badges where slug = m.slug), m.sort, 'Collector''s Corner')
    on conflict (slug) do nothing;
    if found then made := made + 1; end if;
  end loop;

  insert into public.badges (slug, name, description, tier)
  values ('chappers-quest', 'Chappers Quest', 'Collected every club on the Chappers tour.', 'gold')
  on conflict (slug) do nothing;
  insert into public.quests (slug, title, description, rule, cadence, target, published, badge_id, sort_order)
  values ('chappers-quest', 'Chappers Quest', 'Follow the tour: collect the clubs Chappers has visited.',
          '{"count":"clubs","club":{"quest_list":true}}', 'permanent', 1, false,
          (select id from public.badges where slug = 'chappers-quest'), 1)
  on conflict (slug) do nothing;
  select id into chappers_id from public.quests where slug = 'chappers-quest';
  insert into public.quest_clubs (quest_id, club_id)
  select chappers_id, id from public.clubs where on_chappers_tour and public.club_is_listed(status)
  on conflict do nothing;
  update public.quests set target = greatest(1, (select count(*) from public.quest_clubs where quest_id = chappers_id))
   where id = chappers_id;

  for a in
    select ar.id, ar.kind, ar.name, ar.slug, count(*)::int as partners
    from public.areas ar
    join public.club_areas ca on ca.area_id = ar.id
    join public.clubs c on c.id = ca.club_id and c.partner_status = 'active' and public.club_is_listed(c.status)
    where ar.kind in ('city', 'county')
    group by ar.id
    having count(*) >= min_partners
  loop
    insert into public.quests (slug, title, description, rule, cadence, target, published, sort_order, category)
    values ('hunt-' || a.slug, 'Conquer ' || a.name,
            'Collect ' || least(a.partners, 10) || ' partner clubs in ' || a.name || '.',
            jsonb_build_object('count', 'clubs', 'club', jsonb_build_object('area_id', a.id)),
            'permanent', least(a.partners, 10), false, case when a.kind = 'city' then 30 else 40 end, 'Local hunts')
    on conflict (slug) do nothing;
    if found then areas_made := areas_made + 1; end if;
  end loop;

  return jsonb_build_object('milestones', made, 'area_quests', areas_made,
                            'chappers_clubs', (select count(*) from public.quest_clubs where quest_id = chappers_id),
                            'base_quests', public.create_base_quests());
end $$;
revoke execute on function public.create_starter_quests(integer) from public, anon;
grant execute on function public.create_starter_quests(integer) to authenticated;

/**
 * Sam's 57 approved base quests (3 Dec 2026). Adds any that are missing; never changes an
 * existing quest, so admin edits are kept. Quests that need club facts we don't hold yet start
 * as drafts (unpublished).
 */
create or replace function public.create_base_quests()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  m record;
  made integer := 0;
begin
  if not (public.has_staff_role(array['editor']::public.staff_role[])
          or (session_user = 'postgres' and auth.uid() is null)) then
    raise exception 'Only editors can create quests' using errcode = '42501';
  end if;
  for m in select * from (values
    -- slug, title, description, category, rule, target, xp, published, sort, cadence
    ('county-champion', 'County Champion', 'Get a Gold badge at every partner club in your home county.', 'Hunter Classics',
     '{"count":"clubs","goal":"all","min_all":2,"club":{"home":"county","badge":"gold"}}', 1, 1000, true, 100, 'permanent'),
    ('traveller', 'Traveller', 'Scan a club over 100 miles from your home club.', 'Hunter Classics',
     '{"count":"clubs","club":{"min_miles_from_home":100}}', 1, 500, true, 101, 'permanent'),
    ('farming-clubs', 'Farming Clubs', 'Scan 3 clubs on a farm.', 'Hunter Classics',
     '{"count":"clubs","club":{"tags_any":["farm"]}}', 3, 500, false, 102, 'permanent'),
    ('night-owl', 'Night Owl', 'Scan two clubs between 8pm and 5am.', 'Hunter Classics',
     '{"count":"clubs","scan":{"from_time":"20:00","to_time":"05:00"}}', 2, 250, true, 103, 'permanent'),
    ('ooo-friends', 'Ooo Friends', 'Scan 3 clubs that a friend has scanned too.', 'Hunter Classics',
     '{"count":"clubs","club":{"friend_scanned":"any"}}', 3, 500, true, 104, 'permanent'),
    ('coast-to-coast', 'Coast to Coast', 'Scan a club on the west coast and one on the east coast.', 'Hunter Classics',
     '{"count":"groups","groups":[["west-coast"],["east-coast"]]}', 2, 750, false, 105, 'permanent'),
    ('outdoorsy', 'Outdoorsy', 'Scan 4 clubs with outdoor courts.', 'Hunter Classics',
     '{"count":"clubs","club":{"tags_any":["outdoor"]}}', 4, 500, true, 106, 'permanent'),
    ('single-pringle', 'Single Pringle', 'Scan 5 clubs with singles courts.', 'Hunter Classics',
     '{"count":"clubs","club":{"tags_any":["singles"]}}', 5, 500, false, 107, 'permanent'),
    ('padel-and-scran', 'Padel & Scran', 'Scan 3 clubs that serve food.', 'Hunter Classics',
     '{"count":"clubs","club":{"tags_any":["restaurant","cafe"]}}', 3, 500, false, 108, 'permanent'),

    ('early-doors', 'Early Doors', 'Scan a club before 7am.', 'Clock Watchers',
     '{"count":"clubs","scan":{"from_time":"00:00","to_time":"07:00"}}', 1, 250, true, 200, 'permanent'),
    ('lunch-break-legend', 'Lunch Break Legend', 'Scan 3 different clubs between 12pm and 2pm on weekdays.', 'Clock Watchers',
     '{"count":"clubs","scan":{"from_time":"12:00","to_time":"14:00","weekdays":[1,2,3,4,5]}}', 3, 500, true, 201, 'permanent'),
    ('double-header', 'Double Header', 'Scan 2 different clubs on the same day.', 'Clock Watchers',
     '{"count":"clubs","per":"day"}', 2, 250, true, 202, 'permanent'),
    ('hat-trick-hero', 'Hat-Trick Hero', 'Scan 3 different clubs on the same day.', 'Clock Watchers',
     '{"count":"clubs","per":"day"}', 3, 500, true, 203, 'permanent'),
    ('weekend-warrior', 'Weekend Warrior', 'Scan a club on the Saturday and the Sunday of the same weekend.', 'Clock Watchers',
     '{"count":"days","per":"weekend"}', 2, 250, true, 204, 'permanent'),
    ('week-long-wonder', 'Week-Long Wonder', 'Scan a club every day for 7 days in a row.', 'Clock Watchers',
     '{"count":"streak","streak_unit":"day"}', 7, 750, true, 205, 'permanent'),
    ('same-time-next-week', 'Same Time Next Week', 'Scan the same club 4 weeks in a row.', 'Clock Watchers',
     '{"count":"streak","streak_unit":"week","streak_same_club":true}', 4, 500, true, 206, 'permanent'),
    ('new-year-new-club', 'New Year, New Club', 'Scan a club you''ve never scanned before in the first week of January.', 'Clock Watchers',
     '{"count":"clubs","scan":{"month":1,"from_day":1,"to_day":7,"new_club_only":true}}', 1, 250, true, 207, 'permanent'),
    ('twelve-months-strong', 'Twelve Months Strong', 'Scan at least one club every month for a whole year.', 'Clock Watchers',
     '{"count":"streak","streak_unit":"month"}', 12, 1000, true, 208, 'permanent'),

    ('four-nations', 'Four Nations', 'Scan a club in England, Scotland, Wales and Northern Ireland.', 'On the Road',
     '{"count":"groups","groups":[["england"],["scotland"],["wales"],["northern-ireland"]]}', 4, 1000, true, 300, 'permanent'),
    ('border-hopper', 'Border Hopper', 'Scan clubs in 2 different UK nations on the same day.', 'On the Road',
     '{"count":"groups","per":"day","groups":[["england"],["scotland"],["wales"],["northern-ireland"]]}', 2, 750, true, 301, 'permanent'),
    ('long-haul', 'Long Haul', 'Scan a club over 250 miles from your home club.', 'On the Road',
     '{"count":"clubs","club":{"min_miles_from_home":250}}', 1, 750, true, 302, 'permanent'),
    ('half-the-map', 'Half the Map', 'Scan clubs in 25 different counties.', 'On the Road',
     '{"count":"counties"}', 25, 1000, true, 303, 'permanent'),
    ('beside-the-seaside', 'Beside the Seaside', 'Scan 3 clubs within 5 miles of the coast.', 'On the Road',
     '{"count":"clubs","club":{"max_coast_miles":5}}', 3, 500, false, 304, 'permanent'),
    ('capital-gains', 'Capital Gains', 'Scan 5 clubs inside the M25.', 'On the Road',
     '{"count":"clubs","club":{"tags_any":["inside-m25"]}}', 5, 500, false, 305, 'permanent'),
    ('island-life', 'Island Life', 'Scan a club on a UK island.', 'On the Road',
     '{"count":"clubs","club":{"tags_any":["island"]}}', 1, 500, false, 306, 'permanent'),

    ('home-sweet-home', 'Home Sweet Home', 'Scan your home club 10 times.', 'Home Turf',
     '{"count":"visits","club":{"home":"club"}}', 10, 500, true, 400, 'permanent'),
    ('loyal-legend', 'Loyal Legend', 'Get a Gold badge at your home club.', 'Home Turf',
     '{"count":"clubs","club":{"home":"club","badge":"gold"}}', 1, 750, true, 401, 'permanent'),
    ('local-hero', 'Local Hero', 'Scan every partner club within 10 miles of your home club.', 'Home Turf',
     '{"count":"clubs","goal":"all","min_all":2,"club":{"max_miles_from_home":10}}', 1, 750, true, 402, 'permanent'),
    ('over-the-fence', 'Over the Fence', 'Scan 3 clubs in counties that border yours.', 'Home Turf',
     '{"count":"clubs","club":{"home":"neighbours"}}', 3, 500, false, 403, 'permanent'),
    ('town-takeover', 'Town Takeover', 'Get a badge at every partner club in your home town or city.', 'Home Turf',
     '{"count":"clubs","goal":"all","min_all":2,"club":{"home":"area"}}', 1, 750, true, 404, 'permanent'),

    ('roof-over-your-head', 'Roof Over Your Head', 'Scan 5 indoor clubs.', 'Club Crawl',
     '{"count":"clubs","club":{"tags_any":["indoor"]}}', 5, 500, true, 500, 'permanent'),
    ('rain-or-shine', 'Rain or Shine', 'Scan an indoor club and an outdoor club on the same day.', 'Club Crawl',
     '{"count":"groups","per":"day","groups":[["indoor"],["outdoor"]]}', 2, 250, true, 501, 'permanent'),
    ('big-venue-energy', 'Big Venue Energy', 'Scan 3 clubs with 8 or more courts.', 'Club Crawl',
     '{"count":"clubs","club":{"min_courts":8}}', 3, 500, true, 502, 'permanent'),
    ('glass-act', 'Glass Act', 'Scan 3 clubs with panoramic courts.', 'Club Crawl',
     '{"count":"clubs","club":{"tags_any":["panoramic"]}}', 3, 500, false, 503, 'permanent'),
    ('pint-and-padel', 'Pint & Padel', 'Scan 3 clubs with a bar.', 'Club Crawl',
     '{"count":"clubs","club":{"tags_any":["bar"]}}', 3, 500, false, 504, 'permanent'),
    ('brew-crew', 'Brew Crew', 'Scan 3 clubs with a café.', 'Club Crawl',
     '{"count":"clubs","club":{"tags_any":["cafe"]}}', 3, 500, false, 505, 'permanent'),
    ('racket-switch', 'Racket Switch', 'Scan 3 padel clubs inside tennis clubs.', 'Club Crawl',
     '{"count":"clubs","club":{"tags_any":["tennis-club"]}}', 3, 500, false, 506, 'permanent'),
    ('gym-bunny', 'Gym Bunny', 'Scan 3 clubs inside a gym or leisure centre.', 'Club Crawl',
     '{"count":"clubs","club":{"tags_any":["leisure-centre"]}}', 3, 500, false, 507, 'permanent'),
    ('pick-n-mix', 'Pick ''n'' Mix', 'Scan an indoor, an outdoor, a singles-court, a farm and a food-serving club.', 'Club Crawl',
     '{"count":"groups","groups":[["indoor"],["outdoor"],["singles"],["farm"],["restaurant","cafe"]]}', 5, 1000, false, 508, 'permanent'),
    ('fresh-paint', 'Fresh Paint', 'Scan a club within 30 days of it joining PadelHunt.', 'Club Crawl',
     '{"count":"clubs","scan":{"joined_within_days":30}}', 1, 250, true, 509, 'permanent'),

    ('tag-team', 'Tag Team', 'You and a friend scan the same club within the same hour.', 'Squad Goals',
     '{"count":"meetups","meet_minutes":60,"meet_friends":1}', 1, 500, true, 600, 'permanent'),
    ('full-court-press', 'Full Court Press', 'You and 3 friends scan the same club on the same day.', 'Squad Goals',
     '{"count":"meetups","meet_friends":3}', 1, 1000, true, 601, 'permanent'),
    ('recruitment-drive', 'Recruitment Drive', 'Invite a friend who then scans their first club.', 'Squad Goals',
     '{"count":"invites"}', 1, 500, true, 602, 'permanent'),
    ('follow-the-leader', 'Follow the Leader', 'Scan 3 clubs a friend has already scanned.', 'Squad Goals',
     '{"count":"clubs","club":{"friend_scanned":"before"}}', 3, 500, true, 603, 'permanent'),
    ('away-day', 'Away Day', 'Scan a friend''s home club.', 'Squad Goals',
     '{"count":"clubs","club":{"home":"friend_home_club"}}', 1, 250, true, 604, 'permanent'),
    ('swapsies', 'Swapsies', 'You scan a friend''s home club and they scan yours in the same month.', 'Squad Goals',
     '{"count":"swaps"}', 1, 500, true, 605, 'permanent'),
    ('first-footer', 'First Footer', 'Be the very first PadelHunt player to scan a club.', 'Squad Goals',
     '{"count":"clubs","club":{"first_scanners":1}}', 1, 500, true, 606, 'permanent'),
    ('trailblazer', 'Trailblazer', 'Be one of the first 10 players to scan 5 different clubs.', 'Squad Goals',
     '{"count":"clubs","club":{"first_scanners":10}}', 5, 750, true, 607, 'permanent'),

    ('the-centurion', 'The Centurion', 'Scan 100 different clubs.', 'Collector''s Corner',
     '{"count":"clubs"}', 100, 1000, true, 15, 'achievement'),
    ('bronze-age', 'Bronze Age', 'Collect 10 Bronze club badges.', 'Collector''s Corner',
     '{"count":"clubs","club":{"badge":"bronze"}}', 10, 500, true, 16, 'achievement'),
    ('silver-service', 'Silver Service', 'Collect 5 Silver club badges.', 'Collector''s Corner',
     '{"count":"clubs","club":{"badge":"silver"}}', 5, 750, true, 17, 'achievement'),
    ('golden-balls', 'Golden Balls', 'Collect 3 Gold club badges.', 'Collector''s Corner',
     '{"count":"clubs","club":{"badge":"gold"}}', 3, 1000, true, 18, 'achievement'),
    ('clean-sweep', 'Clean Sweep', 'Scan every partner club in any one county.', 'Collector''s Corner',
     '{"count":"complete_areas","area_kind":"county","min_all":2}', 1, 1000, true, 22, 'achievement')
  ) as t(slug, title, description, category, rule, target, xp, published, sort, cadence) loop
    insert into public.badges (slug, name, description, tier)
    values (m.slug, m.title, m.description,
            (case when m.xp >= 1000 then 'gold' when m.xp >= 750 then 'silver' else 'bronze' end)::public.badge_tier)
    on conflict (slug) do nothing;
    insert into public.quests (slug, title, description, category, rule, target, xp, published, sort_order, cadence, badge_id)
    values (m.slug, m.title, m.description, m.category, m.rule::jsonb, m.target, m.xp, m.published, m.sort,
            m.cadence::public.quest_cadence, (select id from public.badges where slug = m.slug))
    on conflict (slug) do nothing;
    if found then made := made + 1; end if;
  end loop;
  return made;
end $$;
revoke execute on function public.create_base_quests() from public, anon;
grant execute on function public.create_base_quests() to authenticated;

-- Existing milestone quests take the approved names, unless an admin already renamed them.
update public.quests q set title = v.title, description = v.description, category = 'Collector''s Corner',
       xp = coalesce(q.xp, v.xp)
from (values ('clubs-10', 'Club Collector', 'Double Digits', 'Scan 10 different clubs.', 500),
             ('clubs-25', 'Road Warrior', 'Quarter Century', 'Scan 25 different clubs.', 750),
             ('clubs-50', 'Padel Nomad', 'Ultimate Hunter', 'Scan 50 different clubs.', 1000),
             ('counties-3', 'County Hopper', 'Three Counties', 'Collect clubs in 3 counties.', null),
             ('counties-10', 'Country Mile', 'County Hopper', 'Scan clubs in 10 different counties.', 500))
     as v(slug, old_title, title, description, xp)
where q.slug = v.slug and q.title = v.old_title;
update public.badges b set name = v.title
from (values ('clubs-10', 'Club Collector', 'Double Digits'), ('clubs-25', 'Road Warrior', 'Quarter Century'),
             ('clubs-50', 'Padel Nomad', 'Ultimate Hunter'), ('counties-3', 'County Hopper', 'Three Counties'),
             ('counties-10', 'Country Mile', 'County Hopper'))
     as v(slug, old_name, title)
where b.slug = v.slug and b.name = v.old_name;
update public.quests set category = 'Collector''s Corner' where slug in ('first-club', 'clubs-5') and category is null;
update public.quests set category = 'Local hunts' where slug like 'hunt-%' and category is null;

select public.create_base_quests();
select public.suggest_county_neighbours(12);

/** Players' collection with each club's badge tier. */
create or replace view public.my_collection with (security_invoker = true) as
select s.club_id, c.slug, c.name, c.town, min(s.scanned_at) as first_scanned_at, count(*)::int as visits,
       case when count(*) >= public.club_badge_visits('gold') then 'gold'
            when count(*) >= public.club_badge_visits('silver') then 'silver'
            else 'bronze' end::public.badge_tier as tier
from public.scans s join public.clubs c on c.id = s.club_id
where s.user_id = (select auth.uid()) and not s.flagged
group by s.club_id, c.slug, c.name, c.town;

-- Stage 4: quests, badges, progress and automatic rewards.
-- Game content is data: every quest and badge lives in these tables and is edited in /admin/quests.

create type public.quest_kind as enum (
  'area',         -- collect N clubs inside an area (city, county, region)
  'clubs',        -- collect N clubs from a hand-picked list (Chappers Quest, monthly hunts)
  'total_clubs',  -- collect N clubs anywhere (milestones)
  'counties'      -- collect clubs in N different counties
);
create type public.quest_cadence as enum ('permanent', 'monthly', 'event', 'achievement');
create type public.badge_tier as enum ('bronze', 'silver', 'gold');

create table public.badges (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (char_length(name) between 2 and 60),
  description text check (description is null or char_length(description) <= 300),
  tier public.badge_tier not null default 'bronze',
  image_path text,                 -- designer artwork, added later
  created_at timestamptz not null default now()
);

create table public.quests (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  title text not null check (char_length(title) between 3 and 80),
  description text check (description is null or char_length(description) <= 1000),
  kind public.quest_kind not null,
  cadence public.quest_cadence not null default 'permanent',
  area_id bigint references public.areas (id) on delete cascade,
  target integer not null check (target between 1 and 1000),
  starts_at timestamptz,
  ends_at timestamptz,
  -- Monthly hunts: only scans made while the hunt is live count.
  only_scans_in_window boolean not null default false,
  published boolean not null default false,
  pro_only boolean not null default false,   -- Hunter Pro (stage 8); skipped by the engine until then
  badge_id bigint references public.badges (id) on delete set null,
  reward_id bigint references public.rewards (id) on delete set null,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'area' or area_id is not null),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (not only_scans_in_window or starts_at is not null)
);
create index quests_live_idx on public.quests (published, starts_at, ends_at);
create trigger quests_updated_at before update on public.quests
  for each row execute function public.set_updated_at();
create trigger audit_quests after insert or update or delete on public.quests
  for each row execute function public.write_audit();

create table public.quest_clubs (
  quest_id bigint not null references public.quests (id) on delete cascade,
  club_id bigint not null references public.clubs (id) on delete cascade,
  primary key (quest_id, club_id)
);
create index quest_clubs_club_idx on public.quest_clubs (club_id);

create table public.quest_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  quest_id bigint not null references public.quests (id) on delete cascade,
  progress integer not null default 0,
  completed_at timestamptz,
  -- granted, already_given, needs_phone, out_of_codes, unavailable, or null (no reward)
  reward_result text,
  updated_at timestamptz not null default now(),
  primary key (user_id, quest_id)
);
create index quest_progress_quest_idx on public.quest_progress (quest_id) where completed_at is not null;

create table public.user_badges (
  user_id uuid not null references auth.users (id) on delete cascade,
  badge_id bigint not null references public.badges (id) on delete cascade,
  quest_id bigint references public.quests (id) on delete set null,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

alter table public.badges enable row level security;
alter table public.quests enable row level security;
alter table public.quest_clubs enable row level security;
alter table public.quest_progress enable row level security;
alter table public.user_badges enable row level security;

create or replace function public.quest_is_live(q public.quests)
returns boolean language sql stable set search_path = '' as $$
  select q.published and (q.starts_at is null or q.starts_at <= now()) and (q.ends_at is null or q.ends_at > now());
$$;

create policy badges_read on public.badges for select using (true);
create policy badges_write on public.badges for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
-- Players see published quests once they have started; staff see drafts.
create policy quests_read on public.quests for select
  using ((published and (starts_at is null or starts_at <= now())) or public.has_staff_role());
create policy quests_write on public.quests for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
create policy quest_clubs_read on public.quest_clubs for select
  using (exists (select 1 from public.quests q where q.id = quest_id
                 and ((q.published and (q.starts_at is null or q.starts_at <= now())) or public.has_staff_role())));
create policy quest_clubs_write on public.quest_clubs for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
create policy quest_progress_read on public.quest_progress for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
create policy user_badges_read on public.user_badges for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
revoke insert, update, delete on public.badges, public.quests, public.quest_clubs from anon;
revoke all on public.quest_progress, public.user_badges from anon;
revoke insert, update, delete on public.quest_progress, public.user_badges from authenticated;

-- ---------------------------------------------------------------------------
-- Engine
-- ---------------------------------------------------------------------------

/** How far a player is through one quest. Counts distinct, unflagged clubs. */
create or replace function public.quest_progress_for(target_user uuid, q public.quests)
returns integer language sql stable security definer set search_path = '' as $$
  with mine as (
    select distinct s.club_id
    from public.scans s
    where s.user_id = target_user and not s.flagged
      and (not q.only_scans_in_window
           or (s.scanned_at >= q.starts_at and (q.ends_at is null or s.scanned_at < q.ends_at)))
  )
  select case q.kind
    when 'total_clubs' then (select count(*) from mine)
    when 'area' then (select count(*) from mine m
                      join public.club_areas ca on ca.club_id = m.club_id and ca.area_id = q.area_id)
    when 'clubs' then (select count(*) from mine m
                       join public.quest_clubs qc on qc.club_id = m.club_id and qc.quest_id = q.id)
    when 'counties' then (select count(distinct ca.area_id) from mine m
                          join public.club_areas ca on ca.club_id = m.club_id
                          join public.areas a on a.id = ca.area_id and a.kind = 'county')
  end::int;
$$;
revoke execute on function public.quest_progress_for(uuid, public.quests) from public, anon, authenticated;

/** Gives the reward for a finished quest and records the outcome. */
create or replace function public.give_quest_reward(target_user uuid, q public.quests)
returns text language plpgsql security definer set search_path = '' as $$
declare res jsonb;
begin
  if q.reward_id is null then return null; end if;
  perform set_config('padelhunt.trusted', 'on', true);
  res := public.grant_reward(target_user, q.reward_id);
  perform set_config('padelhunt.trusted', 'off', true);
  update public.quest_progress set reward_result = res ->> 'result', updated_at = now()
   where user_id = target_user and quest_id = q.id;
  return res ->> 'result';
end $$;
revoke execute on function public.give_quest_reward(uuid, public.quests) from public, anon, authenticated;

/**
 * Recalculates a player's live quests. Runs after every scan. Finished quests stay finished,
 * even if the hunt later ends or a club leaves the list.
 */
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
end $$;
revoke execute on function public.refresh_quest_progress(uuid) from public, anon, authenticated;

create or replace function public.scans_refresh_quests()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.refresh_quest_progress(new.user_id);
  return null;
end $$;
create trigger scans_refresh_quests after insert or update of flagged on public.scans
  for each row execute function public.scans_refresh_quests();

/**
 * Player retries rewards that were held back (no verified phone yet, or the shop's codes ran out).
 * Returns how many codes were handed out.
 */
create or replace function public.claim_pending_rewards()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  q public.quests;
  given integer := 0;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  for q in select qs.* from public.quests qs join public.quest_progress qp on qp.quest_id = qs.id
           where qp.user_id = uid and qp.completed_at is not null and qs.reward_id is not null
             and coalesce(qp.reward_result, 'needs_phone') in ('needs_phone', 'out_of_codes') loop
    if public.give_quest_reward(uid, q) = 'granted' then given := given + 1; end if;
  end loop;
  return given;
end $$;
revoke execute on function public.claim_pending_rewards() from public, anon;
grant execute on function public.claim_pending_rewards() to authenticated;

-- ---------------------------------------------------------------------------
-- Player-facing views
-- ---------------------------------------------------------------------------

/** Live quests with the signed-in player's progress (0 if not started). */
create view public.my_quests with (security_invoker = true) as
select q.id, q.slug, q.title, q.description, q.kind, q.cadence, q.target, q.starts_at, q.ends_at,
       q.sort_order, q.pro_only, a.name as area_name, b.name as badge_name, b.tier as badge_tier,
       r.title as reward_title,
       coalesce(qp.progress, 0) as progress, qp.completed_at, qp.reward_result
from public.quests q
left join public.areas a on a.id = q.area_id
left join public.badges b on b.id = q.badge_id
left join public.rewards r on r.id = q.reward_id
left join public.quest_progress qp on qp.quest_id = q.id and qp.user_id = (select auth.uid())
where q.published and (q.starts_at is null or q.starts_at <= now());

/** Public profile by handle: only for public profiles. No scan times or places beyond club names. */
create or replace function public.public_profile(profile_handle text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'handle', p.handle,
    'display_name', p.display_name,
    'bio', p.bio,
    'joined', p.created_at,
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
  where p.handle = profile_handle::extensions.citext and p.is_public;
$$;
grant execute on function public.public_profile(text) to anon, authenticated;

-- Map: flag clubs that have a perk or are part of a live quest (for the game filters).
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
  ) as in_quest
from public.clubs c
where public.club_is_listed(c.status);

-- ---------------------------------------------------------------------------
-- Starter content (idempotent; also offered as a button in /admin/quests)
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

  -- Milestone badges and achievements (always live).
  for m in select * from (values
      ('first-club', 'First Blood', 'Collect your first club.', 'bronze', 'total_clubs', 1, 10),
      ('clubs-5', 'Getting Around', 'Collect 5 clubs.', 'bronze', 'total_clubs', 5, 11),
      ('clubs-10', 'Club Collector', 'Collect 10 clubs.', 'silver', 'total_clubs', 10, 12),
      ('clubs-25', 'Road Warrior', 'Collect 25 clubs.', 'silver', 'total_clubs', 25, 13),
      ('clubs-50', 'Padel Nomad', 'Collect 50 clubs.', 'gold', 'total_clubs', 50, 14),
      ('counties-3', 'County Hopper', 'Collect clubs in 3 counties.', 'bronze', 'counties', 3, 20),
      ('counties-10', 'Country Mile', 'Collect clubs in 10 counties.', 'gold', 'counties', 10, 21)
    ) as t(slug, name, description, tier, kind, target, sort) loop
    insert into public.badges (slug, name, description, tier)
    values (m.slug, m.name, m.description, m.tier::public.badge_tier) on conflict (slug) do nothing;
    insert into public.quests (slug, title, description, kind, cadence, target, published, badge_id, sort_order)
    values (m.slug, m.name, m.description, m.kind::public.quest_kind, 'achievement', m.target, true,
            (select id from public.badges where slug = m.slug), m.sort)
    on conflict (slug) do nothing;
    if found then made := made + 1; end if;
  end loop;

  -- Chappers Quest: every club on the tour. New tour clubs are added each time this runs.
  insert into public.badges (slug, name, description, tier)
  values ('chappers-quest', 'Chappers Quest', 'Collected every club on the Chappers tour.', 'gold')
  on conflict (slug) do nothing;
  insert into public.quests (slug, title, description, kind, cadence, target, published, badge_id, sort_order)
  values ('chappers-quest', 'Chappers Quest', 'Follow the tour: collect the clubs Chappers has visited.',
          'clubs', 'permanent', 1, false, (select id from public.badges where slug = 'chappers-quest'), 1)
  on conflict (slug) do nothing;
  select id into chappers_id from public.quests where slug = 'chappers-quest';
  insert into public.quest_clubs (quest_id, club_id)
  select chappers_id, id from public.clubs where on_chappers_tour and public.club_is_listed(status)
  on conflict do nothing;
  update public.quests set target = greatest(1, (select count(*) from public.quest_clubs where quest_id = chappers_id))
   where id = chappers_id;

  -- City and county quests as drafts, wherever there are enough partner clubs to make them fair.
  for a in
    select ar.id, ar.kind, ar.name, ar.slug, count(*)::int as partners
    from public.areas ar
    join public.club_areas ca on ca.area_id = ar.id
    join public.clubs c on c.id = ca.club_id and c.partner_status = 'active' and public.club_is_listed(c.status)
    where ar.kind in ('city', 'county')
    group by ar.id
    having count(*) >= min_partners
  loop
    insert into public.quests (slug, title, description, kind, cadence, area_id, target, published, sort_order)
    values ('hunt-' || a.slug, 'Conquer ' || a.name,
            'Collect ' || least(a.partners, 10) || ' partner clubs in ' || a.name || '.',
            'area', 'permanent', a.id, least(a.partners, 10), false, case when a.kind = 'city' then 30 else 40 end)
    on conflict (slug) do nothing;
    if found then areas_made := areas_made + 1; end if;
  end loop;

  return jsonb_build_object('milestones', made, 'area_quests', areas_made,
                            'chappers_clubs', (select count(*) from public.quest_clubs where quest_id = chappers_id));
end $$;
revoke execute on function public.create_starter_quests(integer) from public, anon;
grant execute on function public.create_starter_quests(integer) to authenticated;

-- record_scan now also reports quests finished by the scan.
create or replace function public.record_scan(
  club_slug text, scan_code text, lat double precision default null, lng double precision default null,
  accuracy_m double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  dist double precision;
  max_dist integer := public.setting_int('scan.max_distance_m', 300);
  max_acc integer := public.setting_int('scan.max_accuracy_m', 150);
  daily integer := public.setting_int('scan.daily_limit', 30);
  last record;
  speed_kmh double precision;
  today date := (now() at time zone 'Europe/London')::date;
  is_first boolean;
  req_code text;
  reason text;
  perk record;
begin
  if uid is null then raise exception 'Sign in to scan' using errcode = '28000'; end if;

  if (select count(*) from public.scans where user_id = uid and scanned_at > now() - interval '1 minute')
     + (select count(*) from public.scan_requests where user_id = uid and created_at > now() - interval '1 minute') >= 10
     or (select count(*) from public.scans where user_id = uid and scan_day = today) >= daily then
    return jsonb_build_object('result', 'rate_limited');
  end if;

  select cl.id, cl.slug, cl.name, cl.partner_status, cl.location, sc.code
    into c
    from public.clubs cl left join public.club_scan_codes sc on sc.club_id = cl.id
   where cl.slug = club_slug and public.club_is_listed(cl.status);
  if not found then return jsonb_build_object('result', 'invalid_code'); end if;
  if c.partner_status <> 'active' then return jsonb_build_object('result', 'not_partner', 'club', c.name); end if;
  if c.code is null or c.code <> scan_code then return jsonb_build_object('result', 'invalid_code', 'club', c.name); end if;

  if exists (select 1 from public.scans where user_id = uid and club_id = c.id and scan_day = today) then
    return jsonb_build_object('result', 'already_today', 'club', c.name);
  end if;

  if lat is null or lng is null then
    reason := 'no_location';
  elsif accuracy_m is null or accuracy_m > max_acc then
    reason := 'inaccurate';
  else
    dist := extensions.st_distance(c.location, extensions.st_makepoint(lng, lat)::extensions.geography);
    if dist > max_dist then reason := 'too_far'; end if;
  end if;

  if reason is not null then
    req_code := lpad((floor(random() * 10000))::int::text, 4, '0');
    insert into public.scan_requests (user_id, club_id, short_code, reason) values (uid, c.id, req_code, reason);
    return jsonb_build_object('result', 'needs_staff', 'club', c.name, 'reason', reason, 'short_code', req_code,
                              'distance_m', round(dist));
  end if;

  is_first := not exists (select 1 from public.scans where user_id = uid and club_id = c.id);

  -- Impossible travel: faster than 250 km/h since the last scan elsewhere gets flagged for review.
  select s.scanned_at, cl.location into last
    from public.scans s join public.clubs cl on cl.id = s.club_id
   where s.user_id = uid and s.club_id <> c.id order by s.scanned_at desc limit 1;
  if found then
    speed_kmh := extensions.st_distance(last.location, c.location) / 1000.0
                 / greatest(extract(epoch from now() - last.scanned_at) / 3600.0, 1.0 / 60);
  end if;

  insert into public.scans (user_id, club_id, method, distance_m, accuracy_m, flagged, flag_reason)
  values (uid, c.id, 'location', round(dist), round(accuracy_m),
          coalesce(speed_kmh > 250, false), case when speed_kmh > 250 then 'impossible_travel' end);

  select title, details into perk from public.club_perks
   where club_id = c.id and active and (not first_scan_only or is_first) order by id limit 1;

  return jsonb_build_object(
    'result', case when is_first then 'collected' else 'visited' end,
    'club', c.name,
    'collection_count', (select count(distinct club_id) from public.scans where user_id = uid and not flagged),
    'perk', case when perk.title is not null then jsonb_build_object('title', perk.title, 'details', perk.details) end,
    'flagged', coalesce(speed_kmh > 250, false),
    -- Quests finished by this scan (the scans trigger has already run).
    'completed', coalesce((
      select jsonb_agg(jsonb_build_object('title', q.title, 'cadence', q.cadence, 'badge', b.name,
                                          'badge_tier', b.tier, 'reward', r.title, 'reward_result', qp.reward_result))
      from public.quest_progress qp
      join public.quests q on q.id = qp.quest_id
      left join public.badges b on b.id = q.badge_id
      left join public.rewards r on r.id = q.reward_id
      where qp.user_id = uid and qp.completed_at = now()), '[]'::jsonb));
end $$;

-- Stage 3b: scanning to collect clubs.
-- Trusted functions mark the transaction so the club guard trigger lets their changes through.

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
      new.chappers_rating, new.chappers_episode_url, new.on_chappers_tour, new.location, new.has_booking)
     is distinct from
     (old.status, old.partner_status, old.google_place_id, old.osm_ref, old.slug, old.merged_into,
      old.chappers_rating, old.chappers_episode_url, old.on_chappers_tour, old.location, old.has_booking) then
    raise exception 'Only PadelHunt staff can change these club fields'
      using errcode = '42501';
  end if;
  return new;
end $$;

-- submit_claim changes club status on behalf of a player.
create or replace function public.submit_claim(
  target_club bigint, contact_name text, role_at_club text, work_email text,
  phone text default null, message text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c record;
  new_id bigint;
begin
  if uid is null then raise exception 'Sign in to claim a club' using errcode = '28000'; end if;
  select id, status, website_url into c from public.clubs where id = target_club;
  if not found or c.status not in ('unclaimed', 'claim_pending') then
    raise exception 'This club cannot be claimed' using errcode = 'P0001';
  end if;
  if (select count(*) from public.club_claims where user_id = uid and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many claims today' using errcode = 'P0001';
  end if;
  insert into public.club_claims (club_id, user_id, contact_name, role_at_club, work_email, phone, message, domain_match)
  values (target_club, uid, trim(contact_name), trim(role_at_club), trim(work_email), nullif(trim(phone), ''),
          nullif(trim(message), ''), public.email_domain_matches(work_email, c.website_url))
  returning id into new_id;
  perform set_config('padelhunt.trusted', 'on', true);
  update public.clubs set status = 'claim_pending' where id = target_club and status = 'unclaimed';
  perform set_config('padelhunt.trusted', 'off', true);
  return new_id;
end $$;

-- ---------------------------------------------------------------------------
-- Scans
-- ---------------------------------------------------------------------------
create type public.scan_method as enum ('location', 'staff');

create table public.scans (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id bigint not null references public.clubs (id) on delete cascade,
  method public.scan_method not null,
  scanned_at timestamptz not null default now(),
  scan_day date not null default (now() at time zone 'Europe/London')::date,
  distance_m integer,
  accuracy_m integer,
  confirmed_by uuid references auth.users (id),
  flagged boolean not null default false,
  flag_reason text,
  unique (user_id, club_id, scan_day)
);
create index scans_user_idx on public.scans (user_id, scanned_at desc);
create index scans_club_idx on public.scans (club_id, scanned_at desc);

alter table public.scans enable row level security;
-- Players see their own scans; clubs see scans at their club; staff see all. No direct writes.
create policy scans_read on public.scans for select
  using (user_id = (select auth.uid()) or public.is_club_member(club_id) or public.has_staff_role());
revoke all on public.scans from anon;
revoke insert, update, delete on public.scans from authenticated;

-- A player's collection: each club counted once, with their first scan.
create view public.my_collection with (security_invoker = true) as
select s.club_id, c.slug, c.name, c.town, min(s.scanned_at) as first_scanned_at, count(*)::int as visits
from public.scans s join public.clubs c on c.id = s.club_id
where s.user_id = (select auth.uid()) and not s.flagged
group by s.club_id, c.slug, c.name, c.town;

-- When location fails, the player shows a short code to club staff, who confirm it.
create table public.scan_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  club_id bigint not null references public.clubs (id) on delete cascade,
  short_code text not null check (short_code ~ '^[0-9]{4}$'),
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'declined', 'expired')),
  created_at timestamptz not null default now(),
  decided_by uuid references auth.users (id),
  decided_at timestamptz
);
create index scan_requests_club_idx on public.scan_requests (club_id, status, created_at desc);
alter table public.scan_requests enable row level security;
create policy scan_requests_read on public.scan_requests for select
  using (user_id = (select auth.uid()) or public.is_club_member(club_id) or public.has_staff_role());
revoke all on public.scan_requests from anon;
revoke insert, update, delete on public.scan_requests from authenticated;

create or replace function public.setting_int(k text, fallback integer)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::integer from public.settings where key = k), fallback);
$$;

/**
 * record_scan: the only way a scan is created from the website.
 * Returns jsonb: { result, club, ... } where result is one of
 *   collected       new club in the collection
 *   visited         already collected; visit counted
 *   already_today   already scanned this club today
 *   needs_staff     location missing/too far/inaccurate: a staff request was made (short_code returned)
 *   invalid_code    QR code wrong or rotated
 *   not_partner     club isn't an active partner
 *   rate_limited    too many scans
 */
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
    'flagged', coalesce(speed_kmh > 250, false));
end $$;

/** Club staff (or PadelHunt staff) confirm or decline a player's request at the desk. */
create or replace function public.decide_scan_request(request bigint, confirm boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r record;
  today date := (now() at time zone 'Europe/London')::date;
begin
  select * into r from public.scan_requests where id = request for update;
  if not found then raise exception 'Request not found'; end if;
  if not (public.is_club_member(r.club_id) or public.has_staff_role()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if r.status <> 'pending' then return jsonb_build_object('result', r.status); end if;
  if r.created_at < now() - interval '2 hours' then
    update public.scan_requests set status = 'expired' where id = request;
    return jsonb_build_object('result', 'expired');
  end if;
  update public.scan_requests
     set status = case when confirm then 'confirmed' else 'declined' end, decided_by = auth.uid(), decided_at = now()
   where id = request;
  if confirm then
    insert into public.scans (user_id, club_id, method, confirmed_by, scan_day)
    values (r.user_id, r.club_id, 'staff', auth.uid(), today)
    on conflict (user_id, club_id, scan_day) do nothing;
  end if;
  return jsonb_build_object('result', case when confirm then 'confirmed' else 'declined' end);
end $$;

revoke execute on function public.record_scan(text, text, double precision, double precision, double precision) from public, anon;
grant execute on function public.record_scan(text, text, double precision, double precision, double precision) to authenticated;
revoke execute on function public.decide_scan_request(bigint, boolean) from public, anon;
grant execute on function public.decide_scan_request(bigint, boolean) to authenticated;
revoke execute on function public.setting_int(text, integer) from public, anon, authenticated;

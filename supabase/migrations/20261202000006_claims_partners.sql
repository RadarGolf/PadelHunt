-- Stage 3a: claiming clubs, club dashboard data, merging duplicates, partner QR codes, club perks.

-- ---------------------------------------------------------------------------
-- Claims
-- ---------------------------------------------------------------------------
create type public.claim_status as enum ('pending', 'approved', 'rejected', 'withdrawn');

create table public.club_claims (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.claim_status not null default 'pending',
  contact_name text not null check (char_length(contact_name) between 2 and 80),
  role_at_club text not null check (char_length(role_at_club) between 2 and 80),
  work_email extensions.citext not null check (work_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or char_length(phone) <= 30),
  message text check (message is null or char_length(message) <= 1000),
  -- True when the work email's domain matches the club's website: a strong sign it's genuine.
  domain_match boolean not null default false,
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);
create unique index club_claims_one_pending on public.club_claims (club_id, user_id) where status = 'pending';
create index club_claims_status_idx on public.club_claims (status, created_at);

alter table public.club_claims enable row level security;
create policy club_claims_read on public.club_claims for select
  using (user_id = (select auth.uid()) or public.has_staff_role(array['editor']::public.staff_role[]));
-- Writes only through the functions below.

create trigger audit_club_claims after insert or update or delete on public.club_claims
  for each row execute function public.write_audit();

create or replace function public.email_domain_matches(email text, website text)
returns boolean language sql immutable as $$
  select website is not null
     and lower(split_part(email, '@', 2)) =
         lower(regexp_replace(regexp_replace(website, '^https?://(www\.)?', ''), '[/:?#].*$', ''));
$$;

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
  update public.clubs set status = 'claim_pending' where id = target_club and status = 'unclaimed';
  return new_id;
end $$;

create or replace function public.decide_claim(claim bigint, approve boolean, note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can decide claims' using errcode = '42501';
  end if;
  select * into r from public.club_claims where id = claim and status = 'pending' for update;
  if not found then raise exception 'Claim not found or already decided' using errcode = 'P0002'; end if;

  update public.club_claims
     set status = case when approve then 'approved'::public.claim_status else 'rejected' end,
         decided_by = auth.uid(), decided_at = now(), decision_note = note
   where id = claim;

  if approve then
    perform set_config('padelhunt.trusted', 'on', true);
    insert into public.club_members (club_id, user_id, role) values (r.club_id, r.user_id, 'owner')
      on conflict (club_id, user_id) do update set role = 'owner';
    update public.clubs set status = 'claimed' where id = r.club_id;
    -- Keep the claimant's details as the club's private contact for outreach.
    insert into public.club_contacts (club_id, email, phone, contact_name)
      values (r.club_id, r.work_email, r.phone, r.contact_name)
      on conflict (club_id) do update set email = excluded.email, phone = coalesce(excluded.phone, public.club_contacts.phone),
        contact_name = excluded.contact_name;
    update public.club_claims set status = 'rejected', decided_by = auth.uid(), decided_at = now(),
           decision_note = 'Another claim for this club was approved'
     where club_id = r.club_id and status = 'pending';
  elsif not exists (select 1 from public.club_claims where club_id = r.club_id and status = 'pending') then
    update public.clubs set status = 'unclaimed' where id = r.club_id and status = 'claim_pending';
  end if;
  perform set_config('padelhunt.trusted', 'off', true);
end $$;

revoke execute on function public.submit_claim(bigint, text, text, text, text, text) from public, anon;
grant execute on function public.submit_claim(bigint, text, text, text, text, text) to authenticated;
revoke execute on function public.decide_claim(bigint, boolean, text) from public, anon;
grant execute on function public.decide_claim(bigint, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Opening hours (edited by the club)
-- ---------------------------------------------------------------------------
create table public.club_hours (
  club_id bigint not null references public.clubs (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = Monday
  opens time,
  closes time,
  closed boolean not null default false,
  primary key (club_id, weekday),
  check (closed or (opens is not null and closes is not null))
);
alter table public.club_hours enable row level security;
create policy club_hours_read on public.club_hours for select using (true);
create policy club_hours_write on public.club_hours for all
  using (public.is_club_member(club_id) or public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.is_club_member(club_id) or public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.club_hours from anon;

-- ---------------------------------------------------------------------------
-- Merging duplicate clubs
-- ---------------------------------------------------------------------------
alter table public.clubs add column merged_into bigint references public.clubs (id);

create or replace function public.merge_clubs(keep bigint, remove bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  k record;
  r record;
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can merge clubs' using errcode = '42501';
  end if;
  if keep = remove then raise exception 'Pick two different clubs'; end if;
  select * into k from public.clubs where id = keep for update;
  select * into r from public.clubs where id = remove for update;
  if k is null or r is null then raise exception 'Club not found'; end if;
  if r.status = 'claimed' and k.status <> 'claimed' then
    raise exception 'Keep the claimed club, not the unclaimed one';
  end if;

  -- Free the unique ids on the removed club first, then give them to the kept club.
  update public.clubs set google_place_id = null, osm_ref = null, tour_ref = null where id = remove;
  update public.clubs set
    google_place_id = coalesce(k.google_place_id, r.google_place_id),
    osm_ref = coalesce(k.osm_ref, r.osm_ref),
    tour_ref = coalesce(k.tour_ref, r.tour_ref),
    on_chappers_tour = k.on_chappers_tour or r.on_chappers_tour,
    chappers_rating = coalesce(k.chappers_rating, r.chappers_rating),
    chappers_episode_url = coalesce(k.chappers_episode_url, r.chappers_episode_url),
    website_url = coalesce(k.website_url, r.website_url),
    address_line = coalesce(k.address_line, r.address_line),
    postcode = coalesce(k.postcode, r.postcode),
    indoor_courts = coalesce(k.indoor_courts, r.indoor_courts),
    outdoor_courts = coalesce(k.outdoor_courts, r.outdoor_courts),
    courts_note = coalesce(k.courts_note, r.courts_note),
    -- Keep whichever pin is more accurate.
    location = case when k.location_precision in ('district', 'town') and r.location_precision in ('exact', 'postcode')
                    then r.location else k.location end,
    location_precision = case when k.location_precision in ('district', 'town') and r.location_precision in ('exact', 'postcode')
                              then r.location_precision else k.location_precision end
  where id = keep;

  insert into public.club_areas (club_id, area_id) select keep, area_id from public.club_areas where club_id = remove
    on conflict do nothing;
  insert into public.club_facilities (club_id, facility_id) select keep, facility_id from public.club_facilities where club_id = remove
    on conflict do nothing;
  insert into public.club_members (club_id, user_id, role) select keep, user_id, role from public.club_members where club_id = remove
    on conflict do nothing;
  insert into public.club_contacts (club_id, email, phone, contact_name, notes)
    select keep, email, phone, contact_name, notes from public.club_contacts where club_id = remove
    on conflict (club_id) do nothing;
  update public.club_claims set club_id = keep where club_id = remove;

  update public.clubs set status = 'rejected', merged_into = keep where id = remove;
end $$;
revoke execute on function public.merge_clubs(bigint, bigint) from public, anon;
grant execute on function public.merge_clubs(bigint, bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Partner QR codes. The code is secret: whoever has it can scan, so only
-- the club's own team and PadelHunt staff can read it.
-- ---------------------------------------------------------------------------
create table public.club_scan_codes (
  club_id bigint primary key references public.clubs (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Za-z0-9_-]{12,64}$'),
  created_at timestamptz not null default now(),
  rotated_at timestamptz
);
alter table public.club_scan_codes enable row level security;
create policy club_scan_codes_read on public.club_scan_codes for select
  using (public.is_club_member(club_id) or public.has_staff_role(array['editor']::public.staff_role[]));
revoke all on public.club_scan_codes from anon;
revoke insert, update, delete on public.club_scan_codes from authenticated;

create trigger audit_club_scan_codes after insert or update or delete on public.club_scan_codes
  for each row execute function public.write_audit();

create or replace function public.random_code(len integer default 16)
returns text language sql volatile as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789',
                           1 + (get_byte(extensions.gen_random_bytes(1), 0) % 56), 1), '')
  from generate_series(1, len);
$$;

/** Make a club a partner (or pause it). Creates its QR code the first time. */
create or replace function public.set_partner(target_club bigint, active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can change partners' using errcode = '42501';
  end if;
  update public.clubs set partner_status = case when active then 'active'::public.partner_status else 'paused' end
   where id = target_club;
  if active then
    insert into public.club_scan_codes (club_id, code) values (target_club, public.random_code(16))
      on conflict (club_id) do nothing;
  end if;
end $$;

/** New QR code (e.g. a stand was stolen). Old stands stop working. */
create or replace function public.rotate_scan_code(target_club bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare new_code text := public.random_code(16);
begin
  if not (public.has_staff_role(array['editor']::public.staff_role[]) or public.is_club_member(target_club)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.club_scan_codes set code = new_code, rotated_at = now() where club_id = target_club;
  if not found then raise exception 'This club is not a partner yet'; end if;
  return new_code;
end $$;
revoke execute on function public.set_partner(bigint, boolean) from public, anon;
grant execute on function public.set_partner(bigint, boolean) to authenticated;
revoke execute on function public.rotate_scan_code(bigint) from public, anon;
grant execute on function public.rotate_scan_code(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Optional club perks (e.g. "free ball hire on your first visit")
-- ---------------------------------------------------------------------------
create table public.club_perks (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  details text check (details is null or char_length(details) <= 500),
  first_scan_only boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index club_perks_club_idx on public.club_perks (club_id) where active;
alter table public.club_perks enable row level security;
create policy club_perks_read on public.club_perks for select
  using (active or public.is_club_member(club_id) or public.has_staff_role());
create policy club_perks_write on public.club_perks for all
  using (public.is_club_member(club_id) or public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.is_club_member(club_id) or public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.club_perks from anon;

-- Members may edit these club fields; staff-only fields stay guarded by clubs_guard_member.

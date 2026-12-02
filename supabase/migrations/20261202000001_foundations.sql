-- PadelHunt Stage 1: foundations
-- Extensions, roles, profiles, areas, clubs, contacts, facilities, settings, audit log.

create extension if not exists postgis with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.staff_role as enum ('admin', 'editor', 'moderator');
create type public.club_status as enum ('unclaimed', 'claim_pending', 'claimed', 'hidden', 'closed');
create type public.partner_status as enum ('none', 'invited', 'active', 'paused');
create type public.area_kind as enum ('country', 'region', 'county', 'city');
create type public.club_member_role as enum ('owner', 'manager', 'staff');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle extensions.citext unique
    check (handle ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) between 1 and 60),
  avatar_path text,
  home_area_id bigint,
  bio text check (char_length(bio) <= 280),
  is_public boolean not null default true,
  phone_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile row automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name',
                         new.raw_user_meta_data ->> 'name', ''), 60), '')
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Staff roles (PadelHunt team)
-- ---------------------------------------------------------------------------
create table public.staff_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.staff_role not null,
  granted_by uuid references auth.users (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create or replace function public.has_staff_role(wanted public.staff_role[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_roles s
    where s.user_id = (select auth.uid())
      and (wanted is null or s.role = any (wanted) or s.role = 'admin')
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_roles s
    where s.user_id = (select auth.uid()) and s.role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------------
-- Areas (country / region / county / city) used by quests and search
-- ---------------------------------------------------------------------------
create table public.areas (
  id bigint generated always as identity primary key,
  kind public.area_kind not null,
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  parent_id bigint references public.areas (id),
  ons_code text unique,
  boundary extensions.geography(MultiPolygon, 4326),
  centre extensions.geography(Point, 4326),
  created_at timestamptz not null default now()
);
create index areas_boundary_idx on public.areas using gist (boundary);
create index areas_parent_idx on public.areas (parent_id);

alter table public.profiles
  add constraint profiles_home_area_fk foreign key (home_area_id) references public.areas (id);

-- ---------------------------------------------------------------------------
-- Clubs
-- ---------------------------------------------------------------------------
create table public.clubs (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (char_length(name) between 2 and 120),
  google_place_id text unique,
  status public.club_status not null default 'unclaimed',
  partner_status public.partner_status not null default 'none',
  location extensions.geography(Point, 4326) not null,
  address_line text,
  town text,
  postcode text,
  country_code char(2) not null default 'GB',
  website_url text check (website_url is null or website_url ~ '^https?://'),
  booking_url text check (booking_url is null or booking_url ~ '^https?://'),
  instagram_handle text,
  indoor_courts smallint check (indoor_courts >= 0),
  outdoor_courts smallint check (outdoor_courts >= 0),
  description text check (char_length(description) <= 2000),
  chappers_rating numeric(3, 1) check (chappers_rating between 0 and 10),
  chappers_episode_url text,
  on_chappers_tour boolean not null default false,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clubs_location_idx on public.clubs using gist (location);
create index clubs_name_trgm_idx on public.clubs using gin (name extensions.gin_trgm_ops);
create index clubs_status_idx on public.clubs (status);
create trigger clubs_updated_at before update on public.clubs
  for each row execute function public.set_updated_at();

-- Private outreach details: staff only, never public.
create table public.club_contacts (
  club_id bigint primary key references public.clubs (id) on delete cascade,
  email extensions.citext,
  phone text,
  contact_name text,
  notes text,
  last_contacted_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger club_contacts_updated_at before update on public.club_contacts
  for each row execute function public.set_updated_at();

create table public.club_areas (
  club_id bigint not null references public.clubs (id) on delete cascade,
  area_id bigint not null references public.areas (id) on delete cascade,
  primary key (club_id, area_id)
);
create index club_areas_area_idx on public.club_areas (area_id);

-- Filterable facilities (clubs pick these when they claim).
create table public.facilities (
  id smallint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  label text not null,
  icon text,
  sort_order smallint not null default 0
);

create table public.club_facilities (
  club_id bigint not null references public.clubs (id) on delete cascade,
  facility_id smallint not null references public.facilities (id) on delete cascade,
  primary key (club_id, facility_id)
);
create index club_facilities_facility_idx on public.club_facilities (facility_id);

-- People who manage a claimed club.
create table public.club_members (
  club_id bigint not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.club_member_role not null default 'manager',
  created_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index club_members_user_idx on public.club_members (user_id);

create or replace function public.is_club_member(target_club bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.club_members m
    where m.club_id = target_club and m.user_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Settings (key/value, edited in /admin)
-- ---------------------------------------------------------------------------
create table public.settings (
  key text primary key check (key ~ '^[a-z0-9_.]+$'),
  value jsonb not null,
  description text,
  is_public boolean not null default false,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Audit log (append only, written by triggers)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  table_name text not null,
  row_pk text,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_table_idx on public.audit_log (table_name, created_at desc);

create or replace function public.write_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  pk text;
begin
  pk := coalesce(
    (to_jsonb(coalesce(new, old)) ->> 'id'),
    (to_jsonb(coalesce(new, old)) ->> 'key'),
    (to_jsonb(coalesce(new, old)) ->> 'club_id'),
    (to_jsonb(coalesce(new, old)) ->> 'user_id')
  );
  insert into public.audit_log (actor_id, table_name, row_pk, action, old_data, new_data)
  values (
    auth.uid(), tg_table_name, pk, tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create trigger audit_clubs after insert or update or delete on public.clubs
  for each row execute function public.write_audit();
create trigger audit_club_contacts after insert or update or delete on public.club_contacts
  for each row execute function public.write_audit();
create trigger audit_club_members after insert or update or delete on public.club_members
  for each row execute function public.write_audit();
create trigger audit_staff_roles after insert or update or delete on public.staff_roles
  for each row execute function public.write_audit();
create trigger audit_settings after insert or update or delete on public.settings
  for each row execute function public.write_audit();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.staff_roles enable row level security;
alter table public.areas enable row level security;
alter table public.clubs enable row level security;
alter table public.club_contacts enable row level security;
alter table public.club_areas enable row level security;
alter table public.facilities enable row level security;
alter table public.club_facilities enable row level security;
alter table public.club_members enable row level security;
alter table public.settings enable row level security;
alter table public.audit_log enable row level security;

-- Profiles: public ones readable by all; owners and staff see/edit their own.
create policy profiles_read on public.profiles for select
  using (is_public or id = (select auth.uid()) or public.has_staff_role());
create policy profiles_update_self on public.profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_update_staff on public.profiles for update
  using (public.has_staff_role(array['moderator']::public.staff_role[]));

-- Staff roles: you can see your own; admins manage all.
create policy staff_roles_read on public.staff_roles for select
  using (user_id = (select auth.uid()) or public.is_admin());
create policy staff_roles_admin on public.staff_roles for all
  using (public.is_admin()) with check (public.is_admin());

-- Areas & facilities: public read, editors write.
create policy areas_read on public.areas for select using (true);
create policy areas_write on public.areas for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
create policy facilities_read on public.facilities for select using (true);
create policy facilities_write on public.facilities for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));

-- Clubs: everyone sees non-hidden clubs; editors manage; club members edit theirs.
create policy clubs_read on public.clubs for select
  using (status <> 'hidden' or public.has_staff_role());
create policy clubs_staff_write on public.clubs for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
create policy clubs_member_update on public.clubs for update
  using (public.is_club_member(id)) with check (public.is_club_member(id));

-- Club members cannot change status, partner status, place id, Chappers fields or slug.
create or replace function public.guard_club_member_update()
returns trigger language plpgsql as $$
begin
  if public.has_staff_role(array['editor']::public.staff_role[]) then
    return new;
  end if;
  if (new.status, new.partner_status, new.google_place_id, new.slug,
      new.chappers_rating, new.chappers_episode_url, new.on_chappers_tour, new.location)
     is distinct from
     (old.status, old.partner_status, old.google_place_id, old.slug,
      old.chappers_rating, old.chappers_episode_url, old.on_chappers_tour, old.location) then
    raise exception 'Only PadelHunt staff can change these club fields'
      using errcode = '42501';
  end if;
  return new;
end $$;
create trigger clubs_guard_member before update on public.clubs
  for each row execute function public.guard_club_member_update();

-- Contacts: staff only.
create policy club_contacts_staff on public.club_contacts for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));

-- Club areas & facilities: public read; staff write; members manage own facilities.
create policy club_areas_read on public.club_areas for select using (true);
create policy club_areas_write on public.club_areas for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
create policy club_facilities_read on public.club_facilities for select using (true);
create policy club_facilities_write on public.club_facilities for all
  using (public.has_staff_role(array['editor']::public.staff_role[]) or public.is_club_member(club_id))
  with check (public.has_staff_role(array['editor']::public.staff_role[]) or public.is_club_member(club_id));

-- Club members: members see their club's team; staff manage.
create policy club_members_read on public.club_members for select
  using (user_id = (select auth.uid()) or public.is_club_member(club_id) or public.has_staff_role());
create policy club_members_staff on public.club_members for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));

-- Settings: public ones readable by all; admins edit.
create policy settings_read on public.settings for select
  using (is_public or public.has_staff_role());
create policy settings_admin on public.settings for all
  using (public.is_admin()) with check (public.is_admin());

-- Audit log: admins read; nobody writes directly (triggers are security definer).
create policy audit_log_read on public.audit_log for select using (public.is_admin());

-- Table privileges: RLS decides rows; strip writes the anon role never needs.
revoke insert, update, delete on all tables in schema public from anon;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
revoke all on public.club_contacts from anon;

-- ---------------------------------------------------------------------------
-- Public map view (only what the map needs)
-- ---------------------------------------------------------------------------
create or replace view public.club_map_pins
with (security_invoker = true) as
select
  c.id, c.slug, c.name, c.status, c.partner_status, c.on_chappers_tour,
  c.chappers_rating, c.town,
  extensions.st_y(c.location::extensions.geometry) as lat,
  extensions.st_x(c.location::extensions.geometry) as lng
from public.clubs c
where c.status not in ('hidden', 'closed');

-- Clubs near a point, for "search by location".
create or replace function public.clubs_near(lat double precision, lng double precision, radius_m integer default 25000)
returns table (id bigint, slug text, name text, town text, distance_m double precision)
language sql stable set search_path = '' as $$
  select c.id, c.slug, c.name, c.town,
         extensions.st_distance(c.location, extensions.st_makepoint(lng, lat)::extensions.geography) as distance_m
  from public.clubs c
  where c.status not in ('hidden', 'closed')
    and extensions.st_dwithin(c.location, extensions.st_makepoint(lng, lat)::extensions.geography, least(radius_m, 200000))
  order by distance_m
  limit 100;
$$;

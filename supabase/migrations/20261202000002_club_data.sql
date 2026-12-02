-- Stage 2: club data, import, areas, map pins with filter fields.

create type public.location_precision as enum ('exact', 'postcode', 'district', 'town');

-- Facilities are grouped into filter sections on the map.
create type public.facility_category as enum ('courts', 'format', 'facility', 'coaching');
alter table public.facilities
  add column category public.facility_category not null default 'facility';

alter table public.clubs
  add column tour_ref text unique,
  add column location_precision public.location_precision not null default 'exact',
  add column courts_note text,
  add column has_booking boolean not null default false;

comment on column public.clubs.location_precision is
  'How accurate the map pin is. Anything other than exact/postcode is shown as approximate and queued for refinement.';
comment on column public.clubs.has_booking is
  'Book a court button switched on (paid plan, Stage 7).';

-- Auto-link clubs to any area whose boundary contains them.
create or replace function public.link_club_areas_by_boundary(target_club bigint)
returns void language sql security definer set search_path = '' as $$
  insert into public.club_areas (club_id, area_id)
  select c.id, a.id
  from public.clubs c
  join public.areas a on a.boundary is not null
    and extensions.st_covers(a.boundary, c.location)
  where c.id = target_club
  on conflict do nothing;
$$;

create or replace function public.clubs_after_location_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.link_club_areas_by_boundary(new.id);
  return new;
end $$;

create trigger clubs_link_areas
  after insert or update of location on public.clubs
  for each row execute function public.clubs_after_location_change();

-- ---------------------------------------------------------------------------
-- import_clubs: one code path for seed data, the admin CSV import and later
-- the Google discovery job. Upserts by tour_ref, then google_place_id, then slug.
-- Input: jsonb array of objects with keys
--   name, lat, lng (required); slug, tour_ref, google_place_id, address, town,
--   postcode, website, courts_note, precision, areas (array of area slugs),
--   indoor_courts, outdoor_courts, facilities (array of facility slugs), on_chappers_tour, chappers_rating, episode_url, status, source
-- ---------------------------------------------------------------------------
create or replace function public.slugify(input text)
returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(lower(
    translate(input, 'áàâäãéèêëíìîïóòôöõúùûüçñ&', 'aaaaaeeeeiiiiooooouuuucn ')
  ), '[^a-z0-9]+', '-', 'g'));
$$;

create or replace function public.import_clubs(rows jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  existing_id bigint;
  new_id bigint;
  v_slug text;
  inserted int := 0;
  updated int := 0;
  skipped int := 0;
  loc extensions.geography;
begin
  if not (public.has_staff_role(array['editor']::public.staff_role[])
          or coalesce(auth.role(), '') = 'service_role'
          -- direct database sessions (seed, migrations), never API requests
          or (session_user = 'postgres' and auth.uid() is null)) then
    raise exception 'Only editors can import clubs' using errcode = '42501';
  end if;

  for r in select * from jsonb_array_elements(rows) loop
    if coalesce(r ->> 'name', '') = '' or (r ->> 'lat') is null or (r ->> 'lng') is null then
      skipped := skipped + 1;
      continue;
    end if;
    loc := extensions.st_makepoint((r ->> 'lng')::float8, (r ->> 'lat')::float8)::extensions.geography;

    select id into existing_id from public.clubs c
    where (r ? 'tour_ref' and c.tour_ref = r ->> 'tour_ref')
       or (r ? 'google_place_id' and c.google_place_id = r ->> 'google_place_id')
       or (r ? 'slug' and c.slug = r ->> 'slug')
    limit 1;

    if existing_id is null then
      v_slug := coalesce(r ->> 'slug', public.slugify(r ->> 'name'));
      -- Make slugs unique: club-name, club-name-2, ...
      if exists (select 1 from public.clubs where slug = v_slug) then
        v_slug := v_slug || '-' || (select count(*) + 1 from public.clubs where slug like v_slug || '-%' or slug = v_slug);
      end if;
      insert into public.clubs (slug, name, tour_ref, google_place_id, location, location_precision,
        address_line, town, postcode, website_url, courts_note, indoor_courts, outdoor_courts, on_chappers_tour,
        chappers_rating, chappers_episode_url, status, source)
      values (v_slug, r ->> 'name', r ->> 'tour_ref', r ->> 'google_place_id', loc,
        coalesce((r ->> 'precision')::public.location_precision, 'exact'),
        r ->> 'address', r ->> 'town', r ->> 'postcode',
        case when r ->> 'website' ~ '^https?://' then r ->> 'website' end,
        r ->> 'courts_note', (r ->> 'indoor_courts')::smallint, (r ->> 'outdoor_courts')::smallint,
        coalesce((r ->> 'on_chappers_tour')::boolean, false),
        (r ->> 'chappers_rating')::numeric, r ->> 'episode_url',
        coalesce((r ->> 'status')::public.club_status, 'unclaimed'),
        coalesce(r ->> 'source', 'import'))
      returning id into new_id;
      inserted := inserted + 1;
    else
      -- Never overwrite details a club has claimed and edited.
      update public.clubs c set
        name = case when c.status = 'claimed' then c.name else r ->> 'name' end,
        location = case when c.location_precision = 'exact' and c.status = 'claimed' then c.location else loc end,
        location_precision = case when c.location_precision = 'exact' and c.status = 'claimed' then c.location_precision
                                  else coalesce((r ->> 'precision')::public.location_precision, c.location_precision) end,
        address_line = coalesce(r ->> 'address', c.address_line),
        town = coalesce(r ->> 'town', c.town),
        postcode = coalesce(r ->> 'postcode', c.postcode),
        website_url = case when c.status = 'claimed' then c.website_url
                           when r ->> 'website' ~ '^https?://' then r ->> 'website' else c.website_url end,
        courts_note = coalesce(r ->> 'courts_note', c.courts_note),
        indoor_courts = case when c.status = 'claimed' then c.indoor_courts
                             else coalesce((r ->> 'indoor_courts')::smallint, c.indoor_courts) end,
        outdoor_courts = case when c.status = 'claimed' then c.outdoor_courts
                              else coalesce((r ->> 'outdoor_courts')::smallint, c.outdoor_courts) end,
        on_chappers_tour = coalesce((r ->> 'on_chappers_tour')::boolean, c.on_chappers_tour),
        chappers_rating = coalesce((r ->> 'chappers_rating')::numeric, c.chappers_rating),
        chappers_episode_url = coalesce(r ->> 'episode_url', c.chappers_episode_url),
        google_place_id = coalesce(c.google_place_id, r ->> 'google_place_id'),
        tour_ref = coalesce(c.tour_ref, r ->> 'tour_ref')
      where c.id = existing_id;
      new_id := existing_id;
      updated := updated + 1;
    end if;

    if jsonb_typeof(r -> 'areas') = 'array' then
      insert into public.club_areas (club_id, area_id)
      select new_id, a.id from public.areas a
      where a.slug in (select jsonb_array_elements_text(r -> 'areas'))
      on conflict do nothing;
    end if;

    if jsonb_typeof(r -> 'facilities') = 'array' then
      insert into public.club_facilities (club_id, facility_id)
      select new_id, f.id from public.facilities f
      where f.slug in (select jsonb_array_elements_text(r -> 'facilities'))
      on conflict do nothing;
    end if;
  end loop;

  return jsonb_build_object('inserted', inserted, 'updated', updated, 'skipped', skipped);
end $$;

revoke execute on function public.import_clubs(jsonb) from public, anon;
grant execute on function public.import_clubs(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Map pins: everything the map and its filters need, in one small row per club.
-- ---------------------------------------------------------------------------
drop view public.club_map_pins;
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
            where ca.club_id = c.id), '{}') as areas
from public.clubs c
where c.status not in ('hidden', 'closed');

grant select on public.club_map_pins to anon, authenticated;

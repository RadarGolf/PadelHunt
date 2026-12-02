-- Stage 2b: clubs found by Google and OpenStreetMap.

alter table public.clubs
  add column osm_ref text unique,
  add column google_synced_at timestamptz;

comment on column public.clubs.osm_ref is 'OpenStreetMap element, e.g. way/123456.';
comment on column public.clubs.google_synced_at is
  'Last time Google data for this club was refreshed. Google terms limit how long non-ID data may be kept.';

-- Match on OSM id too, and record Google sync time.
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
          or (session_user = 'postgres' and auth.uid() is null)) then
    raise exception 'Only editors can import clubs' using errcode = '42501';
  end if;

  for r in select * from jsonb_array_elements(rows) loop
    -- Skip rows that can't make a valid club (names must be 2 to 120 characters).
    if char_length(trim(coalesce(r ->> 'name', ''))) < 2 or (r ->> 'lat') is null or (r ->> 'lng') is null then
      skipped := skipped + 1;
      continue;
    end if;
    r := jsonb_set(r, '{name}', to_jsonb(left(trim(r ->> 'name'), 120)));
    loc := extensions.st_makepoint((r ->> 'lng')::float8, (r ->> 'lat')::float8)::extensions.geography;

    select id into existing_id from public.clubs c
    where (r ? 'tour_ref' and c.tour_ref = r ->> 'tour_ref')
       or (r ? 'google_place_id' and c.google_place_id = r ->> 'google_place_id')
       or (r ? 'osm_ref' and c.osm_ref = r ->> 'osm_ref')
       or (r ? 'slug' and c.slug = r ->> 'slug')
    limit 1;

    if existing_id is null then
      v_slug := coalesce(r ->> 'slug', public.slugify(r ->> 'name'));
      if exists (select 1 from public.clubs where slug = v_slug) then
        v_slug := v_slug || '-' || (select count(*) + 1 from public.clubs where slug like v_slug || '-%' or slug = v_slug);
      end if;
      insert into public.clubs (slug, name, tour_ref, google_place_id, osm_ref, google_synced_at, location, location_precision,
        address_line, town, postcode, website_url, courts_note, indoor_courts, outdoor_courts, on_chappers_tour,
        chappers_rating, chappers_episode_url, status, source)
      values (v_slug, r ->> 'name', r ->> 'tour_ref', r ->> 'google_place_id', r ->> 'osm_ref',
        case when r ? 'google_place_id' then now() end, loc,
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
      -- Never overwrite details a club has claimed and edited. Tour data (exact names) wins over discovery.
      update public.clubs c set
        name = case when c.status = 'claimed' or (c.tour_ref is not null and r ->> 'source' in ('google', 'osm'))
                    then c.name else r ->> 'name' end,
        location = case when c.status = 'claimed' and c.location_precision = 'exact' then c.location
                        when c.location_precision in ('exact', 'postcode')
                             and coalesce((r ->> 'precision')::public.location_precision, 'exact') in ('district', 'town')
                        then c.location
                        else loc end,
        location_precision = case when c.status = 'claimed' and c.location_precision = 'exact' then c.location_precision
                                  when c.location_precision in ('exact', 'postcode')
                                       and coalesce((r ->> 'precision')::public.location_precision, 'exact') in ('district', 'town')
                                  then c.location_precision
                                  else coalesce((r ->> 'precision')::public.location_precision, 'exact') end,
        address_line = coalesce(c.address_line, r ->> 'address'),
        town = coalesce(c.town, r ->> 'town'),
        postcode = coalesce(r ->> 'postcode', c.postcode),
        website_url = case when c.status = 'claimed' then c.website_url
                           when c.website_url is null and r ->> 'website' ~ '^https?://' then r ->> 'website'
                           else c.website_url end,
        courts_note = coalesce(r ->> 'courts_note', c.courts_note),
        indoor_courts = case when c.status = 'claimed' then c.indoor_courts
                             else coalesce((r ->> 'indoor_courts')::smallint, c.indoor_courts) end,
        outdoor_courts = case when c.status = 'claimed' then c.outdoor_courts
                              else coalesce((r ->> 'outdoor_courts')::smallint, c.outdoor_courts) end,
        on_chappers_tour = coalesce((r ->> 'on_chappers_tour')::boolean, c.on_chappers_tour),
        chappers_rating = coalesce((r ->> 'chappers_rating')::numeric, c.chappers_rating),
        chappers_episode_url = coalesce(r ->> 'episode_url', c.chappers_episode_url),
        google_place_id = coalesce(c.google_place_id, r ->> 'google_place_id'),
        google_synced_at = case when r ? 'google_place_id' then now() else c.google_synced_at end,
        osm_ref = coalesce(c.osm_ref, r ->> 'osm_ref'),
        tour_ref = coalesce(c.tour_ref, r ->> 'tour_ref'),
        status = case when c.status = 'hidden' and r ->> 'status' = 'unclaimed' then 'unclaimed'::public.club_status
                      else c.status end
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
grant execute on function public.import_clubs(jsonb) to authenticated, service_role;

-- Server jobs (service role) and direct database sessions may change protected fields too.
create or replace function public.guard_club_member_update()
returns trigger language plpgsql as $$
begin
  if public.has_staff_role(array['editor']::public.staff_role[])
     or coalesce(auth.role(), '') = 'service_role'
     or (session_user = 'postgres' and auth.uid() is null) then
    return new;
  end if;
  if (new.status, new.partner_status, new.google_place_id, new.osm_ref, new.slug,
      new.chappers_rating, new.chappers_episode_url, new.on_chappers_tour, new.location)
     is distinct from
     (old.status, old.partner_status, old.google_place_id, old.osm_ref, old.slug,
      old.chappers_rating, old.chappers_episode_url, old.on_chappers_tour, old.location) then
    raise exception 'Only PadelHunt staff can change these club fields'
      using errcode = '42501';
  end if;
  return new;
end $$;

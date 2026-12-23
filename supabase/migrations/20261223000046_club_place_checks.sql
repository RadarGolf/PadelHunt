-- Town and city tags for clubs, read from each club's own website (Sam, 23 Dec 2026).
--
-- The "Tag club towns" GitHub Action reads the website of every club Sam has accepted (listed clubs),
-- finds its postcode and looks it up in the ONS postcode data (postcodes.io). It saves what it found
-- here and applies it straight away (Sam: no review step): the club is linked to its city, county
-- and country. Clubs with no website, or no postcode on it, are placed from their map position.
-- This table is the record of what was found, so a re-run can skip clubs already done.

create table public.club_place_checks (
  club_id bigint primary key references public.clubs (id) on delete cascade,
  source text not null check (source in ('website', 'map')),
  source_url text,
  postcode text,
  town text,
  city text not null check (char_length(btrim(city)) between 2 and 80),
  county text,
  country text,
  distance_m integer,
  checked_at timestamptz not null default now(),
  applied_at timestamptz
);

alter table public.club_place_checks enable row level security;
-- Staff can read it; only the Action (service key) writes it.
create policy club_place_checks_staff_read on public.club_place_checks for select
  using (public.has_staff_role());
revoke all on public.club_place_checks from anon;

create or replace function public.place_slug(name text)
returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g'), '-');
$$;

/**
 * Applies saved checks: links each club to its city, county and country (making the areas when
 * they're new), drops any other city it was linked to, and fills in the club's town and postcode
 * unless the club has claimed its page (then the club's own details stay). Listed clubs only.
 */
create or replace function public.apply_club_places(ids bigint[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  country_id bigint;
  area bigint;
  done integer := 0;
begin
  for r in
    select p.*
    from public.club_place_checks p
    join public.clubs c on c.id = p.club_id and public.club_is_listed(c.status)
    where p.club_id = any (ids)
  loop
    country_id := null;
    if r.country is not null then
      insert into public.areas (kind, name, slug) values ('country', r.country, public.place_slug(r.country))
      on conflict (slug) do nothing;
      select id into country_id from public.areas where slug = public.place_slug(r.country);
      insert into public.club_areas (club_id, area_id) values (r.club_id, country_id) on conflict do nothing;
    end if;

    insert into public.areas (kind, name, slug, parent_id)
    values ('city', btrim(r.city), 'city-' || public.place_slug(r.city), country_id)
    on conflict (slug) do nothing;
    select id into area from public.areas where slug = 'city-' || public.place_slug(r.city);
    delete from public.club_areas ca using public.areas a
     where ca.club_id = r.club_id and a.id = ca.area_id and a.kind = 'city' and a.id <> area;
    insert into public.club_areas (club_id, area_id) values (r.club_id, area) on conflict do nothing;

    if r.county is not null then
      insert into public.areas (kind, name, slug) values ('county', r.county, 'county-' || public.place_slug(r.county))
      on conflict (slug) do nothing;
      select id into area from public.areas where slug = 'county-' || public.place_slug(r.county);
      insert into public.club_areas (club_id, area_id) values (r.club_id, area) on conflict do nothing;
    end if;

    update public.clubs c
       set town = coalesce(r.town, r.city),
           postcode = case when r.source = 'website' and r.postcode is not null then r.postcode else c.postcode end
     where c.id = r.club_id and c.status <> 'claimed';

    update public.club_place_checks set applied_at = now() where club_id = r.club_id;
    done := done + 1;
  end loop;
  return done;
end $$;

revoke execute on function public.apply_club_places(bigint[]) from public, anon, authenticated;
grant execute on function public.apply_club_places(bigint[]) to service_role;

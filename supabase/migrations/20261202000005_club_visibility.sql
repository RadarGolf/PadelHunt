-- Only listed clubs are public. "hidden" (awaiting review), "rejected" and "closed" never are.
create or replace function public.club_is_listed(s public.club_status)
returns boolean language sql immutable as $$
  select s in ('unclaimed', 'claim_pending', 'claimed');
$$;

drop policy clubs_read on public.clubs;
create policy clubs_read on public.clubs for select
  using (public.club_is_listed(status) or public.has_staff_role());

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
            where ca.club_id = c.id), '{}') as areas
from public.clubs c
where public.club_is_listed(c.status);

create or replace function public.clubs_near(lat double precision, lng double precision, radius_m integer default 25000)
returns table (id bigint, slug text, name text, town text, distance_m double precision)
language sql stable set search_path = '' as $$
  select c.id, c.slug, c.name, c.town,
         extensions.st_distance(c.location, extensions.st_makepoint(lng, lat)::extensions.geography) as distance_m
  from public.clubs c
  where public.club_is_listed(c.status)
    and extensions.st_dwithin(c.location, extensions.st_makepoint(lng, lat)::extensions.geography, least(radius_m, 200000))
  order by distance_m
  limit 100;
$$;

-- Editors decide on the review queue in bulk.
create or replace function public.review_clubs(ids bigint[], decision public.club_status)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can review clubs' using errcode = '42501';
  end if;
  if decision not in ('unclaimed', 'rejected', 'hidden') then
    raise exception 'Decision must be unclaimed, rejected or hidden';
  end if;
  update public.clubs set status = decision
  where id = any (ids) and status in ('hidden', 'rejected', 'unclaimed');
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.review_clubs(bigint[], public.club_status) from public, anon;
grant execute on function public.review_clubs(bigint[], public.club_status) to authenticated;

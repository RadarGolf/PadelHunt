-- What a club's plan adds to its card in town and city search (Sam, 8 Dec 2026).
-- One row per club that has a plan or a logo: its tier, logo, up to 5 photos (cover first, within
-- the plan allowance) and its booking link when the plan includes Book here. Clubs on no plan get no photos. The app joins this onto the map pins by id.
-- club_media is private to club teams, so this is a security definer function, like club_media_public().

create or replace function public.club_cards()
returns table (club_id bigint, tier text, logo_path text, photos jsonb, booking_url text)
language sql stable security definer set search_path = '' as $$
  with listed as (
    select c.id, public.club_tier(c.id) as tier, c.booking_url
      from public.clubs c
     where public.club_is_listed(c.status)
       and (exists (select 1 from public.club_media m where m.club_id = c.id)
            or exists (select 1 from public.club_subscriptions s
                        where s.club_id = c.id and s.status in ('active', 'past_due')))
  ),
  ranked as (
    select m.club_id, m.path, m.width, m.height,
           row_number() over (partition by m.club_id order by m.sort, m.id) as n
      from public.club_media m join listed l on l.id = m.club_id
     where m.kind = 'photo'
  )
  select l.id, l.tier,
         (select m.path from public.club_media m where m.club_id = l.id and m.kind = 'logo' limit 1),
         coalesce((select jsonb_agg(jsonb_build_object('path', r.path, 'width', r.width, 'height', r.height) order by r.n)
                     from ranked r
                    where r.club_id = l.id
                      and r.n <= least(5, public.club_media_allowance(l.id, 'photo'))), '[]'::jsonb),
         -- Book here is part of Basic and Gold.
         case when l.tier <> 'inactive' then l.booking_url end
    from listed l;
$$;
grant execute on function public.club_cards() to anon, authenticated;

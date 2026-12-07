-- Town and city search in the app lists partner clubs by how busy they are: QR scans in the
-- last 90 days (Sam, 7 Dec). Only totals per club come out, never who scanned or when.

/** Scans per listed partner club over the last `days` days (1 to 365). Flagged scans do not count. */
create or replace function public.club_recent_scans(days integer default 90)
returns table (club_id bigint, scans integer)
language sql stable security definer set search_path = '' as $$
  select s.club_id, count(*)::int
  from public.scans s
  join public.clubs c on c.id = s.club_id
  where not s.flagged
    and s.scanned_at >= now() - make_interval(days => least(greatest(coalesce(days, 90), 1), 365))
    and c.partner_status = 'active'
    and public.club_is_listed(c.status)
  group by s.club_id;
$$;
revoke execute on function public.club_recent_scans(integer) from public;
grant execute on function public.club_recent_scans(integer) to anon, authenticated;

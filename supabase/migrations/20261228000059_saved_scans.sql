-- Scans made with no signal. The phone keeps the code, the place and the time, and sends them later.
-- They go through every check a normal scan does, and only count within a few hours.

insert into public.settings (key, value, description, is_public) values
  ('scan.saved_hours', '6', 'Hours a scan made with no signal can wait on the phone and still count. The app says six in words', true)
on conflict (key) do nothing;

alter table public.scans add column sent_late_at timestamptz;
comment on column public.scans.sent_late_at is 'Set when the scan was kept on the phone with no signal and sent later.';

/** The checks behind record_scan() and record_saved_scan(). Not called directly. */
create or replace function public.record_scan_core(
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
  speed_kmh double precision;
  -- Only record_saved_scan() sets this: when a scan kept on the phone was really made.
  saved_at timestamptz := nullif(current_setting('padelhunt.scan_at', true), '')::timestamptz;
  at timestamptz := coalesce(saved_at, now());
  today date := (at at time zone 'Europe/London')::date;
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

  -- They've left the desk, so there's nobody to show a code to.
  if reason is not null and saved_at is not null then
    return jsonb_build_object('result', 'not_placed', 'club', c.name, 'reason', reason);
  end if;
  if reason is not null then
    req_code := lpad((floor(random() * 10000))::int::text, 4, '0');
    insert into public.scan_requests (user_id, club_id, short_code, reason) values (uid, c.id, req_code, reason);
    return jsonb_build_object('result', 'needs_staff', 'club', c.name, 'reason', reason, 'short_code', req_code,
                              'distance_m', round(dist));
  end if;

  is_first := not exists (select 1 from public.scans where user_id = uid and club_id = c.id);

  -- Impossible travel: faster than 250 km/h to or from a scan elsewhere that day gets flagged for review.
  -- A saved scan can arrive after a later one, so this looks both ways.
  select max(extensions.st_distance(cl.location, c.location) / 1000.0
             / greatest(abs(extract(epoch from at - s.scanned_at)) / 3600.0, 1.0 / 60)) into speed_kmh
    from public.scans s join public.clubs cl on cl.id = s.club_id
   where s.user_id = uid and s.club_id <> c.id
     and s.scanned_at between at - interval '24 hours' and at + interval '24 hours';

  insert into public.scans (user_id, club_id, method, distance_m, accuracy_m, flagged, flag_reason, scanned_at, scan_day, sent_late_at)
  values (uid, c.id, 'location', round(dist), round(accuracy_m),
          coalesce(speed_kmh > 250, false), case when speed_kmh > 250 then 'impossible_travel' end,
          at, today, case when saved_at is not null then now() end);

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
revoke execute on function public.record_scan_core(text, text, double precision, double precision, double precision)
  from public, anon, authenticated;

/**
 * Sends a scan the phone saved. Answers like record_scan(), except:
 *   too_late     saved too long ago
 *   not_placed   the saved location doesn't put them at the club
 */
create or replace function public.record_saved_scan(
  club_slug text, scan_code text, taken_at timestamptz, lat double precision default null, lng double precision default null,
  accuracy_m double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  res jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to scan' using errcode = '28000'; end if;
  if taken_at is null or taken_at < now() - make_interval(hours => public.setting_int('scan.saved_hours', 6))
     or taken_at > now() + interval '10 minutes' then
    return jsonb_build_object('result', 'too_late', 'club', (select name from public.clubs where slug = club_slug));
  end if;
  -- A phone clock a little fast still counts, as now.
  perform set_config('padelhunt.scan_at', least(taken_at, now())::text, true);
  res := public.record_scan(club_slug, scan_code, lat, lng, accuracy_m);
  perform set_config('padelhunt.scan_at', '', true);
  return res;
end $$;
revoke execute on function public.record_saved_scan(text, text, timestamptz, double precision, double precision, double precision) from public, anon;
grant execute on function public.record_saved_scan(text, text, timestamptz, double precision, double precision, double precision) to authenticated;

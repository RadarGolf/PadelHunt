-- The quest forecast, the crew's best next clubs, and one call for the new Home page.

/**
 * What a visit to a club would do for my quests. It adds a pretend scan, runs the real quest rules on it,
 * then rolls the scan back, so the forecast always agrees with what a real scan will do.
 * Friends' and crew mates' future scans aren't guessed at.
 */
create or replace function public.quest_forecast(club_slug text, play_at timestamptz default now())
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c public.clubs;
  q public.quests;
  ctx public.quest_context;
  mine bigint;
  pretend public.scans;
  day date := (play_at at time zone 'Europe/London')::date;
  pro boolean;
  is_new boolean;
  before integer;
  old_steps integer;
  p integer;
  g integer;
  steps integer;
  old_hunters integer;
  hunters integer;
  done boolean;
  found_quests jsonb := '[]';
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if play_at is null or play_at < now() - interval '1 day' or play_at > now() + interval '1 year' then
    raise exception 'Pick a day in the next year' using errcode = '22023';
  end if;
  select * into c from public.clubs where slug = club_slug and public.club_is_listed(status);
  if not found then return null; end if;
  is_new := not exists (select 1 from public.scans where user_id = uid and club_id = c.id and not flagged);
  -- Only partner clubs have a code to scan.
  if c.partner_status <> 'active' then
    return jsonb_build_object('can_scan', false, 'new_club', is_new, 'quests', '[]'::jsonb);
  end if;
  mine := public.crew_of(uid);
  pro := public.is_pro(uid);

  begin
    perform set_config('padelhunt.forecast', 'on', true);
    insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
    values (uid, c.id, 'location', play_at, day) on conflict do nothing returning * into pretend;
    ctx := public.quest_context_for(uid);
    for q in
      select * from public.quests qs
       where qs.published and (qs.starts_at is null or qs.starts_at <= play_at) and (qs.ends_at is null or qs.ends_at > play_at)
         and (qs.starts_at is null or qs.starts_at <= now())
         and (not qs.pro_only or pro)
         and (qs.audience = 'player' or mine is not null)
         and coalesce(qs.rule ->> 'count', 'clubs') not in ('invites', 'swaps')
         -- A quest about another place can't move, so don't work it out.
         and (qs.rule #>> '{club,area_id}' is null
              or exists (select 1 from public.club_areas ca where ca.club_id = c.id
                           and ca.area_id = (qs.rule #>> '{club,area_id}')::bigint))
         and not exists (select 1 from public.quest_progress x where x.user_id = uid and x.quest_id = qs.id and x.completed_at is not null)
       order by qs.sort_order, qs.id
    loop
      begin
        if not public.quest_scan_counts(pretend, q, ctx) then continue; end if;
        old_steps := 0;
        old_hunters := 0;
        hunters := null;
        if q.audience = 'crew' then
          if exists (select 1 from public.crew_quest_progress x where x.crew_id = mine and x.quest_id = q.id and x.completed_at is not null) then
            continue;
          end if;
          select coalesce(max(x.progress), 0), coalesce(max(x.hunters), 0) into before, old_hunters
            from public.crew_quest_progress x where x.crew_id = mine and x.quest_id = q.id;
          p := public.crew_quest_progress_for(mine, q);
          g := public.quest_goal_for(null, q, null);
          select count(distinct x.user_id) into hunters from public.crew_quest_matches(mine, q) x;
        else
          select coalesce(max(x.progress), 0), coalesce(max(array_position(enum_range(null::public.badge_tier), x.tier)), 0)
            into before, old_steps from public.quest_progress x where x.user_id = uid and x.quest_id = q.id;
          p := public.quest_progress_for(uid, q, ctx);
          g := public.quest_goal_for(uid, q, ctx);
        end if;
      exception when others then
        raise warning 'Quest % (%) could not be forecast: %', q.id, q.slug, sqlerrm;
        continue;
      end;
      p := least(p, coalesce(g, p));
      steps := case when q.tier_targets is not null then public.quest_steps_reached(q, p) else 0 end;
      done := coalesce(p >= g, false) and (hunters is null or hunters >= public.setting_int('crew.min_hunters', 2));
      if p > before or (done and hunters > old_hunters) then
        found_quests := found_quests || jsonb_build_object(
          'slug', q.slug, 'title', q.title, 'audience', q.audience, 'coin_style', q.coin_style,
          'from', before, 'to', p, 'goal', g, 'finishes', done,
          'step', case when steps > old_steps then (enum_range(null::public.badge_tier))[steps] end,
          'xp', case when steps > old_steps
                     then (select sum(public.quest_step_share(public.quest_xp(q), i))::int from generate_series(old_steps + 1, steps) i)
                     when done and q.tier_targets is null then public.quest_xp(q) else 0 end);
      end if;
    end loop;
    raise exception using errcode = 'PH001', message = 'forecast done';
  exception when sqlstate 'PH001' then null;   -- the pretend scan is gone again
  end;

  return jsonb_build_object(
    'can_scan', true, 'new_club', is_new,
    -- Finished quests first, then new steps, then the ones closest to done.
    'quests', (select coalesce(jsonb_agg(x order by (x ->> 'finishes')::boolean desc, x ->> 'step' is not null desc,
                                         (x ->> 'to')::numeric / nullif((x ->> 'goal')::numeric, 0) desc nulls last, x ->> 'title'), '[]'::jsonb)
                 from jsonb_array_elements(found_quests) x));
end $$;
revoke execute on function public.quest_forecast(text, timestamptz) from public, anon;
grant execute on function public.quest_forecast(text, timestamptz) to authenticated;

/** The same forecast for a short list of clubs, so picking where to play takes one call. */
create or replace function public.quest_forecasts(club_slugs text[])
returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(c.slug, public.quest_forecast(c.slug)), '{}'::jsonb)
    from (select slug from public.clubs where slug = any (club_slugs[1:15]) and partner_status = 'active'
             and public.club_is_listed(status)) c;
$$;
revoke execute on function public.quest_forecasts(text[]) from public, anon;
grant execute on function public.quest_forecasts(text[]) to authenticated;

/**
 * Partner clubs near a point, the ones most of the crew still need first, with who has been.
 * With only_bagged it's every club the crew has between them instead, however far away.
 */
create or replace function public.crew_club_picks(
  lat double precision, lng double precision, radius_m integer default 40000, max_rows integer default 20,
  only_bagged boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  mine := public.crew_of(uid);
  if mine is null then return '[]'::jsonb; end if;
  if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'That location isn''t right' using errcode = '22023';
  end if;
  return (
    with crew as (
      select user_id from public.crew_members where crew_id = mine and left_at is null
    ), near as (
      select c.id, c.slug, c.name, c.town,
             extensions.st_distance(c.location, extensions.st_makepoint(lng, lat)::extensions.geography) as metres
        from public.clubs c
       where case when only_bagged then
                    c.id in (select x.club_id from public.scans x join crew on crew.user_id = x.user_id where not x.flagged)
                  else
                    c.partner_status = 'active' and public.club_is_listed(c.status)
                    and extensions.st_dwithin(c.location, extensions.st_makepoint(lng, lat)::extensions.geography,
                                              least(greatest(radius_m, 1000), 200000))
             end
    ), counted as (
      select n.*, (select count(*) from crew) - count(distinct s.user_id) as need,
             array_agg(distinct s.user_id) filter (where s.user_id is not null) as been
        from near n
        left join public.scans s on s.club_id = n.id and not s.flagged and s.user_id in (select user_id from crew)
       group by n.id, n.slug, n.name, n.town, n.metres
       order by need desc, n.metres limit least(greatest(max_rows, 1), 300)
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'slug', k.slug, 'name', k.name, 'town', k.town, 'metres', round(k.metres), 'need', k.need,
             'been', coalesce((select jsonb_agg(p.handle::text order by p.handle) from public.profiles p
                                where p.id = any (k.been)), '[]'::jsonb)) order by k.need desc, k.metres), '[]'::jsonb)
      from counted k);
end $$;
revoke execute on function public.crew_club_picks(double precision, double precision, integer, integer, boolean) from public, anon;
grant execute on function public.crew_club_picks(double precision, double precision, integer, integer, boolean) to authenticated;

/** Everything the Home page opens with, in one call. Each part is null or empty when there's nothing yet. */
create or replace function public.home_feed()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Europe/London')::date;
  monday date := date_trunc('week', now() at time zone 'Europe/London')::date;
  mine bigint;
  g public.games;
  forecast jsonb;
  next_quest jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  mine := public.crew_of(uid);

  -- My next game: one I host or have a spot in. It stays up for three hours after the start.
  select gm.* into g from public.games gm join public.game_players gp on gp.game_id = gm.id and gp.user_id = uid and gp.status = 'in'
   where gm.cancelled_at is null and gm.starts_at > now() - interval '3 hours' order by gm.starts_at limit 1;
  if g.id is not null then
    select public.quest_forecast(c.slug, greatest(g.starts_at, now())) into forecast from public.clubs c where c.id = g.club_id;
  end if;

  -- The unfinished quest I'm closest to finishing (or, for a stepped quest, to its next step).
  select jsonb_build_object('slug', x.slug, 'title', x.title, 'description', x.description, 'progress', x.progress,
                            'goal', x.next_goal, 'tier', x.tier, 'tier_targets', x.tier_targets, 'xp', x.xp, 'ends_at', x.ends_at)
    into next_quest
    from (select q.slug, q.title, q.description, qp.progress, qp.tier, q.tier_targets, public.quest_xp(q) as xp, q.ends_at, q.sort_order,
                 coalesce((select min(t) from unnest(q.tier_targets) t where t > qp.progress), qp.goal) as next_goal
            from public.quest_progress qp join public.quests q on q.id = qp.quest_id
           where qp.user_id = uid and qp.completed_at is null and qp.progress > 0 and q.audience = 'player'
             and public.quest_is_live(q) and (not q.pro_only or public.is_pro(uid))) x
   where x.next_goal > x.progress
   order by x.next_goal - x.progress, x.progress::numeric / x.next_goal desc, x.sort_order limit 1;

  return jsonb_build_object(
    'today', today,
    'streak', public.week_streak(uid),
    'clubs', (select count(distinct club_id)::int from public.scans where user_id = uid and not flagged),
    'unread', (select count(*)::int from public.player_notifications where user_id = uid and read_at is null
                 and created_at > now() - interval '60 days'),
    'next_game', case when g.id is not null then public.game_view(g.id, uid) || jsonb_build_object('forecast', forecast) end,
    'week', public.my_calendar(monday, monday + 6),
    'game_invites', (select count(*)::int from public.game_players gp join public.games gm on gm.id = gp.game_id
                      where gp.user_id = uid and gp.status = 'invited' and gm.cancelled_at is null and gm.starts_at > now()),
    'next_quest', next_quest,
    'crew', (select jsonb_build_object('id', c.id, 'name', c.name, 'streak', public.crew_streak(c.id),
                      'members', (select jsonb_agg(jsonb_build_object('handle', p.handle::text, 'head_path', l.head_path)
                                                   order by m.joined_at, m.id)
                                    from public.crew_members m join public.profiles p on p.id = m.user_id
                                    left join public.player_looks l on l.user_id = p.id
                                   where m.crew_id = c.id and m.left_at is null))
               from public.crews c where c.id = mine),
    'crew_invites', (select count(*)::int from public.crew_invites where user_id = uid),
    -- The newest thing a friend or crew mate did, by day only.
    'latest', (public.activity_feed('friends', 3)) -> 'items');
end $$;
revoke execute on function public.home_feed() from public, anon;
grant execute on function public.home_feed() to authenticated;

-- Crew Quests (Sam, 27 Dec 2026): quests a crew finishes together, for glass coins.
-- Rule: only crew members with at least one scan that counts towards the quest get its coin (Sam, 27 Dec).
-- They live in the same quests table and Quest Builder, so XP, coins, badges and prizes all work as they do now.

insert into public.settings (key, value, description, is_public) values
  ('crew.min_hunters', '2', 'Hunters who must scan towards a Crew Quest before it can be finished', true)
on conflict (key) do nothing;

-- "together": the most crew members at one club on one day.
create or replace function public.quest_rule_ok(r jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(r) = 'object'
    and coalesce(r ->> 'count', 'clubs') in
        ('clubs', 'visits', 'days', 'counties', 'groups', 'streak', 'complete_areas', 'meetups', 'invites', 'swaps', 'together')
    and coalesce(r ->> 'goal', 'target') in ('target', 'all')
    and (r ->> 'per' is null or r ->> 'per' in ('day', 'weekend', 'week', 'month'))
    and (r ->> 'streak_unit' is null or r ->> 'streak_unit' in ('day', 'week', 'month'))
    and (r ->> 'area_kind' is null or r ->> 'area_kind' in ('county', 'city'))
    and (r -> 'groups' is null or jsonb_typeof(r -> 'groups') = 'array')
    and coalesce(jsonb_typeof(r -> 'club'), 'object') = 'object'
    and coalesce(jsonb_typeof(r -> 'scan'), 'object') = 'object'
    and (r #>> '{scan,from_time}' is null or r #>> '{scan,from_time}' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    and (r #>> '{scan,to_time}' is null or r #>> '{scan,to_time}' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    and (r #>> '{club,home}' is null or r #>> '{club,home}' in ('area', 'county', 'neighbours', 'club', 'friend_home_club'))
    and (r #>> '{club,badge}' is null or r #>> '{club,badge}' in ('bronze', 'silver', 'gold'))
    and (r #>> '{club,friend_scanned}' is null or r #>> '{club,friend_scanned}' in ('any', 'before'));
$$;

/** Rules a crew can share. Home clubs, friends lists, invites and club badges belong to one player, so they can't. */
create or replace function public.crew_rule_ok(r jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(r ->> 'count', 'clubs') in ('clubs', 'visits', 'days', 'counties', 'groups', 'streak', 'together')
    and not coalesce(r -> 'club', '{}') ?| array['home', 'badge', 'friend_scanned', 'first_scanners',
                                                 'min_miles_from_home', 'max_miles_from_home'];
$$;

alter table public.quests
  add column audience text not null default 'player' check (audience in ('player', 'crew')),
  -- How the coin is drawn. Glass or trophy is still to be picked for Crew Quests, so it is a choice per quest.
  add column coin_style text not null default 'metal' check (coin_style in ('metal', 'glass', 'trophy')),
  add constraint quests_crew_check check (
    case audience when 'crew' then tier_targets is null and public.crew_rule_ok(rule)
                  else coalesce(rule ->> 'count', 'clubs') <> 'together' end);
create index quests_audience_idx on public.quests (audience) where published;

/** True when a quest depends on what a player's friends do, so a friend's scan can move it. */
create or replace function public.quest_needs_friends(rule jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(rule ->> 'count', 'clubs') in ('meetups', 'swaps', 'invites')
      or rule #>> '{club,friend_scanned}' is not null
      or coalesce(rule #>> '{club,home}', '') = 'friend_home_club';
$$;

/** Whether one scan counts towards a quest. A scan that doesn't count can't move it, so it needn't be worked out. */
create or replace function public.quest_scan_counts(s public.scans, q public.quests, ctx public.quest_context)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (not q.only_scans_in_window or (s.scanned_at >= q.starts_at and (q.ends_at is null or s.scanned_at < q.ends_at)))
       and public.quest_scan_ok(s.scanned_at at time zone 'Europe/London', s.scanned_at, mine.first_at, c.partner_since,
                                coalesce(q.rule -> 'scan', '{}'))
       and public.quest_club_ok(c, coalesce(q.rule -> 'club', '{}'), ctx, s.user_id, q.id, mine.first_at, false)
      from public.clubs c
      cross join lateral (select min(f.scanned_at) as first_at from public.scans f
                           where f.user_id = s.user_id and f.club_id = s.club_id and not f.flagged) mine
     where c.id = s.club_id and not s.flagged), false);
$$;
revoke execute on function public.quest_scan_counts(public.scans, public.quests, public.quest_context) from public, anon, authenticated;

-- "friends_only" is for a friend's scan: only the quests that depend on friends are worked out again.
-- Before this, every scan reworked every quest of every friend, which got slow for popular players.
drop function public.refresh_quest_progress(uuid);
create function public.refresh_quest_progress(target_user uuid, friends_only boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q public.quests;
  ctx public.quest_context := public.quest_context_for(target_user);
  p integer;
  goal integer;
  was_done boolean;
  old_tier public.badge_tier;
  new_tier public.badge_tier;
  pro boolean := public.is_pro(target_user);
begin
  for q in select * from public.quests where public.quest_is_live(quests) and audience = 'player'
             and (not pro_only or pro) and (not friends_only or public.quest_needs_friends(rule)) loop
    select completed_at is not null, tier into was_done, old_tier from public.quest_progress
     where user_id = target_user and quest_id = q.id;
    if coalesce(was_done, false) then continue; end if;
    begin
      p := public.quest_progress_for(target_user, q, ctx);
      goal := public.quest_goal_for(target_user, q, ctx);
    exception when others then
      raise warning 'Quest % (%) could not be worked out: %', q.id, q.slug, sqlerrm;
      continue;
    end;
    if p = 0 and was_done is null then continue; end if;   -- no row until the player starts
    new_tier := case when q.tier_targets is not null and public.quest_steps_reached(q, p) > 0
                     then (enum_range(null::public.badge_tier))[public.quest_steps_reached(q, p)] end;
    if old_tier is not null and (new_tier is null or new_tier < old_tier) then new_tier := old_tier; end if;
    insert into public.quest_progress (user_id, quest_id, progress, goal, completed_at, tier, tier_at)
    values (target_user, q.id, least(p, coalesce(goal, p)), goal, case when p >= goal then now() end,
            new_tier, case when new_tier is not null then now() end)
    on conflict (user_id, quest_id) do update
      set progress = excluded.progress, goal = excluded.goal, completed_at = excluded.completed_at,
          tier = excluded.tier,
          tier_at = case when excluded.tier is distinct from quest_progress.tier then now() else quest_progress.tier_at end,
          updated_at = now();
    if q.badge_id is not null and (new_tier is not null or p >= goal) then
      insert into public.user_badges (user_id, badge_id, quest_id, tier)
      values (target_user, q.badge_id, q.id, new_tier)
      on conflict (user_id, badge_id) do update set tier = excluded.tier
        where excluded.tier is not null and (user_badges.tier is null or user_badges.tier < excluded.tier);
    end if;
    if p >= goal then
      perform public.give_quest_reward(target_user, q);
    end if;
  end loop;
  perform public.sync_player_progress(target_user);
end $$;
revoke execute on function public.refresh_quest_progress(uuid, boolean) from public, anon, authenticated;

create table public.crew_quest_progress (
  crew_id bigint not null references public.crews (id) on delete cascade,
  quest_id bigint not null references public.quests (id) on delete cascade,
  progress integer not null default 0,
  goal integer,
  hunters integer not null default 0,     -- how many different members have a scan that counts
  completed_at timestamptz,
  moved_at timestamptz not null default now(),   -- when progress last went up, so a scan can say so
  updated_at timestamptz not null default now(),
  primary key (crew_id, quest_id)
);
create index crew_quest_progress_quest_idx on public.crew_quest_progress (quest_id);
alter table public.crew_quest_progress enable row level security;
create policy crew_quest_progress_read on public.crew_quest_progress for select
  using (crew_id = (select public.my_crew_id()) or public.has_staff_role());
revoke all on public.crew_quest_progress from anon;
revoke insert, update, delete on public.crew_quest_progress from authenticated;

/** The crew's scans that count for a quest: made by a member, while they were in the crew. */
create or replace function public.crew_quest_matches(target_crew bigint, q public.quests)
returns table (scan_id bigint, user_id uuid, club_id bigint, scanned_at timestamptz, scan_day date, bucket date)
language sql stable security definer set search_path = '' as $$
  select s.id, s.user_id, s.club_id, s.scanned_at, s.scan_day,
         case q.rule ->> 'per'
           when 'day' then s.scan_day
           when 'weekend' then case when extract(isodow from s.scan_day) in (6, 7)
                                    then s.scan_day - (extract(isodow from s.scan_day)::int - 6) end
           when 'week' then date_trunc('week', s.scan_day)::date
           when 'month' then date_trunc('month', s.scan_day)::date
           else date '2000-01-01' end
  from public.crew_members m
  join public.scans s on s.user_id = m.user_id and not s.flagged
                     and s.scanned_at >= m.joined_at and (m.left_at is null or s.scanned_at < m.left_at)
  join public.clubs c on c.id = s.club_id
  cross join lateral (select min(f.scanned_at) as first_at from public.scans f
                       where f.user_id = s.user_id and f.club_id = s.club_id and not f.flagged) mine
  where m.crew_id = target_crew
    and (not q.only_scans_in_window or (s.scanned_at >= q.starts_at and (q.ends_at is null or s.scanned_at < q.ends_at)))
    and public.quest_scan_ok(s.scanned_at at time zone 'Europe/London', s.scanned_at, mine.first_at, c.partner_since,
                             coalesce(q.rule -> 'scan', '{}'))
    and public.quest_club_ok(c, coalesce(q.rule -> 'club', '{}'), null::public.quest_context, s.user_id, q.id, mine.first_at, false);
$$;
revoke execute on function public.crew_quest_matches(bigint, public.quests) from public, anon, authenticated;

create or replace function public.crew_quest_progress_for(target_crew bigint, q public.quests)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  r jsonb := q.rule;
  res integer;
begin
  case coalesce(r ->> 'count', 'clubs')
  when 'clubs' then
    select max(n) into res from (select count(distinct m.club_id) n from public.crew_quest_matches(target_crew, q) m
                                 where m.bucket is not null group by m.bucket) x;
  when 'visits' then
    select max(n) into res from (select count(*) n from public.crew_quest_matches(target_crew, q) m
                                 where m.bucket is not null group by m.bucket) x;
  when 'days' then
    select max(n) into res from (select count(distinct m.scan_day) n from public.crew_quest_matches(target_crew, q) m
                                 where m.bucket is not null group by m.bucket) x;
  when 'counties' then
    select max(n) into res from (
      select count(distinct ca.area_id) n from public.crew_quest_matches(target_crew, q) m
      join public.club_areas ca on ca.club_id = m.club_id
      join public.areas a on a.id = ca.area_id and a.kind = 'county'
      where m.bucket is not null group by m.bucket) x;
  when 'groups' then
    select max(n) into res from (
      select count(distinct g.ord) n
      from public.crew_quest_matches(target_crew, q) m
      join public.clubs c on c.id = m.club_id
      cross join lateral jsonb_array_elements(coalesce(r -> 'groups', '[]')) with ordinality g(tags, ord)
      where m.bucket is not null
        and exists (select 1 from jsonb_array_elements_text(g.tags) t(v) where t.v = any (public.club_tags(c)))
      group by m.bucket) x;
  when 'streak' then
    -- Back-to-back days, weeks or months with a scan by anyone in the crew.
    select max(n) into res from (
      select count(*) n from (
        select k, idx, idx - row_number() over (partition by k order by idx) as grp
        from (select distinct
                     case when coalesce((r ->> 'streak_same_club')::boolean, false) then m.club_id else 0 end as k,
                     case coalesce(r ->> 'streak_unit', 'day')
                       when 'week' then (date_trunc('week', m.scan_day)::date - date '2000-01-03') / 7
                       when 'month' then extract(year from m.scan_day)::int * 12 + extract(month from m.scan_day)::int
                       else m.scan_day - date '2000-01-01' end as idx
              from public.crew_quest_matches(target_crew, q) m) u
      ) runs group by k, grp) x;
  when 'together' then
    select max(n) into res from (select count(distinct m.user_id) n from public.crew_quest_matches(target_crew, q) m
                                 group by m.club_id, m.scan_day) x;
  else
    res := 0;
  end case;
  return coalesce(res, 0);
end $$;
revoke execute on function public.crew_quest_progress_for(bigint, public.quests) from public, anon, authenticated;

/**
 * Works out a crew's live quests. When one is finished, every current member who scanned towards it gets
 * the quest in their own collection, which pays XP, coins, the badge and any prize the usual way.
 * Progress never goes down when someone leaves.
 */
create or replace function public.refresh_crew_quests(target_crew bigint, scanner uuid default null, new_scan public.scans default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q public.quests;
  old public.crew_quest_progress;
  p integer;
  g integer;
  h integer;
  finished boolean;
  m record;
begin
  perform 1 from public.crews where id = target_crew for update;
  if not found then return; end if;
  for q in select * from public.quests where audience = 'crew' and public.quest_is_live(quests) order by id loop
    select * into old from public.crew_quest_progress where crew_id = target_crew and quest_id = q.id;
    if old.completed_at is not null then continue; end if;
    if new_scan.id is not null and not public.quest_scan_counts(new_scan, q, null) then continue; end if;
    begin
      p := public.crew_quest_progress_for(target_crew, q);
      g := public.quest_goal_for(null, q, null);
      select count(distinct x.user_id) into h from public.crew_quest_matches(target_crew, q) x;
    exception when others then
      raise warning 'Crew quest % (%) could not be worked out: %', q.id, q.slug, sqlerrm;
      continue;
    end;
    p := greatest(least(p, coalesce(g, p)), coalesce(old.progress, 0));
    h := greatest(h, coalesce(old.hunters, 0));
    if p = 0 then continue; end if;
    finished := coalesce(p >= g and h >= public.setting_int('crew.min_hunters', 2), false);
    insert into public.crew_quest_progress as cp (crew_id, quest_id, progress, goal, hunters, completed_at)
    values (target_crew, q.id, p, g, h, case when finished then now() end)
    on conflict (crew_id, quest_id) do update
      set progress = excluded.progress, goal = excluded.goal, hunters = excluded.hunters,
          completed_at = excluded.completed_at,
          moved_at = case when excluded.progress > cp.progress then now() else cp.moved_at end,
          updated_at = now();
    if not finished then continue; end if;

    for m in select cm.user_id from public.crew_members cm
              where cm.crew_id = target_crew and cm.left_at is null
                and exists (select 1 from public.crew_quest_matches(target_crew, q) x where x.user_id = cm.user_id)
              order by cm.user_id loop
      if q.pro_only and not public.is_pro(m.user_id) then continue; end if;
      insert into public.quest_progress (user_id, quest_id, progress, goal, completed_at)
      values (m.user_id, q.id, p, g, now()) on conflict (user_id, quest_id) do nothing;
      if not found then continue; end if;   -- already has this coin from an earlier crew
      if q.badge_id is not null then
        insert into public.user_badges (user_id, badge_id, quest_id) values (m.user_id, q.badge_id, q.id)
        on conflict (user_id, badge_id) do nothing;
      end if;
      perform public.give_quest_reward(m.user_id, q);
      perform public.sync_player_progress(m.user_id);
      if m.user_id is distinct from scanner then
        perform public.add_note(m.user_id, 'crew_quest_done', jsonb_build_object('quest', q.slug, 'title', q.title));
      end if;
    end loop;
  end loop;
end $$;
revoke execute on function public.refresh_crew_quests(bigint, uuid, public.scans) from public, anon, authenticated;

create or replace function public.scans_refresh_quests()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  f uuid;
  inviter uuid;
  crew bigint;
begin
  -- A forecast adds a pretend scan and takes it away again: nothing should be paid or saved for it.
  if current_setting('padelhunt.forecast', true) = 'on' then return null; end if;
  -- Two crew mates scanning at once take turns, so neither misses the other's scan.
  select m.crew_id into crew from public.crew_members m
   where m.user_id = new.user_id and new.scanned_at >= m.joined_at and (m.left_at is null or new.scanned_at < m.left_at)
   order by m.joined_at desc limit 1;
  if crew is not null then perform 1 from public.crews where id = crew for update; end if;
  perform public.refresh_quest_progress(new.user_id);
  foreach f in array public.friend_ids(new.user_id) loop
    perform public.refresh_quest_progress(f, true);
  end loop;
  select invited_by into inviter from public.profiles where id = new.user_id;
  if inviter is not null and not inviter = any (public.friend_ids(new.user_id)) then
    perform public.refresh_quest_progress(inviter, true);
  end if;
  if crew is not null then perform public.refresh_crew_quests(crew, new.user_id, new); end if;
  return null;
end $$;

/** Crew Quests for the app: the crew's progress, who has joined in, and whether I have the coin. */
create or replace function public.my_crew_quests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  mine := public.crew_of(uid);
  return (
    select coalesce(jsonb_agg(x.j order by x.done, x.sort_order, x.title), '[]'::jsonb) from (
      select q.sort_order, q.title, cp.completed_at is not null as done, jsonb_build_object(
        'id', q.id, 'slug', q.slug, 'title', q.title, 'description', q.description, 'category', q.category,
        'rule', q.rule, 'starts_at', q.starts_at, 'ends_at', q.ends_at, 'pro_only', q.pro_only, 'coin_style', q.coin_style,
        'xp', public.quest_xp(q), 'coins', coalesce(q.coins, 0), 'badge', b.name,
        'progress', coalesce(cp.progress, 0),
        'goal', coalesce(cp.goal, public.quest_goal_for(null, q, null)),
        'completed_at', cp.completed_at,
        -- The coin is mine once I have it; until then I need one scan that counts to be in line for it.
        'have_coin', qp.completed_at is not null,
        'joined_in', coalesce(h.list, '[]'::jsonb) @> '[{"me": true}]'::jsonb,
        'hunters_needed', greatest(public.setting_int('crew.min_hunters', 2) - coalesce(cp.hunters, 0), 0),
        'hunters', coalesce(h.list, '[]'::jsonb)) as j
      from public.quests q
      left join public.badges b on b.id = q.badge_id
      left join public.crew_quest_progress cp on cp.quest_id = q.id and cp.crew_id = mine
      left join public.quest_progress qp on qp.quest_id = q.id and qp.user_id = uid
      left join lateral (
        -- "added": the clubs each hunter was first in the crew to bring in.
        select jsonb_agg(jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'me', p.id = uid,
                                            'head_path', l.head_path, 'scans', t.scans, 'added', t.added)
                         order by t.added desc, t.scans desc, p.handle) as list
          from (select y.user_id, count(*)::int as scans, count(distinct y.club_id) filter (where y.first)::int as added
                  from (select x.user_id, x.club_id,
                               x.scan_id = first_value(x.scan_id) over (partition by x.club_id order by x.scanned_at, x.scan_id) as first
                          from public.crew_quest_matches(mine, q) x
                         where cp.completed_at is null or x.scanned_at <= cp.completed_at) y
                 group by y.user_id) t
          join public.crew_members cm on cm.user_id = t.user_id and cm.crew_id = mine and cm.left_at is null
          join public.profiles p on p.id = t.user_id
          left join public.player_looks l on l.user_id = p.id
      ) h on true
      where q.audience = 'crew' and q.published and (q.starts_at is null or q.starts_at <= now())
        and (cp.completed_at is not null or q.ends_at is null or q.ends_at > now())
    ) x);
end $$;
revoke execute on function public.my_crew_quests() from public, anon;
grant execute on function public.my_crew_quests() to authenticated;

-- Crew Quests have their own list, so the quest list the app uses today only shows one once its coin is won.
create or replace view public.my_quests with (security_invoker = true) as
select q.id, q.slug, q.title, q.description, q.rule, q.category, q.cadence, q.target,
       case when coalesce(q.rule ->> 'goal', 'target') = 'all' then qp.goal else coalesce(qp.goal, q.target) end as goal,
       q.starts_at, q.ends_at, q.sort_order, q.pro_only,
       b.name as badge_name, b.tier as badge_tier, r.title as reward_title,
       coalesce(qp.progress, 0) as progress, qp.completed_at, qp.reward_result,
       public.quest_xp(q) as xp, coalesce(q.coins, 0) as coins,
       q.tier_targets, qp.tier,
       q.featured_by, q.featured_colour,
       q.audience, q.coin_style
from public.quests q
left join public.badges b on b.id = q.badge_id
left join public.rewards r on r.id = q.reward_id
left join public.quest_progress qp on qp.quest_id = q.id and qp.user_id = (select auth.uid())
where q.published and (q.starts_at is null or q.starts_at <= now())
  and (q.audience = 'player' or qp.completed_at is not null);

/** The crew part of a scan: who is here with you today, and which Crew Quests this scan moved. */
create or replace function public.crew_scan_result(player uuid, target_club bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', c.name,
    'together', coalesce((
      select jsonb_agg(jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'full_path', l.avatar_path,
                                          'head_path', l.head_path) order by s.scanned_at)
        from public.crew_members m
        join public.scans s on s.user_id = m.user_id and s.club_id = target_club and not s.flagged
                           and s.scan_day = (now() at time zone 'Europe/London')::date
        join public.profiles p on p.id = m.user_id
        left join public.player_looks l on l.user_id = p.id
       where m.crew_id = c.id and m.left_at is null and m.user_id <> player), '[]'::jsonb),
    'quests', coalesce((
      select jsonb_agg(jsonb_build_object('slug', q.slug, 'title', q.title, 'progress', cp.progress, 'goal', cp.goal,
                                          'coin_style', q.coin_style, 'completed', cp.completed_at = now()
                                         ) order by cp.completed_at nulls last, q.sort_order)
        from public.crew_quest_progress cp join public.quests q on q.id = cp.quest_id
       where cp.crew_id = c.id and (cp.moved_at = now() or cp.completed_at = now())), '[]'::jsonb))
  from public.crews c where c.id = public.crew_of(player);
$$;
revoke execute on function public.crew_scan_result(uuid, bigint) from public, anon, authenticated;

alter function public.record_scan(text, text, double precision, double precision, double precision)
  rename to record_scan_rewards;
revoke execute on function public.record_scan_rewards(text, text, double precision, double precision, double precision)
  from public, anon, authenticated;

/** Records a scan, as before, and adds "crew" when the player is in one. */
create or replace function public.record_scan(
  club_slug text, scan_code text, lat double precision default null, lng double precision default null,
  accuracy_m double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  res jsonb := public.record_scan_rewards(club_slug, scan_code, lat, lng, accuracy_m);
begin
  if res ->> 'result' not in ('collected', 'visited') then return res; end if;
  return res || jsonb_build_object(
    'crew', public.crew_scan_result(auth.uid(), (select id from public.clubs where slug = club_slug)));
end $$;
revoke execute on function public.record_scan(text, text, double precision, double precision, double precision) from public, anon;
grant execute on function public.record_scan(text, text, double precision, double precision, double precision) to authenticated;

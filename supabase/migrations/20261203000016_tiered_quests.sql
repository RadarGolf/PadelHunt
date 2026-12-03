-- Tiered quests (Sam, 3 Dec): one quest with Bronze, Silver and Gold steps, e.g. 5, 10 then 25 clubs.
-- The quest's pin upgrades at each step, and its XP and coins are split across the steps.
-- A quest without tier_targets works exactly as before.

alter table public.quests add column tier_targets integer[];
alter table public.quests add constraint quests_tier_targets_check check (
  tier_targets is null or (
    array_length(tier_targets, 1) = 3 and array_ndims(tier_targets) = 1
    and tier_targets[1] >= 1 and tier_targets[1] < tier_targets[2] and tier_targets[2] < tier_targets[3]
    and tier_targets[3] = target));

-- The step a player has reached, and when (so a scan can say "Silver reached").
alter table public.quest_progress add column tier public.badge_tier, add column tier_at timestamptz;
-- A player's pin for a tiered quest upgrades in place. Null means the badge's own tier.
alter table public.user_badges add column tier public.badge_tier;

-- Each step pays out once: step 0 is a whole (untiered) quest, steps 1 to 3 are Bronze to Gold.
alter table public.xp_events add column quest_step smallint not null default 0 check (quest_step between 0 and 3);
alter table public.coin_events add column quest_step smallint not null default 0 check (quest_step between 0 and 3);
drop index public.xp_events_quest_idx;
drop index public.coin_events_quest_idx;
create unique index xp_events_quest_idx on public.xp_events (user_id, quest_id, quest_step) where reason = 'quest';
create unique index coin_events_quest_idx on public.coin_events (user_id, quest_id, quest_step) where reason = 'quest';

/** How many steps of a tiered quest this much progress reaches (0 to 3). */
create or replace function public.quest_steps_reached(q public.quests, p integer)
returns integer language sql immutable set search_path = '' as $$
  select coalesce((select count(*)::int from unnest(q.tier_targets) t where t <= p), 0);
$$;

/** One step's share of a total split over 3 steps. The shares always add up to the total. */
create or replace function public.quest_step_share(total integer, step integer)
returns integer language sql immutable set search_path = '' as $$
  select (coalesce(total, 0) * step) / 3 - (coalesce(total, 0) * (step - 1)) / 3;
$$;

/**
 * What a player's quests pay: one row per (quest, step). Untiered quests pay everything at step 0 when
 * done. Tiered quests pay a third at each step reached, unless they were paid whole before becoming tiered.
 */
create or replace function public.quest_payouts(target_user uuid)
returns table (quest_id bigint, step smallint, xp integer, coins integer)
language sql stable security definer set search_path = '' as $$
  select q.id, 0::smallint, public.quest_xp(q), coalesce(q.coins, 0)
  from public.quest_progress qp join public.quests q on q.id = qp.quest_id
  where qp.user_id = target_user and qp.completed_at is not null and q.tier_targets is null
  union all
  select q.id, s.step::smallint, public.quest_step_share(public.quest_xp(q), s.step), public.quest_step_share(q.coins, s.step)
  from public.quest_progress qp join public.quests q on q.id = qp.quest_id
  cross join lateral generate_series(1, 3) as s (step)
  where qp.user_id = target_user and q.tier_targets is not null and qp.tier is not null
    and s.step <= array_position(enum_range(null::public.badge_tier), qp.tier)
    and not exists (select 1 from public.xp_events e
                    where e.user_id = target_user and e.quest_id = q.id and e.reason = 'quest' and e.quest_step = 0)
    and not exists (select 1 from public.coin_events e
                    where e.user_id = target_user and e.quest_id = q.id and e.reason = 'quest' and e.quest_step = 0);
$$;
revoke execute on function public.quest_payouts(uuid) from public, anon, authenticated;

create or replace function public.refresh_quest_progress(target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q public.quests;
  ctx public.quest_context := public.quest_context_for(target_user);
  p integer;
  goal integer;
  was_done boolean;
  old_tier public.badge_tier;
  new_tier public.badge_tier;
begin
  for q in select * from public.quests where public.quest_is_live(quests) and not pro_only loop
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
    -- Steps are never taken away (an admin may raise the targets later).
    if old_tier is not null and (new_tier is null or new_tier < old_tier) then new_tier := old_tier; end if;
    insert into public.quest_progress (user_id, quest_id, progress, goal, completed_at, tier, tier_at)
    values (target_user, q.id, least(p, coalesce(goal, p)), goal, case when p >= goal then now() end,
            new_tier, case when new_tier is not null then now() end)
    on conflict (user_id, quest_id) do update
      set progress = excluded.progress, goal = excluded.goal, completed_at = excluded.completed_at,
          tier = excluded.tier,
          tier_at = case when excluded.tier is distinct from quest_progress.tier then now() else quest_progress.tier_at end,
          updated_at = now();
    -- Tiered quests give their pin at Bronze and upgrade it; others give it when done.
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
revoke execute on function public.refresh_quest_progress(uuid) from public, anon, authenticated;

/** XP and coins from scans, finished quests (or quest steps) and levels. Safe to run any number of times. */
create or replace function public.sync_player_progress(target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  total_xp integer;
  new_level integer;
begin
  insert into public.xp_events (user_id, amount, reason, scan_id)
  select s.user_id,
         case when first_scan then public.setting_int('xp.new_club', 100) else public.setting_int('xp.repeat_visit', 10) end,
         case when first_scan then 'new_club' else 'repeat_visit' end,
         s.id
  from (select s.*, s.id = min(s.id) over (partition by s.club_id) as first_scan
        from public.scans s where s.user_id = target_user and not s.flagged) s
  on conflict (scan_id) where scan_id is not null do nothing;

  -- A scan flagged after the fact stops counting.
  delete from public.xp_events e using public.scans s
   where e.scan_id = s.id and s.flagged and e.user_id = target_user;

  insert into public.xp_events (user_id, amount, reason, quest_id, quest_step)
  select target_user, xp, 'quest', quest_id, step from public.quest_payouts(target_user) where xp > 0
  on conflict (user_id, quest_id, quest_step) where reason = 'quest' do nothing;

  insert into public.coin_events (user_id, amount, reason, quest_id, quest_step)
  select target_user, coins, 'quest', quest_id, step from public.quest_payouts(target_user) where coins > 0
  on conflict (user_id, quest_id, quest_step) where reason = 'quest' do nothing;

  select coalesce(sum(amount * multiplier), 0) into total_xp from public.xp_events where user_id = target_user;
  select coalesce(max(level), 1) into new_level from public.levels where xp_required <= total_xp;

  insert into public.coin_events (user_id, amount, reason, level)
  select target_user, l.coins, 'level_up', l.level from public.levels l
  where l.level > 1 and l.level <= new_level
  on conflict (user_id, level) where reason = 'level_up' do nothing;

  insert into public.player_progress as pp (user_id, xp, level, coins, updated_at)
  values (target_user, total_xp, new_level,
          (select coalesce(sum(amount), 0) from public.coin_events where user_id = target_user), now())
  on conflict (user_id) do update set xp = excluded.xp, level = excluded.level, coins = excluded.coins, updated_at = now();
end $$;
revoke execute on function public.sync_player_progress(uuid) from public, anon, authenticated;

-- Quest list: adds the steps and the player's step (new columns go at the end of the view).
create or replace view public.my_quests with (security_invoker = true) as
select q.id, q.slug, q.title, q.description, q.rule, q.category, q.cadence, q.target,
       case when coalesce(q.rule ->> 'goal', 'target') = 'all' then qp.goal else coalesce(qp.goal, q.target) end as goal,
       q.starts_at, q.ends_at, q.sort_order, q.pro_only,
       b.name as badge_name, b.tier as badge_tier, r.title as reward_title,
       coalesce(qp.progress, 0) as progress, qp.completed_at, qp.reward_result,
       public.quest_xp(q) as xp, coalesce(q.coins, 0) as coins,
       q.tier_targets, qp.tier
from public.quests q
left join public.badges b on b.id = q.badge_id
left join public.rewards r on r.id = q.reward_id
left join public.quest_progress qp on qp.quest_id = q.id and qp.user_id = (select auth.uid())
where q.published and (q.starts_at is null or q.starts_at <= now());

-- Scans also report the quest steps they reached.
create or replace function public.record_scan(
  club_slug text, scan_code text, lat double precision default null, lng double precision default null,
  accuracy_m double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  res jsonb;
begin
  res := public.record_scan_core(club_slug, scan_code, lat, lng, accuracy_m);
  if res ->> 'result' not in ('collected', 'visited') then return res; end if;
  return res || jsonb_build_object(
    'xp', (select coalesce(sum(amount * multiplier), 0) from public.xp_events where user_id = uid and created_at = now()),
    'level', (select level from public.player_progress where user_id = uid),
    'level_up', (select max(level) from public.coin_events where user_id = uid and reason = 'level_up' and created_at = now()),
    'coins', (select coalesce(sum(amount), 0) from public.coin_events
              where user_id = uid and reason = 'level_up' and created_at = now()),
    -- Finished tiered quests show their Gold pin.
    'completed', coalesce((
      select jsonb_agg(jsonb_build_object('title', q.title, 'cadence', q.cadence, 'badge', b.name,
                                          'badge_tier', coalesce(qp.tier, b.tier), 'reward', r.title,
                                          'reward_result', qp.reward_result))
      from public.quest_progress qp
      join public.quests q on q.id = qp.quest_id
      left join public.badges b on b.id = q.badge_id
      left join public.rewards r on r.id = q.reward_id
      where qp.user_id = uid and qp.completed_at = now()), '[]'::jsonb),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object('title', q.title, 'badge', b.name, 'tier', qp.tier))
      from public.quest_progress qp
      join public.quests q on q.id = qp.quest_id
      left join public.badges b on b.id = q.badge_id
      where qp.user_id = uid and qp.tier_at = now() and qp.completed_at is distinct from now()), '[]'::jsonb));
end $$;
revoke execute on function public.record_scan(text, text, double precision, double precision, double precision) from public, anon;
grant execute on function public.record_scan(text, text, double precision, double precision, double precision) to authenticated;

-- Pins show the player's step on tiered quests.
create or replace function public.showcase_for(player uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'slug', b.slug, 'name', b.name, 'tier', s.tier,
                                               'image_path', b.image_path) order by s.ord), '[]'::jsonb)
  from (
    select ps.badge_id, ps.slot::bigint as ord, coalesce(ub.tier, b1.tier) as tier
    from public.profile_showcase ps
    join public.user_badges ub on ub.user_id = ps.user_id and ub.badge_id = ps.badge_id
    join public.badges b1 on b1.id = ps.badge_id
    where ps.user_id = player
    union all
    select t.badge_id, 100 + t.rn, t.tier from (
      select ub.badge_id, coalesce(ub.tier, b2.tier) as tier,
             row_number() over (order by coalesce(ub.tier, b2.tier) desc, ub.earned_at desc) as rn
      from public.user_badges ub join public.badges b2 on b2.id = ub.badge_id
      where ub.user_id = player
    ) t
    where not exists (select 1 from public.profile_showcase where user_id = player) and t.rn <= 6
  ) s join public.badges b on b.id = s.badge_id;
$$;
revoke execute on function public.showcase_for(uuid) from public, anon, authenticated;

create or replace function public.public_profile(profile_handle text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'handle', p.handle,
    'display_name', p.display_name,
    'bio', p.bio,
    'joined', p.created_at,
    'home', (select name from public.areas where id = p.home_area_id),
    'level', coalesce((select level from public.player_progress where user_id = p.id), 1),
    'xp', coalesce((select xp from public.player_progress where user_id = p.id), 0),
    'showcase', public.showcase_for(p.id),
    'clubs', (select count(distinct club_id) from public.scans where user_id = p.id and not flagged),
    'counties', (select count(distinct ca.area_id) from public.scans s
                 join public.club_areas ca on ca.club_id = s.club_id
                 join public.areas a on a.id = ca.area_id and a.kind = 'county'
                 where s.user_id = p.id and not s.flagged),
    'badges', coalesce((select jsonb_agg(jsonb_build_object('slug', b.slug, 'name', b.name, 'tier', coalesce(ub.tier, b.tier),
                                                            'image_path', b.image_path, 'earned_at', ub.earned_at)
                                         order by ub.earned_at desc)
                        from public.user_badges ub join public.badges b on b.id = ub.badge_id
                        where ub.user_id = p.id), '[]'::jsonb),
    'quests', coalesce((select jsonb_agg(jsonb_build_object('slug', q.slug, 'title', q.title,
                                                            'completed_at', qp.completed_at)
                                         order by qp.completed_at desc)
                        from public.quest_progress qp join public.quests q on q.id = qp.quest_id
                        where qp.user_id = p.id and qp.completed_at is not null and q.cadence <> 'achievement'),
                       '[]'::jsonb))
  from public.profiles p
  where p.handle = profile_handle::extensions.citext and p.is_public and p.public_hidden_at is null;
$$;
grant execute on function public.public_profile(text) to anon, authenticated;

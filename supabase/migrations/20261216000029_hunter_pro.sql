-- Hunter Pro (Sam, 7, 8 and 16 Dec 2026):
--   * Bought in the app through Apple or Google (via RevenueCat): £4 a month with the first month free,
--     or £45 a year. The store tells us through a webhook; staff can also give Pro by hand.
--   * Pro earns 1.5x XP, plays the Pro-only quests and gets the partner prizes (one-use codes).
--   * A free player who earns a prize has it held for 30 days. Reminders go out a week, a day and
--     2 hours before it goes. Going Pro inside the 30 days releases every held prize.
--   * Codes have a wallet: ready, used, expired, and "Pro has saved you £X".
-- Everything tunable is a setting or a table, never code.

insert into public.settings (key, value, description, is_public) values
  ('pro.xp_multiplier_pct', '150', 'Hunter Pro XP, as a percentage of normal XP (150 = 1.5x)', true),
  ('pro.hold_days', '30', 'Days a free player''s prize is held for them to go Pro', true),
  ('rewards.codes_pro_only', 'true', 'Only Hunter Pro players get discount codes', true),
  ('rewards.require_phone', 'false', 'Players need a checked phone number before they get a code', false),
  ('pro.monthly_price_label', '"£4 a month"', 'Shown on the Hunter Pro sheet (the store sets the real price)', true),
  ('pro.annual_price_label', '"£45 a year"', 'Shown on the Hunter Pro sheet (the store sets the real price)', true)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Memberships
-- ---------------------------------------------------------------------------
create table public.pro_memberships (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- trial: in the free month. active: paid. grace: a payment failed, store is retrying.
  -- cancelled: won't renew, still Pro until expires_at. expired: over.
  status text not null check (status in ('trial', 'active', 'grace', 'cancelled', 'expired')),
  source text not null check (source in ('app_store', 'play_store', 'staff', 'promo')),
  product_id text,
  period text check (period is null or period in ('month', 'year')),
  started_at timestamptz not null default now(),
  expires_at timestamptz,                 -- null only for a staff grant with no end
  will_renew boolean not null default true,
  referral_code text,                     -- creator or partner code used when they joined
  paid_since timestamptz,                 -- first paid (non-trial) period, for creator payouts
  last_event_id text,
  updated_at timestamptz not null default now()
);
alter table public.pro_memberships enable row level security;
create policy pro_memberships_read on public.pro_memberships for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
revoke all on public.pro_memberships from anon;
revoke insert, update, delete on public.pro_memberships from authenticated;
create trigger audit_pro_memberships after insert or update or delete on public.pro_memberships
  for each row execute function public.write_audit();

-- Every store event we were sent, once (the webhook can repeat). Staff only.
create table public.pro_events (
  id bigint generated always as identity primary key,
  event_id text not null unique,
  user_id uuid references auth.users (id) on delete set null,
  kind text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.pro_events enable row level security;
create policy pro_events_read on public.pro_events for select using (public.has_staff_role());
revoke all on public.pro_events from anon;
revoke insert, update, delete on public.pro_events from authenticated;

/** Is this player Hunter Pro right now? */
create or replace function public.is_pro(player uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pro_memberships m
                 where m.user_id = player and m.status <> 'expired'
                   and (m.expires_at is null or m.expires_at > now()));
$$;
revoke execute on function public.is_pro(uuid) from public, anon;
grant execute on function public.is_pro(uuid) to authenticated;

/** XP after the Hunter Pro boost (rounded to a whole number). */
create or replace function public.pro_xp(base integer, player uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select case when public.is_pro(player)
              then round(coalesce(base, 0) * public.setting_int('pro.xp_multiplier_pct', 150) / 100.0)::int
              else coalesce(base, 0) end;
$$;
revoke execute on function public.pro_xp(integer, uuid) from public, anon, authenticated;

-- XP earned while Pro is marked, so the app can show "Pro boost +50".
alter table public.xp_events add column pro boolean not null default false;

-- ---------------------------------------------------------------------------
-- Prizes: level prizes, held prizes, wallet
-- ---------------------------------------------------------------------------
alter table public.rewards
  add column value_pence integer check (value_pence is null or value_pence between 0 and 1000000),
  add column code_days integer check (code_days is null or code_days between 1 and 730);
comment on column public.rewards.value_pence is 'Roughly what the prize is worth, for "Pro has saved you £X"';
comment on column public.rewards.code_days is 'A code expires this many days after it is given (null: the reward''s own end date)';

alter table public.reward_codes
  add column used_at timestamptz,
  add column used_by text check (used_by is null or used_by in ('player', 'retailer', 'staff')),
  add column expires_at timestamptz;

-- The level road: a prize at a level (Sam: level 2, then every 5 levels; set in Admin).
create table public.level_rewards (
  level integer primary key references public.levels (level) on delete cascade,
  reward_id bigint not null references public.rewards (id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.level_rewards enable row level security;
create policy level_rewards_read on public.level_rewards for select using (true);
create policy level_rewards_write on public.level_rewards for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.level_rewards from anon;
create trigger audit_level_rewards after insert or update or delete on public.level_rewards
  for each row execute function public.write_audit();

-- A prize kept for a free player for 30 days.
create table public.held_rewards (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  reward_id bigint not null references public.rewards (id) on delete cascade,
  source text not null check (source in ('level', 'quest')),
  level integer,
  quest_id bigint references public.quests (id) on delete set null,
  held_at timestamptz not null default now(),
  hold_until timestamptz not null,
  released_at timestamptz,
  expired_at timestamptz,
  unique (user_id, reward_id)
);
create index held_rewards_open_idx on public.held_rewards (hold_until) where released_at is null and expired_at is null;
alter table public.held_rewards enable row level security;
create policy held_rewards_read on public.held_rewards for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
revoke all on public.held_rewards from anon;
revoke insert, update, delete on public.held_rewards from authenticated;

-- Notifications about held prizes.
alter table public.player_notifications drop constraint player_notifications_kind_check;
alter table public.player_notifications add constraint player_notifications_kind_check
  check (kind in ('club_joined', 'prize_held', 'prize_expiring', 'prize_released'));
alter table public.player_notifications
  add column held_reward_id bigint references public.held_rewards (id) on delete cascade,
  add column stage text check (stage is null or stage in ('7d', '1d', '2h'));
create unique index player_notifications_held_once on public.player_notifications (held_reward_id, kind, coalesce(stage, ''))
  where held_reward_id is not null;

/**
 * Gives a player a reward. Discount codes go to Hunter Pro players; a free player's code is held for
 * them (30 days) and they are told. Physical rewards (the posted coin) go to everyone.
 */
create or replace function public.grant_reward(target_user uuid, target_reward bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  rw record;
  existing text;
  picked record;
  ship record;
  held record;
begin
  if not (coalesce(auth.role(), '') = 'service_role'
          or (session_user = 'postgres' and auth.uid() is null)
          or current_setting('padelhunt.trusted', true) = 'on'
          or public.has_staff_role(array['editor']::public.staff_role[])) then
    raise exception 'Rewards are only granted by the game' using errcode = '42501';
  end if;
  select * into rw from public.rewards where id = target_reward;
  if not found or not rw.active or (rw.expires_at is not null and rw.expires_at < now()) then
    return jsonb_build_object('result', 'unavailable');
  end if;
  if public.setting_bool('rewards.require_phone', false)
     and not exists (select 1 from public.phone_verifications where user_id = target_user) then
    return jsonb_build_object('result', 'needs_phone');
  end if;
  if rw.kind = 'physical' then
    insert into public.reward_shipments (reward_id, user_id) values (target_reward, target_user)
    on conflict (reward_id, user_id) do nothing;
    select id, status into ship from public.reward_shipments where reward_id = target_reward and user_id = target_user;
    return jsonb_build_object('result', case when ship.status = 'needs_address' then 'needs_address' else 'granted' end,
                              'shipment', ship.id, 'title', rw.title);
  end if;
  select code into existing from public.reward_codes where reward_id = target_reward and assigned_to = target_user;
  if existing is not null then
    return jsonb_build_object('result', 'already_given', 'code', existing);
  end if;
  -- Codes are a Hunter Pro prize: hold it for a free player.
  if (rw.pro_only or public.setting_bool('rewards.codes_pro_only', true)) and not public.is_pro(target_user) then
    insert into public.held_rewards (user_id, reward_id, source, level, quest_id, hold_until)
    values (target_user, target_reward,
            coalesce(nullif(current_setting('padelhunt.reward_source', true), ''), 'quest'),
            nullif(current_setting('padelhunt.reward_level', true), '')::int,
            nullif(current_setting('padelhunt.reward_quest', true), '')::bigint,
            now() + make_interval(days => public.setting_int('pro.hold_days', 30)))
    on conflict (user_id, reward_id) do nothing;
    select * into held from public.held_rewards where user_id = target_user and reward_id = target_reward;
    if held.expired_at is not null or held.hold_until <= now() then
      return jsonb_build_object('result', 'expired', 'title', rw.title);
    end if;
    insert into public.player_notifications (user_id, kind, held_reward_id)
    values (target_user, 'prize_held', held.id)
    on conflict do nothing;
    return jsonb_build_object('result', 'needs_pro', 'title', rw.title, 'hold_until', held.hold_until, 'held', held.id);
  end if;
  select id, code into picked from public.reward_codes
   where reward_id = target_reward and assigned_to is null
   order by id limit 1 for update skip locked;
  if not found then return jsonb_build_object('result', 'out_of_codes'); end if;
  update public.reward_codes
     set assigned_to = target_user, assigned_at = now(),
         expires_at = case when rw.code_days is not null then now() + make_interval(days => rw.code_days) else rw.expires_at end
   where id = picked.id;
  update public.held_rewards set released_at = now()
   where user_id = target_user and reward_id = target_reward and released_at is null;
  return jsonb_build_object('result', 'granted', 'code', picked.code, 'title', rw.title);
end $$;
revoke execute on function public.grant_reward(uuid, bigint) from public, anon;
grant execute on function public.grant_reward(uuid, bigint) to authenticated, service_role;

/** Quest rewards say which quest they came from, so a held prize can point back to it. */
create or replace function public.give_quest_reward(target_user uuid, q public.quests)
returns text language plpgsql security definer set search_path = '' as $$
declare res jsonb;
begin
  if q.reward_id is null then return null; end if;
  perform set_config('padelhunt.trusted', 'on', true);
  perform set_config('padelhunt.reward_source', 'quest', true);
  perform set_config('padelhunt.reward_quest', q.id::text, true);
  perform set_config('padelhunt.reward_level', '', true);
  res := public.grant_reward(target_user, q.reward_id);
  perform set_config('padelhunt.trusted', 'off', true);
  update public.quest_progress set reward_result = res ->> 'result', updated_at = now()
   where user_id = target_user and quest_id = q.id;
  return res ->> 'result';
end $$;
revoke execute on function public.give_quest_reward(uuid, public.quests) from public, anon, authenticated;

/** Gives the prize for reaching a level, if there is one. */
create or replace function public.give_level_reward(target_user uuid, reached integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  lr record;
  res jsonb;
begin
  select * into lr from public.level_rewards where level = reached and active;
  if not found then return null; end if;
  perform set_config('padelhunt.trusted', 'on', true);
  perform set_config('padelhunt.reward_source', 'level', true);
  perform set_config('padelhunt.reward_level', reached::text, true);
  perform set_config('padelhunt.reward_quest', '', true);
  res := public.grant_reward(target_user, lr.reward_id);
  perform set_config('padelhunt.trusted', 'off', true);
  return res ->> 'result';
end $$;
revoke execute on function public.give_level_reward(uuid, integer) from public, anon, authenticated;

-- Pro-only quests count for Pro players.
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
  pro boolean := public.is_pro(target_user);
begin
  for q in select * from public.quests where public.quest_is_live(quests) and (not pro_only or pro) loop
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
revoke execute on function public.refresh_quest_progress(uuid) from public, anon, authenticated;

-- XP: Pro boost on new XP, Double XP weeks on scans, and level prizes on new levels.
create or replace function public.sync_player_progress(target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  total_xp integer;
  new_level integer;
  pro boolean := public.is_pro(target_user);
  lv integer;
begin
  insert into public.xp_events (user_id, amount, reason, scan_id, multiplier, pro)
  select s.user_id,
         public.pro_xp(case when first_scan then public.setting_int('xp.new_club', 100)
                            else public.setting_int('xp.repeat_visit', 10) end, target_user),
         case when first_scan then 'new_club' else 'repeat_visit' end,
         s.id,
         public.club_boost_at(s.club_id, s.scanned_at),
         pro
  from (select s.*, s.id = min(s.id) over (partition by s.club_id) as first_scan
        from public.scans s where s.user_id = target_user and not s.flagged) s
  on conflict (scan_id) where scan_id is not null do nothing;

  delete from public.xp_events e using public.scans s
   where e.scan_id = s.id and s.flagged and e.user_id = target_user;

  insert into public.xp_events (user_id, amount, reason, quest_id, quest_step, pro)
  select target_user, public.pro_xp(xp, target_user), 'quest', quest_id, step, pro
    from public.quest_payouts(target_user) where xp > 0
  on conflict (user_id, quest_id, quest_step) where reason = 'quest' do nothing;

  insert into public.coin_events (user_id, amount, reason, quest_id, quest_step)
  select target_user, coins, 'quest', quest_id, step from public.quest_payouts(target_user) where coins > 0
  on conflict (user_id, quest_id, quest_step) where reason = 'quest' do nothing;

  select coalesce(sum(amount * multiplier), 0) into total_xp from public.xp_events where user_id = target_user;
  select coalesce(max(level), 1) into new_level from public.levels where xp_required <= total_xp;

  -- Each level pays its coins once; a level reached for the first time also gives its prize.
  for lv in
    with added as (
      insert into public.coin_events (user_id, amount, reason, level)
      select target_user, l.coins, 'level_up', l.level from public.levels l
      where l.level > 1 and l.level <= new_level
      on conflict (user_id, level) where reason = 'level_up' do nothing
      returning level
    ) select level from added order by level
  loop
    perform public.give_level_reward(target_user, lv);
  end loop;

  insert into public.player_progress as pp (user_id, xp, level, coins, updated_at)
  values (target_user, total_xp, new_level,
          (select coalesce(sum(amount), 0) from public.coin_events where user_id = target_user), now())
  on conflict (user_id) do update set xp = excluded.xp, level = excluded.level, coins = excluded.coins, updated_at = now();
end $$;
revoke execute on function public.sync_player_progress(uuid) from public, anon, authenticated;

/**
 * Hands a new Pro player every prize still held for them, and catches up their Pro-only quests.
 * Returns how many prizes were released.
 */
create or replace function public.release_held_rewards(target_user uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  h record;
  res jsonb;
  given integer := 0;
begin
  if not public.is_pro(target_user) then return 0; end if;
  for h in select * from public.held_rewards
           where user_id = target_user and released_at is null and expired_at is null and hold_until > now()
           order by held_at loop
    perform set_config('padelhunt.trusted', 'on', true);
    res := public.grant_reward(target_user, h.reward_id);
    perform set_config('padelhunt.trusted', 'off', true);
    if res ->> 'result' in ('granted', 'already_given') then
      update public.held_rewards set released_at = now() where id = h.id;
      if h.quest_id is not null then
        update public.quest_progress set reward_result = 'granted', updated_at = now()
         where user_id = target_user and quest_id = h.quest_id;
      end if;
      insert into public.player_notifications (user_id, kind, held_reward_id)
      values (target_user, 'prize_released', h.id) on conflict do nothing;
      given := given + 1;
    end if;
  end loop;
  perform public.refresh_quest_progress(target_user);
  return given;
end $$;
revoke execute on function public.release_held_rewards(uuid) from public, anon, authenticated;

/** The player asks for their held prizes (after going Pro, or to retry when codes ran out). */
create or replace function public.claim_held_rewards()
returns integer language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return public.release_held_rewards(uid);
end $$;
revoke execute on function public.claim_held_rewards() from public, anon;
grant execute on function public.claim_held_rewards() to authenticated;

/**
 * Runs every 15 minutes: ends held prizes past their 30 days and sends the reminders at a week,
 * a day and 2 hours before. Only the nearest reminder is sent, so a late run never sends three.
 */
create or replace function public.process_held_rewards()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ended integer;
  reminded integer;
begin
  update public.held_rewards set expired_at = now()
   where released_at is null and expired_at is null and hold_until <= now();
  get diagnostics ended = row_count;

  insert into public.player_notifications (user_id, kind, held_reward_id, stage)
  select h.user_id, 'prize_expiring', h.id,
         case when h.hold_until - now() <= interval '2 hours' then '2h'
              when h.hold_until - now() <= interval '1 day' then '1d'
              else '7d' end
  from public.held_rewards h
  where h.released_at is null and h.expired_at is null and h.hold_until > now()
    and h.hold_until - now() <= interval '7 days'
    and not public.is_pro(h.user_id)
  on conflict do nothing;
  get diagnostics reminded = row_count;
  return jsonb_build_object('ended', ended, 'reminded', reminded);
end $$;
revoke execute on function public.process_held_rewards() from public, anon, authenticated;

-- Run it on a schedule where pg_cron is available (it is on Supabase).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('padelhunt-held-rewards', '*/15 * * * *', 'select public.process_held_rewards()');
exception when others then
  raise notice 'pg_cron not available, held prizes need process_held_rewards() run another way: %', sqlerrm;
end $$;

-- Notifications carry the prize for prize notes.
create or replace function public.my_notifications(max_rows integer default 20)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
    select n.id, n.kind, n.created_at, c.slug as club_slug, c.name as club_name, c.town as club_town,
           n.stage, h.hold_until, h.level, r.title as reward_title, re.name as retailer
    from public.player_notifications n
    left join public.clubs c on c.id = n.club_id
    left join public.held_rewards h on h.id = n.held_reward_id
    left join public.rewards r on r.id = h.reward_id
    left join public.retailers re on re.id = r.retailer_id
    where n.user_id = (select auth.uid()) and n.read_at is null
      -- A reminder for a prize that has since been released or ended is old news.
      and (n.kind not in ('prize_held', 'prize_expiring') or (h.released_at is null and h.expired_at is null))
    order by n.created_at desc
    limit least(greatest(max_rows, 1), 100)
  ) x;
$$;

-- ---------------------------------------------------------------------------
-- Store events (RevenueCat webhook) and staff grants
-- ---------------------------------------------------------------------------

/**
 * Applies one RevenueCat webhook event. Called by the website's webhook route with the service key.
 * app_user_id is the player's PadelHunt user id. Returns what it did.
 */
create or replace function public.apply_pro_event(event jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ev_id text := event ->> 'id';
  kind text := upper(coalesce(event ->> 'type', ''));
  uid uuid;
  store text := upper(coalesce(event ->> 'store', ''));
  expires timestamptz := case when event ? 'expiration_at_ms' and event ->> 'expiration_at_ms' is not null
                              then to_timestamp((event ->> 'expiration_at_ms')::bigint / 1000.0) end;
  trial boolean := upper(coalesce(event ->> 'period_type', '')) = 'TRIAL';
  product text := event ->> 'product_id';
  referral text := nullif(btrim(coalesce(event #>> '{subscriber_attributes,referral_code,value}', '')), '');
  was_pro boolean;
  new_status text;
begin
  if not (coalesce(auth.role(), '') = 'service_role' or (session_user = 'postgres' and auth.uid() is null)) then
    raise exception 'Only the store webhook can change Hunter Pro' using errcode = '42501';
  end if;
  if ev_id is null then raise exception 'Event has no id' using errcode = '22023'; end if;
  begin
    uid := (event ->> 'app_user_id')::uuid;
  exception when others then
    uid := null;
  end;
  if uid is null or not exists (select 1 from auth.users where id = uid) then
    insert into public.pro_events (event_id, user_id, kind, payload) values (ev_id, null, kind, event)
    on conflict (event_id) do nothing;
    return jsonb_build_object('result', 'unknown_player');
  end if;
  insert into public.pro_events (event_id, user_id, kind, payload) values (ev_id, uid, kind, event)
  on conflict (event_id) do nothing;
  if not found then return jsonb_build_object('result', 'duplicate'); end if;

  was_pro := public.is_pro(uid);
  new_status := case
    when kind in ('INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION', 'SUBSCRIPTION_EXTENDED',
                  'TEMPORARY_ENTITLEMENT_GRANT')
      then case when trial then 'trial' else 'active' end
    when kind = 'CANCELLATION' then 'cancelled'
    when kind = 'BILLING_ISSUE' then 'grace'
    when kind = 'EXPIRATION' then 'expired'
    else null end;
  if new_status is null then return jsonb_build_object('result', 'ignored', 'type', kind); end if;

  insert into public.pro_memberships as m (user_id, status, source, product_id, period, expires_at, will_renew,
                                           referral_code, paid_since, last_event_id, updated_at)
  values (uid, new_status, case when store = 'PLAY_STORE' then 'play_store' else 'app_store' end, product,
          case when product ilike '%year%' or product ilike '%annual%' then 'year'
               when product is not null then 'month' end,
          expires, new_status not in ('cancelled', 'expired'), referral,
          case when new_status = 'active' then now() end, ev_id, now())
  on conflict (user_id) do update set
    status = excluded.status,
    source = excluded.source,
    product_id = coalesce(excluded.product_id, m.product_id),
    period = coalesce(excluded.period, m.period),
    expires_at = coalesce(excluded.expires_at, m.expires_at),
    will_renew = excluded.will_renew,
    referral_code = coalesce(m.referral_code, excluded.referral_code),
    paid_since = coalesce(m.paid_since, excluded.paid_since),
    -- A new purchase after an old membership ended starts a new membership.
    started_at = case when m.status = 'expired' and excluded.status in ('trial', 'active') then now() else m.started_at end,
    last_event_id = excluded.last_event_id,
    updated_at = now();

  if not was_pro and public.is_pro(uid) then
    perform public.release_held_rewards(uid);
  end if;
  return jsonb_build_object('result', 'applied', 'status', new_status);
end $$;
revoke execute on function public.apply_pro_event(jsonb) from public, anon, authenticated;
grant execute on function public.apply_pro_event(jsonb) to service_role;

/** Admins give or take away Hunter Pro by hand (testers, prizes, support). until null = take it away. */
create or replace function public.staff_set_pro(target_user uuid, until timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare was_pro boolean;
begin
  if not public.is_admin() then raise exception 'Only admins can give Hunter Pro' using errcode = '42501'; end if;
  was_pro := public.is_pro(target_user);
  if until is null or until <= now() then
    update public.pro_memberships set status = 'expired', expires_at = least(coalesce(expires_at, now()), now()),
           will_renew = false, updated_at = now()
     where user_id = target_user and source = 'staff';
    return jsonb_build_object('pro', public.is_pro(target_user));
  end if;
  insert into public.pro_memberships as m (user_id, status, source, expires_at, will_renew, updated_at)
  values (target_user, 'active', 'staff', until, false, now())
  on conflict (user_id) do update set
    status = 'active', expires_at = greatest(coalesce(m.expires_at, until), until),
    source = case when m.status = 'expired' or m.source = 'staff' then 'staff' else m.source end,
    updated_at = now();
  if not was_pro then perform public.release_held_rewards(target_user); end if;
  return jsonb_build_object('pro', public.is_pro(target_user));
end $$;
revoke execute on function public.staff_set_pro(uuid, timestamptz) from public, anon;
grant execute on function public.staff_set_pro(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- What the app reads
-- ---------------------------------------------------------------------------

/** The signed-in player's Hunter Pro state. */
create or replace function public.my_pro()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pro', public.is_pro(auth.uid()),
    'status', m.status,
    'period', m.period,
    'source', m.source,
    'expires_at', m.expires_at,
    'will_renew', m.will_renew,
    'multiplier', public.setting_int('pro.xp_multiplier_pct', 150) / 100.0,
    'monthly_label', (select value #>> '{}' from public.settings where key = 'pro.monthly_price_label'),
    'annual_label', (select value #>> '{}' from public.settings where key = 'pro.annual_price_label'),
    'held', (select count(*) from public.held_rewards h
             where h.user_id = auth.uid() and h.released_at is null and h.expired_at is null and h.hold_until > now()),
    'saved_pence', (select coalesce(sum(r.value_pence), 0) from public.reward_codes rc
                    join public.rewards r on r.id = rc.reward_id
                    where rc.assigned_to = auth.uid() and rc.used_at is not null))
  from (select 1) one
  left join public.pro_memberships m on m.user_id = auth.uid();
$$;
revoke execute on function public.my_pro() from public, anon;
grant execute on function public.my_pro() to authenticated;

/** The level road: every level with its XP, coins and prize, and where the player is on it. */
create or replace function public.level_road(max_level integer default 30)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'level', l.level, 'xp_required', l.xp_required, 'coins', l.coins, 'title', l.title,
           'reached', l.level <= coalesce(pp.level, 1),
           'prize', case when r.id is not null then jsonb_build_object(
              'title', r.title, 'retailer', re.name, 'details', r.details, 'value_pence', r.value_pence,
              'state', case
                when exists (select 1 from public.reward_codes rc where rc.reward_id = r.id and rc.assigned_to = auth.uid()) then 'claimed'
                when h.id is not null and h.released_at is null and h.expired_at is null and h.hold_until > now() then 'held'
                when h.id is not null and (h.expired_at is not null or h.hold_until <= now()) then 'missed'
                when l.level <= coalesce(pp.level, 1) then 'missed'
                else 'locked' end,
              'hold_until', h.hold_until) end)
           order by l.level), '[]'::jsonb)
  from public.levels l
  left join public.player_progress pp on pp.user_id = auth.uid()
  left join public.level_rewards lr on lr.level = l.level and lr.active
  left join public.rewards r on r.id = lr.reward_id and r.active
  left join public.retailers re on re.id = r.retailer_id
  left join public.held_rewards h on h.user_id = auth.uid() and h.reward_id = r.id
  where l.level <= greatest(max_level, coalesce(pp.level, 1) + 5);
$$;
revoke execute on function public.level_road(integer) from public, anon;
grant execute on function public.level_road(integer) to authenticated;

-- The wallet: codes with their state, plus prizes still held. New columns go at the end.
create or replace view public.my_rewards with (security_invoker = true) as
select rc.code, rc.assigned_at, r.title, r.details, r.terms, r.expires_at, re.name as retailer, re.website_url,
       rc.id, rc.used_at, coalesce(rc.expires_at, r.expires_at) as code_expires_at,
       case when rc.used_at is not null then 'used'
            when coalesce(rc.expires_at, r.expires_at) < now() then 'expired'
            else 'ready' end as state,
       r.value_pence, re.logo_path as retailer_logo
from public.reward_codes rc
join public.rewards r on r.id = rc.reward_id
join public.retailers re on re.id = r.retailer_id
where rc.assigned_to = (select auth.uid());

create view public.my_held_rewards with (security_invoker = true) as
select h.id, h.source, h.level, h.held_at, h.hold_until, r.title, r.details, r.value_pence,
       re.name as retailer, re.logo_path as retailer_logo, q.title as quest_title
from public.held_rewards h
join public.rewards r on r.id = h.reward_id
join public.retailers re on re.id = r.retailer_id
left join public.quests q on q.id = h.quest_id
where h.user_id = (select auth.uid()) and h.released_at is null and h.expired_at is null and h.hold_until > now();

/** The player marks a code used (or not used after all). */
create or replace function public.mark_reward_used(code_id bigint, used boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.reward_codes
     set used_at = case when used then coalesce(used_at, now()) end,
         used_by = case when used then coalesce(used_by, 'player') end
   where id = code_id and assigned_to = auth.uid();
  if not found then raise exception 'Code not found' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.mark_reward_used(bigint, boolean) from public, anon;
grant execute on function public.mark_reward_used(bigint, boolean) to authenticated;

/** Staff mark codes used from a retailer's order report. Returns how many matched. */
create or replace function public.staff_mark_codes_used(target_reward bigint, codes text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can do this' using errcode = '42501';
  end if;
  update public.reward_codes set used_at = coalesce(used_at, now()), used_by = 'retailer'
   where reward_id = target_reward and code = any (codes) and assigned_to is not null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.staff_mark_codes_used(bigint, text[]) from public, anon;
grant execute on function public.staff_mark_codes_used(bigint, text[]) to authenticated;

-- Staff report of every code given, for the retailer's monthly commission check. No player details.
create view public.reward_code_report with (security_invoker = true) as
select re.name as retailer, r.id as reward_id, r.title as reward, rc.code, rc.assigned_at, rc.used_at, rc.used_by,
       coalesce(rc.expires_at, r.expires_at) as expires_at
from public.reward_codes rc
join public.rewards r on r.id = rc.reward_id
join public.retailers re on re.id = r.retailer_id
where rc.assigned_to is not null;

-- Staff overview of Pro players (for Admin > Hunter Pro).
create view public.pro_report with (security_invoker = true) as
select m.user_id, p.handle::text as handle, m.status, m.source, m.period, m.started_at, m.expires_at,
       m.will_renew, m.referral_code, m.paid_since
from public.pro_memberships m
left join public.profiles p on p.id = m.user_id;

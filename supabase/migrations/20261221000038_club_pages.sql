-- Club pages round 2 (Sam, 21 Dec):
--   1. Two new club facts for the page: "courts from £x an hour" and a public phone number (both optional,
--      set by the club; the phone is only stored here when the club wants it shown to players).
--   2. The Club Crown runs by calendar month (UK time). Whoever tops a club's board at midnight on the
--      last day wins that month's Crown coin, plus the club's own prize if it set one. Free players can win.
--      Rules (shown in the app): one scan a day counts, a tie goes to whoever reached the score first,
--      and you need at least 4 scans in the month (setting crowns.min_visits).
--   3. Clubs can offer a monthly Crown prize (Playtomic wallet credit, a free court hour, a drink or merch,
--      or their own). PadelHunt never holds money for it: the winner shows a pass and the club gives it.
--   4. Crown pushes for players in a club's top 10: when they break in, mid-month, the start of the final
--      week, then 2 days and 1 day before the end. One push per moment, grouped across clubs, 09:00-21:00.
--   5. Players can report a problem with a club page. Reports go to PadelHunt staff; wrong info can be
--      passed to the club as a to-do (the player is never named to the club).
--   6. Passes: a club perk is ready on the day you scan in; a Crown prize waits until the end of the next month.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, description, is_public) values
  ('crowns.monthly', 'true', 'Club Crown runs by calendar month (false = rolling crowns.window_days)', true),
  ('crowns.pushes', 'true', 'Send Club Crown pushes to players in a club''s top 10', false),
  ('crowns.push_top', '10', 'Club Crown pushes go to players this high on a board', false),
  ('reports.daily_limit', '5', 'Club problem reports one player can send a day', false)
on conflict (key) do nothing;
-- 4 scans in the month to win (was 2 for the rolling crown), unless an admin already changed it.
update public.settings set value = '4' where key = 'crowns.min_visits' and value = '2'::jsonb;

-- ---------------------------------------------------------------------------
-- 1. New club facts
-- ---------------------------------------------------------------------------
alter table public.clubs
  add column price_from_pence integer check (price_from_pence is null or price_from_pence between 0 and 100000),
  add column public_phone text check (public_phone is null or public_phone ~ '^\+?[0-9][0-9 ()-]{5,19}$');
comment on column public.clubs.public_phone is
  'A phone number the club chose to show players. Private contact numbers never go here.';

-- ---------------------------------------------------------------------------
-- 2. Monthly Club Crown
-- ---------------------------------------------------------------------------

/** The first day of the UK calendar month a moment falls in. */
create or replace function public.uk_month(at timestamptz default now())
returns date language sql stable set search_path = '' as $$
  select date_trunc('month', (at at time zone 'Europe/London'))::date;
$$;
grant execute on function public.uk_month(timestamptz) to anon, authenticated;

/** When a UK month ends (midnight UK time at the start of the next month). */
create or replace function public.uk_month_end(month date)
returns timestamptz language sql stable set search_path = '' as $$
  select ((month + interval '1 month')::timestamp at time zone 'Europe/London');
$$;
grant execute on function public.uk_month_end(date) to anon, authenticated;

/**
 * Every player's visits at every club in one UK month, ranked. One scan a day counts. A tie goes to whoever
 * reached that score first (their last counted visit came earlier). Private players are left out.
 */
create or replace function public.club_month_ranks(target_month date)
returns table (club_id bigint, user_id uuid, visits integer, last_visit timestamptz, rnk integer)
language sql stable security definer set search_path = '' as $$
  with d as (
    select s.club_id, s.user_id, s.scan_day, min(s.scanned_at) as first_at
    from public.scans s
    where not s.flagged and s.scan_day >= target_month and s.scan_day < (target_month + interval '1 month')::date
      and public.board_visible(s.user_id)
    group by s.club_id, s.user_id, s.scan_day
  ), v as (
    select d.club_id, d.user_id, count(*)::int as visits, max(d.first_at) as last_visit
    from d group by d.club_id, d.user_id
  )
  select v.club_id, v.user_id, v.visits, v.last_visit,
         (row_number() over (partition by v.club_id order by v.visits desc, v.last_visit asc, v.user_id))::int
  from v;
$$;
revoke execute on function public.club_month_ranks(date) from public, anon, authenticated;

-- The live crown race follows the month (or the old rolling window if an admin turns monthly off).
create or replace function public.club_visit_ranks()
returns table (club_id bigint, user_id uuid, visits integer, last_visit timestamptz, rnk integer)
language sql stable security definer set search_path = '' as $$
  select * from public.club_month_ranks(public.uk_month()) where public.setting_bool('crowns.monthly', true)
  union all
  select * from (
    with v as (
      select s.club_id, s.user_id, count(distinct s.scan_day)::int as visits, max(s.scanned_at) as last_visit
      from public.scans s
      where not s.flagged
        and s.scan_day > (now() at time zone 'Europe/London')::date - public.setting_int('crowns.window_days', 90)
        and public.board_visible(s.user_id)
      group by s.club_id, s.user_id
    )
    select v.club_id, v.user_id, v.visits, v.last_visit,
           (row_number() over (partition by v.club_id order by v.visits desc, v.last_visit asc))::int
    from v
  ) rolling where not public.setting_bool('crowns.monthly', true);
$$;
revoke execute on function public.club_visit_ranks() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Crown prizes (set by the club) and winners
-- ---------------------------------------------------------------------------
create table public.club_crown_prizes (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs (id) on delete cascade,
  -- The first month this prize (or "no prize", when active is false) applies to. It carries on to later
  -- months until the club changes it.
  month date not null check (extract(day from month) = 1),
  active boolean not null default true,
  kind text not null default 'custom' check (kind in ('wallet_credit', 'free_hour', 'drink_merch', 'custom')),
  title text check (title is null or char_length(title) between 3 and 80),
  details text check (details is null or char_length(details) <= 200),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (club_id, month),
  check (not active or title is not null)
);
alter table public.club_crown_prizes enable row level security;
-- What a club offers is public (players see it on the Crown page).
create policy club_crown_prizes_read on public.club_crown_prizes for select using (true);
revoke insert, update, delete on public.club_crown_prizes from anon, authenticated;
create trigger audit_club_crown_prizes after insert or update or delete on public.club_crown_prizes
  for each row execute function public.write_audit();

/** The club's Crown prize for a month, or null when it offers none. */
create or replace function public.crown_prize_for(target_club bigint, target_month date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when p.active then jsonb_build_object('kind', p.kind, 'title', p.title, 'details', p.details) end
  from public.club_crown_prizes p
  where p.club_id = target_club and p.month <= target_month
  order by p.month desc limit 1;
$$;
grant execute on function public.crown_prize_for(bigint, date) to anon, authenticated;

/**
 * Sets (or switches off) a club's Crown prize. If players are already racing for a prize this month it stays
 * as promised and the change starts next month; otherwise it starts now. Club team or staff.
 */
create or replace function public.set_crown_prize(club_slug text, offer boolean, prize_kind text default 'custom',
                                                  prize_title text default null, prize_details text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cid bigint;
  this_month date := public.uk_month();
  starts date;
begin
  select id into cid from public.clubs where slug = club_slug;
  if cid is null then raise exception 'Club not found' using errcode = 'P0002'; end if;
  if not (public.is_club_member(cid) or public.has_staff_role(array['editor']::public.staff_role[])) then
    raise exception 'Only the club''s team can change this' using errcode = '42501';
  end if;
  if not public.club_has_crown(cid) then
    raise exception 'The Club Crown comes with the Gold plan' using errcode = 'P0001';
  end if;
  prize_title := nullif(trim(coalesce(prize_title, '')), '');
  prize_details := nullif(trim(coalesce(prize_details, '')), '');
  if offer and prize_title is null then raise exception 'Say what the prize is' using errcode = 'P0001'; end if;
  starts := case when public.crown_prize_for(cid, this_month) is null then this_month
                 else (this_month + interval '1 month')::date end;
  insert into public.club_crown_prizes (club_id, month, active, kind, title, details, updated_by)
  values (cid, starts, offer, coalesce(prize_kind, 'custom'), case when offer then prize_title end,
          case when offer then prize_details end, auth.uid())
  on conflict (club_id, month) do update set active = excluded.active, kind = excluded.kind, title = excluded.title,
    details = excluded.details, updated_by = excluded.updated_by, updated_at = now();
  return jsonb_build_object('starts', starts, 'now', public.crown_prize_for(cid, this_month),
                            'next', public.crown_prize_for(cid, (this_month + interval '1 month')::date));
end $$;
revoke execute on function public.set_crown_prize(text, boolean, text, text, text) from public, anon;
grant execute on function public.set_crown_prize(text, boolean, text, text, text) to authenticated;

create table public.crown_winners (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  user_id uuid not null references auth.users (id) on delete cascade,
  visits integer not null,
  -- The club's prize as it stood that month (null = Crown coin only).
  prize jsonb,
  -- Prize pass: show it at the desk by the end of the next month. The club marks it given.
  prize_until timestamptz,
  prize_given_at timestamptz,
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique (club_id, month)
);
create index crown_winners_user_idx on public.crown_winners (user_id, month desc);
alter table public.crown_winners enable row level security;
create policy crown_winners_read on public.crown_winners for select
  using (user_id = (select auth.uid()) or public.is_club_member(club_id) or public.has_staff_role());
revoke all on public.crown_winners from anon;
revoke insert, update, delete on public.crown_winners from authenticated;

-- Crown and report notes.
alter table public.player_notifications drop constraint player_notifications_kind_check;
alter table public.player_notifications add constraint player_notifications_kind_check
  check (kind in ('club_joined', 'prize_held', 'prize_expiring', 'prize_released',
                  'crown_won', 'crown_on_board', 'crown_nudge', 'report_fixed'));
alter table public.player_notifications drop constraint player_notifications_stage_check;
alter table public.player_notifications add constraint player_notifications_stage_check
  check (stage is null or stage in ('7d', '1d', '2h', 'mid', 'final_week', '2d', 'last_day'));
alter table public.player_notifications add column extra jsonb;
-- "Club joined" stays once per club; crown notes repeat month to month.
drop index public.player_notifications_once;
create unique index player_notifications_once on public.player_notifications (user_id, kind, club_id)
  where kind = 'club_joined';

/**
 * Crowns last month's winners (idempotent, run hourly so it fires just after UK midnight on the 1st).
 * The winner must have the minimum scans; clubs without a crown that month are skipped.
 */
create or replace function public.award_crowns()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  last_month date := (public.uk_month() - interval '1 month')::date;
  n integer;
begin
  with won as (
    insert into public.crown_winners (club_id, month, user_id, visits, prize, prize_until)
    select r.club_id, last_month, r.user_id, r.visits, public.crown_prize_for(r.club_id, last_month),
           case when public.crown_prize_for(r.club_id, last_month) is not null
                then public.uk_month_end((last_month + interval '1 month')::date) end
    from public.club_month_ranks(last_month) r
    where r.rnk = 1 and r.visits >= public.setting_int('crowns.min_visits', 4) and public.club_has_crown(r.club_id)
    on conflict (club_id, month) do nothing
    returning id, user_id, club_id
  )
  insert into public.player_notifications (user_id, kind, club_id, extra)
  select w.user_id, 'crown_won', w.club_id, jsonb_build_object('winner_id', w.id, 'month', last_month) from won w;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.award_crowns() from public, anon, authenticated;

/** A club's past Crown holders, newest first (public handles only). */
create or replace function public.club_crown_history(target_club bigint, max_rows integer default 6)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x ->> 'month' desc), '[]'::jsonb) from (
    select jsonb_build_object('month', w.month, 'handle', p.handle::text, 'visits', w.visits) as x
    from public.crown_winners w join public.profiles p on p.id = w.user_id
    where w.club_id = target_club and public.board_visible(w.user_id)
    order by w.month desc limit greatest(1, least(max_rows, 24))
  ) t;
$$;
revoke execute on function public.club_crown_history(bigint, integer) from public;
grant execute on function public.club_crown_history(bigint, integer) to anon, authenticated;

/**
 * The crown race at a club: the month, when it ends, the prize, the top players, rows around the signed-in
 * player when they're further down, past holders and the rules. Private players never appear.
 */
create or replace function public.club_crown_board_core(club_slug text, max_rows integer default 10)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cid bigint;
  cname text;
  need integer := public.setting_int('crowns.min_visits', 4);
  monthly boolean := public.setting_bool('crowns.monthly', true);
  month date := public.uk_month();
  board jsonb;
  near jsonb;
  holder record;
  mine record;
  my_visits integer;
  total integer;
  top_n integer := greatest(1, least(max_rows, 50));
begin
  select id, name into cid, cname from public.clubs where slug = club_slug and public.club_is_listed(status);
  if cid is null then return null; end if;

  create temp table if not exists crown_ranks (club_id bigint, user_id uuid, visits integer, last_visit timestamptz, rnk integer)
    on commit drop;
  delete from crown_ranks where true;
  insert into crown_ranks select * from public.club_visit_ranks() r where r.club_id = cid;
  select count(*)::int into total from crown_ranks;

  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', r.rnk, 'handle', p.handle::text, 'name', p.display_name, 'visits', r.visits,
           'me', r.user_id = uid, 'crown', r.rnk = 1 and r.visits >= need) order by r.rnk), '[]')
    into board
    from crown_ranks r join public.profiles p on p.id = r.user_id
   where r.rnk <= top_n;

  select r.user_id, r.visits, p.handle::text as handle into holder
    from crown_ranks r join public.profiles p on p.id = r.user_id
   where r.rnk = 1 and r.visits >= need;

  select r.rnk, r.visits into mine from crown_ranks r where uid is not null and r.user_id = uid;
  -- The player and the ones either side, when they're below the top rows.
  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', r.rnk, 'handle', p.handle::text, 'name', p.display_name, 'visits', r.visits,
           'me', r.user_id = uid, 'crown', false) order by r.rnk), '[]')
    into near
    from crown_ranks r join public.profiles p on p.id = r.user_id
   where mine.rnk is not null and mine.rnk > top_n and r.rnk between greatest(top_n + 1, mine.rnk - 1) and mine.rnk + 1;

  -- A private player still sees their own count, unranked.
  select count(distinct s.scan_day)::int into my_visits from public.scans s
   where uid is not null and s.user_id = uid and s.club_id = cid and not s.flagged
     and case when monthly then s.scan_day >= month
              else s.scan_day > (now() at time zone 'Europe/London')::date - public.setting_int('crowns.window_days', 90) end;

  return jsonb_build_object(
    'club', cname,
    'monthly', monthly,
    'month', month,
    'ends_at', public.uk_month_end(month),
    'window_days', public.setting_int('crowns.window_days', 90),
    'min_visits', need,
    'total', total,
    'prize', public.crown_prize_for(cid, month),
    'history', public.club_crown_history(cid, 6),
    'holder', case when holder.user_id is null then null
                   else jsonb_build_object('handle', holder.handle, 'visits', holder.visits, 'me', holder.user_id = uid) end,
    'rows', board,
    'near', coalesce(near, '[]'::jsonb),
    'me', case when uid is null then null else jsonb_build_object(
      'visits', coalesce(my_visits, 0),
      'rank', mine.rnk,
      'ranked', public.board_visible(uid),
      'holds', holder.user_id is not distinct from uid and holder.user_id is not null,
      -- scans needed to reach the top 10 (0 when already there)
      'to_top', case when mine.rnk is not null and mine.rnk <= public.setting_int('crowns.push_top', 10) then 0
                     else greatest(coalesce((select r.visits from crown_ranks r
                                             where r.rnk = public.setting_int('crowns.push_top', 10)), 0)
                                   - coalesce(my_visits, 0) + 1, 1) end,
      -- visits needed to take the crown (beat the holder, or reach the minimum)
      'to_crown', case when holder.user_id = uid then 0
                       when holder.user_id is null then greatest(need - coalesce(my_visits, 0), 0)
                       else holder.visits - coalesce(my_visits, 0) + 1 end) end);
end $$;
revoke execute on function public.club_crown_board_core(text, integer) from public, anon, authenticated;

/** Full-body and head pictures for a list of handles (the Crown podium). Same privacy as player_heads. */
create or replace function public.player_figures(handles text[])
returns table (handle text, head_path text, full_path text)
language sql stable security definer set search_path = '' as $$
  select p.handle::text, l.head_path, l.avatar_path
  from public.profiles p join public.player_looks l on l.user_id = p.id
  where p.handle = any (handles[1:200]) and (l.head_path is not null or l.avatar_path is not null)
    and (p.id = auth.uid() or p.is_public or p.id = any (public.friend_ids(auth.uid())));
$$;
revoke execute on function public.player_figures(text[]) from public, anon;
grant execute on function public.player_figures(text[]) to authenticated;

/** The signed-in player's Crown coins: one per club, with how many months they've won there. */
create or replace function public.my_crown_coins()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('club_id', c.id, 'slug', c.slug, 'name', c.name, 'wins', x.wins,
                                               'last_month', x.last_month) order by x.last_month desc), '[]'::jsonb)
  from (select club_id, count(*)::int as wins, max(month) as last_month
        from public.crown_winners where user_id = auth.uid() group by club_id) x
  join public.clubs c on c.id = x.club_id;
$$;
revoke execute on function public.my_crown_coins() from public, anon;
grant execute on function public.my_crown_coins() to authenticated;

/** A Crown win for the "You took the Crown" screen. The winner only. Marks it seen. */
create or replace function public.crown_win(winner bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w record; r jsonb;
begin
  select cw.*, c.slug, c.name, c.town into w
    from public.crown_winners cw join public.clubs c on c.id = cw.club_id
   where cw.id = winner and cw.user_id = auth.uid();
  if w.id is null then return null; end if;
  r := jsonb_build_object(
    'id', w.id, 'slug', w.slug, 'club', w.name, 'town', w.town, 'month', w.month, 'visits', w.visits,
    'prize', w.prize, 'prize_until', w.prize_until, 'prize_given_at', w.prize_given_at,
    'wins_here', (select count(*) from public.crown_winners x where x.club_id = w.club_id and x.user_id = w.user_id),
    'margin', w.visits - coalesce((select r2.visits from public.club_month_ranks(w.month) r2
                                   where r2.club_id = w.club_id and r2.rnk = 2), 0),
    'runner_up', (select p.handle::text from public.club_month_ranks(w.month) r2 join public.profiles p on p.id = r2.user_id
                  where r2.club_id = w.club_id and r2.rnk = 2));
  update public.crown_winners set seen_at = coalesce(seen_at, now()) where id = w.id;
  return r;
end $$;
revoke execute on function public.crown_win(bigint) from public, anon;
grant execute on function public.crown_win(bigint) to authenticated;

/** The newest Crown win the player hasn't seen yet (the app opens the win screen for it). */
create or replace function public.unseen_crown_win()
returns bigint language sql stable security definer set search_path = '' as $$
  select id from public.crown_winners where user_id = auth.uid() and seen_at is null order by month desc limit 1;
$$;
revoke execute on function public.unseen_crown_win() from public, anon;
grant execute on function public.unseen_crown_win() to authenticated;

/** Crown winners and their prizes for the club dashboard. Club team or staff. */
create or replace function public.club_crown_admin(club_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare cid bigint; this_month date := public.uk_month();
begin
  select id into cid from public.clubs where slug = club_slug;
  if cid is null then raise exception 'Club not found' using errcode = 'P0002'; end if;
  if not (public.is_club_member(cid) or public.has_staff_role()) then
    raise exception 'Only the club''s team can see this' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'has_crown', public.club_has_crown(cid),
    'now', public.crown_prize_for(cid, this_month),
    'next', public.crown_prize_for(cid, (this_month + interval '1 month')::date),
    'month', this_month,
    'ends_at', public.uk_month_end(this_month),
    'hunters', (select count(*) from public.club_month_ranks(this_month) r where r.club_id = cid),
    'top', coalesce((select jsonb_agg(jsonb_build_object('rank', r.rnk, 'handle', p.handle::text, 'visits', r.visits) order by r.rnk)
                     from public.club_month_ranks(this_month) r join public.profiles p on p.id = r.user_id
                     where r.club_id = cid and r.rnk <= 3), '[]'::jsonb),
    'winners', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'month', w.month, 'handle', p.handle::text,
                                                             'visits', w.visits, 'prize', w.prize, 'prize_until', w.prize_until,
                                                             'given_at', w.prize_given_at) order by w.month desc)
                         from public.crown_winners w join public.profiles p on p.id = w.user_id
                         where w.club_id = cid and w.month > this_month - interval '12 months'), '[]'::jsonb));
end $$;
revoke execute on function public.club_crown_admin(text) from public, anon;
grant execute on function public.club_crown_admin(text) to authenticated;

/** The club marks a winner's prize as given at the desk. */
create or replace function public.mark_crown_prize_given(winner bigint, given boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare cid bigint;
begin
  select club_id into cid from public.crown_winners where id = winner and prize is not null;
  if cid is null then raise exception 'Prize not found' using errcode = 'P0002'; end if;
  if not (public.is_club_member(cid) or public.has_staff_role(array['editor']::public.staff_role[])) then
    raise exception 'Only the club''s team can change this' using errcode = '42501';
  end if;
  update public.crown_winners set prize_given_at = case when given then now() end where id = winner;
end $$;
revoke execute on function public.mark_crown_prize_given(bigint, boolean) from public, anon;
grant execute on function public.mark_crown_prize_given(bigint, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Crown pushes
-- ---------------------------------------------------------------------------
create table public.push_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  crown boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.push_prefs enable row level security;
create policy push_prefs_read on public.push_prefs for select using (user_id = (select auth.uid()));
revoke all on public.push_prefs from anon;
revoke insert, update, delete on public.push_prefs from authenticated;

create or replace function public.set_push_prefs(crown boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into public.push_prefs (user_id, crown) values (auth.uid(), crown)
  on conflict (user_id) do update set crown = excluded.crown, updated_at = now();
end $$;
revoke execute on function public.set_push_prefs(boolean) from public, anon;
grant execute on function public.set_push_prefs(boolean) to authenticated;

/**
 * Queues Crown notes (pushed by send_pushes). Run hourly; acts only 09:00-21:00 UK time.
 *  - crown_on_board: the first time this month a player is in a club's top 10 (once per club per month).
 *  - crown_nudge: on the 15th (mid), 7 days before the end (final_week), 2 days before and on the last day.
 *    One note per player per moment, listing every club where they're in the top 10.
 */
create or replace function public.crown_nudges(at timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  local timestamp := at at time zone 'Europe/London';
  month date := public.uk_month(at);
  last_day date := ((month + interval '1 month')::date - 1);
  today date := local::date;
  top_n integer := public.setting_int('crowns.push_top', 10);
  moment text;
  n integer := 0;
  k integer;
begin
  if not public.setting_bool('crowns.pushes', true) then return 0; end if;
  if extract(hour from local) < 9 or extract(hour from local) >= 21 then return 0; end if;

  create temp table if not exists nudge_ranks (club_id bigint, user_id uuid, visits integer, last_visit timestamptz, rnk integer)
    on commit drop;
  delete from nudge_ranks where true;
  insert into nudge_ranks select r.* from public.club_month_ranks(month) r
   where r.rnk <= top_n and public.club_has_crown(r.club_id)
     and coalesce((select pp.crown from public.push_prefs pp where pp.user_id = r.user_id), true);

  -- Broke into the top 10 (not on the last two days, when the countdown note covers it).
  if today < last_day - 1 then
    insert into public.player_notifications (user_id, kind, club_id, extra)
    select r.user_id, 'crown_on_board', r.club_id,
           jsonb_build_object('month', month, 'rank', r.rnk, 'prize', public.crown_prize_for(r.club_id, month))
    from nudge_ranks r
    where not exists (select 1 from public.player_notifications x
                      where x.user_id = r.user_id and x.kind = 'crown_on_board' and x.club_id = r.club_id
                        and x.extra ->> 'month' = month::text);
    get diagnostics k = row_count; n := n + k;
  end if;

  moment := case when today = last_day then 'last_day'
                when today = last_day - 2 then '2d'
                when today = last_day - 7 then 'final_week'
                when extract(day from today) = 15 then 'mid' end;
  if moment is not null and extract(hour from local) >= 17 then
    insert into public.player_notifications (user_id, kind, stage, extra)
    select r.user_id, 'crown_nudge', moment, jsonb_build_object(
             'month', month,
             'days_left', last_day - today + 1,
             'clubs', jsonb_agg(jsonb_build_object(
               'slug', c.slug, 'name', c.name, 'rank', r.rnk, 'visits', r.visits,
               'gap', coalesce((select a.visits from public.club_month_ranks(month) a
                                where a.club_id = r.club_id and a.rnk = r.rnk - 1), r.visits) - r.visits,
               'ahead', (select p.handle::text from public.club_month_ranks(month) a join public.profiles p on p.id = a.user_id
                         where a.club_id = r.club_id and a.rnk = r.rnk - 1)) order by r.rnk))
    from nudge_ranks r join public.clubs c on c.id = r.club_id
    where not exists (select 1 from public.player_notifications x
                      where x.user_id = r.user_id and x.kind = 'crown_nudge' and x.stage = moment
                        and x.extra ->> 'month' = month::text)
    group by r.user_id;
    get diagnostics k = row_count; n := n + k;
  end if;
  return n;
end $$;
revoke execute on function public.crown_nudges(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Club problem reports
-- ---------------------------------------------------------------------------
create table public.club_reports (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  reason text not null check (reason in ('wrong_info', 'qr_missing', 'closed', 'media', 'other')),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'new' check (status in ('new', 'checking', 'sent_to_club', 'fixed', 'dismissed')),
  -- What PadelHunt asked the club to check (shown on the club's dashboard; the player is never named).
  club_message text check (club_message is null or char_length(club_message) <= 500),
  handled_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index club_reports_open_idx on public.club_reports (created_at desc) where status in ('new', 'checking', 'sent_to_club');
create index club_reports_club_idx on public.club_reports (club_id, created_at desc);
alter table public.club_reports enable row level security;
create policy club_reports_read on public.club_reports for select
  using (user_id = (select auth.uid()) or public.has_staff_role(array['moderator', 'editor']::public.staff_role[]));
revoke all on public.club_reports from anon;
revoke insert, update, delete on public.club_reports from authenticated;
create trigger audit_club_reports after insert or update or delete on public.club_reports
  for each row execute function public.write_audit();

/** A player reports a problem with a club page. */
create or replace function public.report_club(club_slug text, report_reason text, report_note text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid bigint; rid bigint;
begin
  if uid is null then raise exception 'Sign in to report a problem' using errcode = '42501'; end if;
  select id into cid from public.clubs where slug = club_slug and public.club_is_listed(status);
  if cid is null then raise exception 'Club not found' using errcode = 'P0002'; end if;
  if report_reason not in ('wrong_info', 'qr_missing', 'closed', 'media', 'other') then
    raise exception 'Pick what''s wrong' using errcode = 'P0001';
  end if;
  if (select count(*) from public.club_reports where user_id = uid and created_at > now() - interval '1 day')
     >= public.setting_int('reports.daily_limit', 5) then
    raise exception 'That''s a lot of reports today. Try again tomorrow.' using errcode = 'P0001';
  end if;
  insert into public.club_reports (club_id, user_id, reason, note)
  values (cid, uid, report_reason, nullif(left(trim(coalesce(report_note, '')), 500), ''))
  returning id into rid;
  return rid;
end $$;
revoke execute on function public.report_club(text, text, text) from public, anon;
grant execute on function public.report_club(text, text, text) to authenticated;

/** Staff move a report on: checking, send it to the club (with a message), fixed or dismissed. */
create or replace function public.handle_club_report(report bigint, new_status text, message text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if not public.has_staff_role(array['moderator', 'editor']::public.staff_role[]) then
    raise exception 'Staff only' using errcode = '42501';
  end if;
  if new_status not in ('new', 'checking', 'sent_to_club', 'fixed', 'dismissed') then
    raise exception 'Unknown status' using errcode = 'P0001';
  end if;
  message := nullif(trim(coalesce(message, '')), '');
  if new_status = 'sent_to_club' and message is null then
    raise exception 'Write what the club should check' using errcode = 'P0001';
  end if;
  update public.club_reports set status = new_status, club_message = coalesce(message, club_message),
         handled_by = auth.uid(), updated_at = now()
   where id = report returning * into r;
  if r.id is null then raise exception 'Report not found' using errcode = 'P0002'; end if;
  if new_status = 'fixed' and r.user_id is not null then
    insert into public.player_notifications (user_id, kind, club_id, extra)
    values (r.user_id, 'report_fixed', r.club_id, jsonb_build_object('report_id', r.id));
  end if;
end $$;
revoke execute on function public.handle_club_report(bigint, text, text) from public, anon;
grant execute on function public.handle_club_report(bigint, text, text) to authenticated;

/** Reports PadelHunt passed to a club, for its dashboard (who sent them is never included). */
create or replace function public.club_report_todos(club_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare cid bigint;
begin
  select id into cid from public.clubs where slug = club_slug;
  if cid is null then raise exception 'Club not found' using errcode = 'P0002'; end if;
  if not (public.is_club_member(cid) or public.has_staff_role()) then
    raise exception 'Only the club''s team can see this' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'message', r.club_message,
                                                       'sent_at', r.updated_at) order by r.updated_at desc)
                   from public.club_reports r where r.club_id = cid and r.status = 'sent_to_club'), '[]'::jsonb);
end $$;
revoke execute on function public.club_report_todos(text) from public, anon;
grant execute on function public.club_report_todos(text) to authenticated;

/** The club says it has fixed a report PadelHunt passed on. The player is told. */
create or replace function public.club_fixed_report(report bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select * into r from public.club_reports where id = report and status = 'sent_to_club';
  if r.id is null then raise exception 'Report not found' using errcode = 'P0002'; end if;
  if not (public.is_club_member(r.club_id) or public.has_staff_role(array['editor']::public.staff_role[])) then
    raise exception 'Only the club''s team can change this' using errcode = '42501';
  end if;
  update public.club_reports set status = 'fixed', updated_at = now() where id = r.id;
  if r.user_id is not null then
    insert into public.player_notifications (user_id, kind, club_id, extra)
    values (r.user_id, 'report_fixed', r.club_id, jsonb_build_object('report_id', r.id));
  end if;
end $$;
revoke execute on function public.club_fixed_report(bigint) from public, anon;
grant execute on function public.club_fixed_report(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Passes and the reviews summary
-- ---------------------------------------------------------------------------

/**
 * The signed-in player's passes:
 *  ready: club perks at clubs they scanned at today (a first-visit-only perk only on the first visit's day),
 *         and Crown prizes not yet given, until the end of the month after they won.
 *  later: perks at clubs they've bagged that wake up on their next scan there.
 */
create or replace function public.my_passes()
returns jsonb language sql stable security definer set search_path = '' as $$
  with today as (select (now() at time zone 'Europe/London')::date as d),
  visits as (
    select s.club_id, min(s.scan_day) as first_day, max(s.scanned_at) filter (where s.scan_day = (select d from today)) as today_at
    from public.scans s where s.user_id = auth.uid() and not s.flagged group by s.club_id
  ),
  perks as (
    select distinct on (p.club_id) p.club_id, p.title, p.details, p.first_scan_only
    from public.club_perks p where p.active and public.club_tier(p.club_id) is not null
    order by p.club_id, p.created_at desc
  )
  select jsonb_build_object(
    'ready', coalesce((
      select jsonb_agg(x order by x ->> 'at' desc) from (
        select jsonb_build_object('kind', 'perk', 'slug', c.slug, 'club', c.name, 'plan', public.club_tier(c.id),
                                  'title', pk.title, 'details', pk.details, 'at', v.today_at) as x
        from visits v join perks pk on pk.club_id = v.club_id join public.clubs c on c.id = v.club_id
        where v.today_at is not null and (not pk.first_scan_only or v.first_day = (select d from today))
        union all
        select jsonb_build_object('kind', 'crown', 'id', w.id, 'slug', c.slug, 'club', c.name, 'plan', public.club_tier(c.id),
                                  'title', w.prize ->> 'title', 'details', w.prize ->> 'details', 'month', w.month,
                                  'until', w.prize_until, 'at', w.created_at)
        from public.crown_winners w join public.clubs c on c.id = w.club_id
        where w.user_id = auth.uid() and w.prize is not null and w.prize_given_at is null and w.prize_until > now()
      ) t), '[]'::jsonb),
    'later', coalesce((
      select jsonb_agg(jsonb_build_object('slug', c.slug, 'club', c.name, 'plan', public.club_tier(c.id),
                                          'title', pk.title, 'details', pk.details) order by c.name)
      from visits v join perks pk on pk.club_id = v.club_id join public.clubs c on c.id = v.club_id
      where v.today_at is null and not pk.first_scan_only), '[]'::jsonb));
$$;
revoke execute on function public.my_passes() from public, anon;
grant execute on function public.my_passes() to authenticated;

/** How a club's published reviews split by star (Gold clubs only, as with the reviews themselves). */
create or replace function public.club_review_summary(target_club bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when public.club_takes_reviews(target_club) then jsonb_build_object(
    'count', count(*),
    'average', round(avg(r.overall)::numeric, 1),
    'stars', jsonb_build_array(count(*) filter (where r.overall = 5), count(*) filter (where r.overall = 4),
                               count(*) filter (where r.overall = 3), count(*) filter (where r.overall = 2),
                               count(*) filter (where r.overall = 1)),
    'replied', count(*) filter (where r.reply_body is not null)) end
  from public.club_reviews r where r.club_id = target_club;
$$;
grant execute on function public.club_review_summary(bigint) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Push wording for the new notes
-- ---------------------------------------------------------------------------
create or replace function public.ordinal(n integer)
returns text language sql immutable set search_path = '' as $$
  select n::text || case when n % 100 between 11 and 13 then 'th'
                         when n % 10 = 1 then 'st' when n % 10 = 2 then 'nd' when n % 10 = 3 then 'rd' else 'th' end;
$$;
grant execute on function public.ordinal(integer) to anon, authenticated;

create or replace function public.push_message(note_id bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case n.kind
    when 'club_joined' then jsonb_build_object(
      'title', 'A club you wanted just joined',
      'body', c.name || ' is collectable now. Go and bag it!',
      'url', '/club/' || c.slug)
    when 'prize_held' then jsonb_build_object(
      'title', 'Prize held for you',
      'body', r.title || coalesce(' from ' || re.name, '') || '. Go Hunter Pro to claim it.',
      'url', '/pro')
    when 'prize_expiring' then jsonb_build_object(
      'title', case n.stage when '7d' then 'Your prize goes in a week' when '1d' then 'Your prize goes tomorrow'
                            else 'Your prize goes in 2 hours' end,
      'body', r.title || coalesce(' from ' || re.name, '') || '. Claim it with Hunter Pro.',
      'url', '/pro')
    when 'prize_released' then jsonb_build_object(
      'title', 'Prize unlocked',
      'body', r.title || ' is waiting in Rewards.',
      'url', '/rewards')
    when 'crown_won' then jsonb_build_object(
      'title', 'You took the ' || c.name || ' Crown',
      'body', 'Your Crown coin is in your collection' ||
              case when cw.prize is not null then ', and ' || (cw.prize ->> 'title') || ' is waiting in Rewards.' else '.' end,
      'url', '/crown-win/' || (n.extra ->> 'winner_id'))
    when 'crown_on_board' then jsonb_build_object(
      'title', 'You''re on the board',
      'body', 'You''ve broken into the ' || c.name || ' top 10' ||
              case when n.extra -> 'prize' ->> 'title' is not null
                   then '. This month''s prize is ' || (n.extra -> 'prize' ->> 'title') || '.' else '. Keep it going.' end,
      'url', '/club/' || c.slug || '/crown')
    when 'crown_nudge' then (
      with f1 as (select n.extra -> 'clubs' -> 0 as f, jsonb_array_length(n.extra -> 'clubs') as k)
      select jsonb_build_object(
        'title', case n.stage when 'mid' then 'Halfway through the month'
                              when 'final_week' then 'Final week'
                              when '2d' then '2 days left'
                              else 'Last day for the Crown' end,
        'body', case
          when (select k from f1) > 1 then
            'You''re in the top 10 at ' || (select k from f1) || ' clubs, including ' || public.ordinal(((select f from f1) ->> 'rank')::int)
            || ' at ' || ((select f from f1) ->> 'name') || '. Keep it going.'
          when ((select f from f1) ->> 'rank')::int = 1 then
            'You hold the ' || ((select f from f1) ->> 'name') || ' Crown. Stay ahead to keep it.'
          when ((select f from f1) ->> 'gap')::int = 0 then
            'You''re ' || public.ordinal(((select f from f1) ->> 'rank')::int) || ' at ' || ((select f from f1) ->> 'name')
            || ', level with ' || coalesce((select f from f1) ->> 'ahead', 'the player above') || '. One scan puts you ahead.'
          else
            'You''re ' || public.ordinal(((select f from f1) ->> 'rank')::int) || ' at ' || ((select f from f1) ->> 'name') || ', '
            || ((select f from f1) ->> 'gap') || case when ((select f from f1) ->> 'gap')::int = 1 then ' scan' else ' scans' end
            || ' behind ' || public.ordinal(((select f from f1) ->> 'rank')::int - 1) || '.' end,
        'url', '/club/' || ((select f from f1) ->> 'slug') || '/crown'))
    when 'report_fixed' then jsonb_build_object(
      'title', 'Thanks for your report',
      'body', c.name || '''s page has been fixed.',
      'url', '/club/' || c.slug)
  end
  from public.player_notifications n
  left join public.clubs c on c.id = n.club_id
  left join public.held_rewards h on h.id = n.held_reward_id
  left join public.rewards r on r.id = h.reward_id
  left join public.retailers re on re.id = r.retailer_id
  left join public.crown_winners cw on cw.id = (n.extra ->> 'winner_id')::bigint
  where n.id = note_id;
$$;
revoke execute on function public.push_message(bigint) from public, anon, authenticated;

do $$
begin
  perform cron.schedule('padelhunt-crowns', '7 * * * *', 'select public.award_crowns(); select public.crown_nudges();');
exception when others then
  raise notice 'pg_cron not available, run award_crowns() and crown_nudges() hourly another way: %', sqlerrm;
end $$;

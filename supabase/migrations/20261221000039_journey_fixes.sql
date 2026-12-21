-- Fixes found by the end-to-end journey tests (21 Dec 2026).

-- 1. Club media uploads: the insert policy counted storage.objects inside its own policy, which
--    Postgres refuses ("infinite recursion detected in policy for relation objects"), so every
--    photo, logo and video upload failed. Count through a definer function instead.
/** Number of stored files in one club's media folder (for the 60-file cap). */
create or replace function public.club_media_file_count(target_club bigint)
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from storage.objects
   where bucket_id = 'club-media' and split_part(name, '/', 1) = target_club::text;
$$;
revoke all on function public.club_media_file_count(bigint) from public, anon;
grant execute on function public.club_media_file_count(bigint) to authenticated;

drop policy if exists club_media_insert on storage.objects;
create policy club_media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'club-media'
    and split_part(name, '/', 2) in ('photo', 'video', 'logo')
    and public.can_edit_club_media(public.club_media_folder_club(name))
    and public.club_media_file_count(public.club_media_folder_club(name)) < 60
  );

-- 2. Crowns leaderboard counts Crowns WON (crown_winners, month-end awards), not this month's
--    current leaders, so a win still counts on the 1st of the next month (when crowns.monthly is off,
--    crowns never reset and holders count as before). Rows with 0 never show;
--    a caller with 0 sees their place just below the last scorer.
create or replace function public.leaderboard(
  scope text default 'town', metric text default 'clubs', period text default 'month',
  area bigint default null, max_rows integer default 50)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  since date;
  target_area bigint;
  area_name text;
  rows_out jsonb;
  me record;
  above record;
begin
  if scope not in ('friends', 'town', 'uk') or metric not in ('clubs', 'visits', 'crowns')
     or period not in ('month', 'all') then
    raise exception 'Unknown leaderboard' using errcode = '22023';
  end if;
  if scope = 'friends' and uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  since := case when period = 'month'
                then date_trunc('month', (now() at time zone 'Europe/London'))::date
                else '2000-01-01'::date end;
  if scope = 'town' then
    target_area := coalesce(area, (select home_area_id from public.profiles where id = uid));
    if target_area is null then
      return jsonb_build_object('scope', scope, 'metric', metric, 'period', period, 'needs_home', true, 'rows', '[]'::jsonb);
    end if;
    select name into area_name from public.areas where id = target_area;
  end if;

  create temp table if not exists board_scores (user_id uuid primary key, score integer) on commit drop;
  delete from board_scores where true;

  insert into board_scores (user_id, score)
  select p.id,
         case metric
           when 'clubs' then (
             -- clubs bagged in the period (first ever scan of that club falls in it)
             select count(*)::int from (
               select s.club_id from public.scans s where s.user_id = p.id and not s.flagged
               group by s.club_id having min(s.scan_day) >= since) b)
           when 'visits' then (
             select count(*)::int from public.scans s
             where s.user_id = p.id and not s.flagged and s.scan_day >= since)
           else 0 end
  from public.profiles p
  where (public.board_visible(p.id) or p.id = uid)
    and case scope
          when 'friends' then p.id = uid or p.id = any (public.friend_ids(uid))
          when 'town' then p.home_area_id = target_area
          else true end;

  if metric = 'crowns' then
    update board_scores b set score = h.n
      from (select w.user_id, count(*)::int as n from public.crown_winners w
             where public.setting_bool('crowns.monthly', true)
               and w.month >= date_trunc('month', since)::date group by w.user_id
            -- Crowns that never reset (crowns.monthly off) have no month-end winners: count holders.
            union all
            select ch.user_id, count(*)::int from public.crown_holders() ch
             where not public.setting_bool('crowns.monthly', true) group by ch.user_id) h
     where h.user_id = b.user_id;
  end if;

  -- Zero scores only show for the caller, so boards don't fill with empty rows.
  delete from board_scores where score = 0 and user_id is distinct from uid;

  create temp table if not exists board_ranked (user_id uuid, score integer, rnk integer) on commit drop;
  delete from board_ranked where true;
  insert into board_ranked
  select b.user_id, b.score, (rank() over (order by b.score desc))::int from board_scores b where b.score > 0;
  -- A caller with nothing yet sits just below everyone who has scored, never at the top.
  insert into board_ranked
  select b.user_id, 0, (select count(*)::int + 1 from board_ranked) from board_scores b where b.score = 0;

  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', r.rnk, 'handle', p.handle::text, 'name', p.display_name, 'score', r.score,
           'me', r.user_id = uid) order by r.rnk, p.handle), '[]')
    into rows_out
    from (select * from board_ranked where score > 0 order by rnk limit greatest(1, least(max_rows, 100))) r
    join public.profiles p on p.id = r.user_id;

  select r.rnk, r.score into me from board_ranked r where uid is not null and r.user_id = uid;
  select r.score, p.handle::text as handle into above
    from board_ranked r join public.profiles p on p.id = r.user_id
   where me.rnk is not null and r.score > me.score order by r.score asc, p.handle limit 1;

  return jsonb_build_object(
    'scope', scope, 'metric', metric, 'period', period, 'area', area_name,
    'players', (select count(*) from board_ranked),
    'rows', rows_out,
    'me', case when uid is null or me.rnk is null then null else jsonb_build_object(
      'rank', me.rnk, 'score', me.score, 'ranked', public.board_visible(uid),
      'next_handle', above.handle, 'to_next', case when above.score is null then null else above.score - me.score + 1 end) end);
end $$;
revoke execute on function public.leaderboard(text, text, text, bigint, integer) from public;
grant execute on function public.leaderboard(text, text, text, bigint, integer) to anon, authenticated;

-- 3. My crowns (Me page): every club where the player has won the Crown, with the number of wins,
--    plus clubs they lead right now (leading_now = true) so the Me page can mark them.
drop function if exists public.my_crowns();
create function public.my_crowns()
returns table (club_id bigint, slug text, name text, town text, visits integer, wins integer, leading_now boolean)
language sql stable security definer set search_path = '' as $$
  with won as (
    select w.club_id, count(*)::int as wins from public.crown_winners w
     where w.user_id = auth.uid() and public.setting_bool('crowns.monthly', true) group by w.club_id),
  lead as (
    select h.club_id, h.visits from public.crown_holders() h where h.user_id = auth.uid())
  -- With crowns.monthly off there are no month-end wins: a crown held counts as one.
  select c.id, c.slug, c.name, c.town, coalesce(l.visits, 0),
         coalesce(w.wins, case when l.club_id is not null and not public.setting_bool('crowns.monthly', true) then 1 else 0 end),
         l.club_id is not null
    from public.clubs c
    left join won w on w.club_id = c.id
    left join lead l on l.club_id = c.id
   where w.club_id is not null or l.club_id is not null
   order by coalesce(w.wins, 0) desc, (l.club_id is not null) desc, c.name;
$$;
revoke execute on function public.my_crowns() from public, anon;
grant execute on function public.my_crowns() to authenticated;

-- 4. Notifications inbox: Crown nudges, "report fixed" and the rest were only reachable by push,
--    so a player with push off never saw them. The inbox lists the last 60 days with the same
--    wording the push uses.
/** The signed-in player's notifications, newest first, with title, body and the screen to open. */
create or replace function public.notification_inbox(max_rows integer default 40)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
    select n.id, n.kind, n.created_at, n.read_at is not null as read,
           m ->> 'title' as title, m ->> 'body' as body, m ->> 'url' as url
      from public.player_notifications n
      cross join lateral (select public.push_message(n.id) as m) pm
     where n.user_id = (select auth.uid())
       and n.created_at > now() - interval '60 days'
       and m is not null
     order by n.created_at desc
     limit least(greatest(max_rows, 1), 100)
  ) x;
$$;
revoke execute on function public.notification_inbox(integer) from public, anon;
grant execute on function public.notification_inbox(integer) to authenticated;

/** How many unread notifications the signed-in player has (for the bell's dot). */
create or replace function public.unread_notification_count()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.player_notifications
   where user_id = (select auth.uid()) and read_at is null and created_at > now() - interval '60 days';
$$;
revoke execute on function public.unread_notification_count() from public, anon;
grant execute on function public.unread_notification_count() to authenticated;

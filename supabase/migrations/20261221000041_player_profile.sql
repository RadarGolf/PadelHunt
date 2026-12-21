-- Player profile in the app (Sam, 21 Dec): tap any hunter in Friends, the feed, leaderboards or a
-- Club Crown to open their profile. Three views, decided by who is looking:
--   friend (or yourself): everything, plus head to head, recent activity and clubs bagged;
--   not a friend, public profile: stats and showcase, and how many clubs you both have;
--   private profile (or hidden after reports): icon and name only, with Send friend request.
-- Private players still never appear on public boards (Sam, 21 Dec). Signed-in players only.

/** Weeks in a row with at least one scan, counting back from this week (or last week if none yet). */
create or replace function public.week_streak(player uuid)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  wk date := date_trunc('week', (now() at time zone 'Europe/London'))::date;
  n integer := 0;
begin
  if not exists (select 1 from public.scans where user_id = player and not flagged and scan_day >= wk) then
    wk := wk - 7;
  end if;
  while exists (select 1 from public.scans
                 where user_id = player and not flagged and scan_day >= wk and scan_day < wk + 7) loop
    n := n + 1;
    wk := wk - 7;
    exit when n >= 520;
  end loop;
  return n;
end $$;
revoke execute on function public.week_streak(uuid) from public, anon, authenticated;

create or replace function public.player_profile(profile_handle text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  t public.profiles;
  rel text;
  sees boolean;
  area_name text;
  look record;
  month_start date := date_trunc('month', (now() at time zone 'Europe/London'))::date;
  out jsonb;
  stats jsonb;
  town_rank integer;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if profile_handle is null or profile_handle !~ '^[A-Za-z0-9_]{3,24}$' then return null; end if;
  select * into t from public.profiles where handle = profile_handle::extensions.citext;
  if not found or (t.held_at is not null and t.id <> uid) then return null; end if;

  select case
           when t.id = uid then 'me'
           when f.status = 'accepted' then 'friend'
           when f.requester = uid then 'outgoing'
           when f.addressee = uid then 'incoming'
           else 'none' end
    into rel
    from (select 1) one
    left join public.friendships f
      on (f.requester = uid and f.addressee = t.id) or (f.requester = t.id and f.addressee = uid);

  sees := rel in ('me', 'friend') or (t.is_public and t.public_hidden_at is null);
  select name into area_name from public.areas where id = t.home_area_id;
  select head_path, avatar_path into look from public.player_looks where user_id = t.id;

  out := jsonb_build_object(
    'handle', t.handle::text,
    'name', t.display_name,
    'area', area_name,
    'rel', rel,
    'private', not sees,
    'head_path', look.head_path);
  if not sees then return out; end if;

  -- Rank in their home town by clubs bagged (all time), only if they show on public boards.
  if t.home_area_id is not null and public.board_visible(t.id) then
    select r.rnk into town_rank from (
      select p.id, rank() over (order by count(distinct s.club_id) desc)::int as rnk
        from public.profiles p join public.scans s on s.user_id = p.id and not s.flagged
       where p.home_area_id = t.home_area_id and public.board_visible(p.id)
       group by p.id) r
     where r.id = t.id;
  end if;

  stats := jsonb_build_object(
    'clubs', (select count(distinct club_id)::int from public.scans where user_id = t.id and not flagged),
    'visits', (select count(*)::int from public.scans where user_id = t.id and not flagged),
    'quest_coins', (select count(*)::int from public.user_badges where user_id = t.id),
    'streak', public.week_streak(t.id),
    'crowns', (select count(*)::int from public.crown_winners where user_id = t.id),
    'town_rank', town_rank);

  out := out || jsonb_build_object(
    'full_path', look.avatar_path,
    'level', coalesce((select level from public.player_progress where user_id = t.id), 1),
    'pro', public.is_pro(t.id),
    'home_club', (select c.name from public.clubs c where c.id = t.home_club_id),
    'stats', stats,
    'showcase', coalesce((
      select jsonb_agg(jsonb_build_object('slug', b.slug, 'name', b.name, 'tier', b.tier) order by sc.slot)
        from public.profile_showcase sc join public.badges b on b.id = sc.badge_id
       where sc.user_id = t.id), '[]'::jsonb),
    'common', (select count(*)::int from (
                 select club_id from public.scans where user_id = t.id and not flagged
                 intersect
                 select club_id from public.scans where user_id = uid and not flagged) x));

  if rel not in ('me', 'friend') then return out; end if;

  out := out || jsonb_build_object(
    'head_to_head', jsonb_build_object(
      'clubs', jsonb_build_array(
        (select count(distinct club_id)::int from public.scans where user_id = uid and not flagged),
        stats -> 'clubs'),
      'month', jsonb_build_array(
        (select count(*)::int from public.scans where user_id = uid and not flagged and scan_day >= month_start),
        (select count(*)::int from public.scans where user_id = t.id and not flagged and scan_day >= month_start)),
      'crowns', jsonb_build_array(
        (select count(*)::int from public.crown_winners where user_id = uid),
        stats -> 'crowns'),
      -- Clubs they have that you don't: your easiest way past them.
      'theirs_only', (select count(*)::int from (
                 select club_id from public.scans where user_id = t.id and not flagged
                 except
                 select club_id from public.scans where user_id = uid and not flagged) x)),
    'recent', coalesce((
      select jsonb_agg(e order by (e ->> 'at') desc) from (
        (select jsonb_build_object('kind', 'club', 'title', 'Bagged ' || c.name || coalesce(', ' || c.town, ''),
                                  'slug', c.slug, 'at', b.first_at) as e
          from (select club_id, min(scanned_at) as first_at from public.scans
                 where user_id = t.id and not flagged group by club_id order by 2 desc limit 5) b
          join public.clubs c on c.id = b.club_id)
        union all
        (select jsonb_build_object('kind', 'quest', 'title', 'Finished ' || q.title, 'slug', q.slug, 'at', qp.completed_at)
          from public.quest_progress qp join public.quests q on q.id = qp.quest_id
         where qp.user_id = t.id and qp.completed_at is not null
         order by qp.completed_at desc limit 5)
        union all
        (select jsonb_build_object('kind', 'crown',
                                  'title', 'Won the ' || c.name || ' Crown for ' || to_char(w.month, 'FMMonth'),
                                  'slug', c.slug, 'at', w.created_at)
          from public.crown_winners w join public.clubs c on c.id = w.club_id
         where w.user_id = t.id order by w.created_at desc limit 5)) r
      ), '[]'::jsonb),
    'clubs', coalesce((
      select jsonb_agg(jsonb_build_object('slug', x.slug, 'name', x.name, 'tier', x.tier) order by x.visits desc, x.name)
        from (select c.slug, c.name, count(*) as visits,
                     case when count(*) >= public.club_badge_visits('gold') then 'gold'
                          when count(*) >= public.club_badge_visits('silver') then 'silver'
                          else 'bronze' end as tier
                from public.scans s join public.clubs c on c.id = s.club_id
               where s.user_id = t.id and not s.flagged
               group by c.slug, c.name
               order by count(*) desc, c.name limit 12) x), '[]'::jsonb));
  -- Keep the three newest events.
  out := jsonb_set(out, '{recent}', coalesce((
    select jsonb_agg(e) from (
      select e from jsonb_array_elements(out -> 'recent') e order by e ->> 'at' desc limit 3) z), '[]'::jsonb));
  return out;
end $$;
revoke execute on function public.player_profile(text) from public, anon;
grant execute on function public.player_profile(text) to authenticated;

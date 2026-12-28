-- Game day: a message when the game starts, and who has scanned in on the game's page.
-- Also counts games planned at clubs that haven't joined, for the sales list.

alter table public.games add column started_note_at timestamptz;

-- A new time means a new message.
create or replace function public.games_new_start()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.started_note_at := null;
  return new;
end $$;
revoke execute on function public.games_new_start() from public, anon, authenticated;
create trigger games_new_start before update of starts_at on public.games
  for each row when (new.starts_at is distinct from old.starts_at) execute function public.games_new_start();

alter table public.push_prefs add column friends boolean not null default true;

alter table public.player_notifications drop constraint player_notifications_kind_check;
alter table public.player_notifications add constraint player_notifications_kind_check
  check (kind in ('club_joined', 'prize_held', 'prize_expiring', 'prize_released',
                  'crown_won', 'crown_on_board', 'crown_nudge', 'report_fixed',
                  'crew_invite', 'crew_joined', 'crew_quest_done', 'crew_name_removed',
                  'game_invite', 'game_interest', 'game_in', 'game_out', 'game_changed', 'game_cancelled', 'game_tomorrow',
                  'game_on', 'friend_request', 'friend_accepted'));

/** Adds a crew, game or friend note, unless the player has switched that kind off. */
create or replace function public.add_note(player uuid, note_kind text, details jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.player_notifications (user_id, kind, extra)
  select player, note_kind, details
   where player is not null
     and not exists (select 1 from public.push_prefs p where p.user_id = player
                     and ((note_kind like 'crew%' and not p.crew) or (note_kind like 'game%' and not p.games)
                          or (note_kind like 'friend%' and not p.friends)));
$$;

/** Turn crew, game, friend or Crown notes on or off. */
create or replace function public.set_note_pref(topic text, wanted boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if topic not in ('crew', 'games', 'crown', 'friends') then raise exception 'Unknown setting' using errcode = 'P0001'; end if;
  insert into public.push_prefs (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  update public.push_prefs set crew = case when topic = 'crew' then wanted else crew end,
                               games = case when topic = 'games' then wanted else games end,
                               crown = case when topic = 'crown' then wanted else crown end,
                               friends = case when topic = 'friends' then wanted else friends end,
                               updated_at = now()
   where user_id = auth.uid();
end $$;

/**
 * As a game starts, tells everyone with a spot to scan the stand. Once per game, only where there is a coin,
 * and not to anyone who has already scanned in. A game found more than 30 minutes late is left alone.
 */
create or replace function public.game_start_notes(at timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  g record;
  p record;
  n integer := 0;
begin
  for g in update public.games gm set started_note_at = at from public.clubs c
            where c.id = gm.club_id and c.partner_status = 'active'
              and gm.cancelled_at is null and gm.started_note_at is null
              and gm.starts_at <= at and gm.starts_at > at - interval '30 minutes'
            returning gm.id, gm.club_id, (gm.starts_at at time zone 'Europe/London')::date as day loop
    for p in select gp.user_id from public.game_players gp
              where gp.game_id = g.id and gp.status = 'in'
                and not exists (select 1 from public.scans s
                                 where s.user_id = gp.user_id and s.club_id = g.club_id and s.scan_day = g.day) loop
      perform public.add_note(p.user_id, 'game_on', jsonb_build_object('game_id', g.id));
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.game_start_notes(timestamptz) from public, anon, authenticated;

do $do$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('padelhunt-game-start', '*/5 * * * *', 'select public.game_start_notes()');
exception when others then
  raise notice 'Game day messages are not scheduled: %', sqlerrm;
end $do$;

/** One game as this viewer may see it, as before, with who has scanned in. Null when they may not see it at all. */
create or replace function public.game_view(target_game uuid, viewer uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  g public.games;
  mine public.game_players;
  c record;
  taken integer;
  out jsonb;
begin
  select * into g from public.games where id = target_game;
  if not found then return null; end if;
  select * into mine from public.game_players where game_id = g.id and user_id = viewer;
  select slug, name, town, partner_status = 'active' as partner into c from public.clubs where id = g.club_id;
  taken := public.game_taken(g.id);
  out := jsonb_build_object(
    'id', g.id, 'day', (g.starts_at at time zone 'Europe/London')::date,
    'club', jsonb_build_object('slug', c.slug, 'name', c.name, 'town', c.town, 'can_scan', c.partner),
    'host', (select jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'head_path', l.head_path)
               from public.profiles p left join public.player_looks l on l.user_id = p.id where p.id = g.host),
    'my_status', mine.status, 'is_host', g.host = viewer, 'cancelled', g.cancelled_at is not null,
    'spots_left', greatest(g.spots - taken, 0));

  if mine.user_id is null or (mine.via = 'friend' and mine.status <> 'in') then
    -- A friend looking at the calendar: club and day, nothing more.
    if not (g.friends_can_see and g.cancelled_at is null and g.host = any (public.friend_ids(viewer))
            and public.board_visible(g.host)) then return null; end if;
    return out || jsonb_build_object('starts_at', null, 'full', false);
  end if;

  return out || jsonb_build_object(
    'full', true, 'starts_at', g.starts_at, 'spots', g.spots, 'note', g.note, 'booking_url', g.booking_url,
    'link_code', g.link_code, 'friends_can_see', g.friends_can_see,
    -- Someone who only has the link sees how many are coming, not who, until the host gives them a spot.
    'players', (
      select jsonb_agg(jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'me', p.id = viewer,
                                          'head_path', l.head_path, 'status', gp.status, 'booked', gp.booked, 'host', p.id = g.host,
                                          -- Scanned in at this club on the day of the game.
                                          'scanned', exists (select 1 from public.scans s
                                             where s.user_id = p.id and s.club_id = g.club_id and not s.flagged
                                               and s.scan_day = (g.starts_at at time zone 'Europe/London')::date))
                       order by array_position(array['in', 'interested', 'invited', 'out'], gp.status), gp.created_at)
        from public.game_players gp join public.profiles p on p.id = gp.user_id
        left join public.player_looks l on l.user_id = p.id
       where gp.game_id = g.id and (mine.via <> 'link' or mine.status = 'in' or gp.user_id in (viewer, g.host))),
    'guests', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'booked', x.booked,
                                                              'has_spot', x.has_spot) order by x.created_at)
                          from public.game_guests x
                         where x.game_id = g.id and (mine.via <> 'link' or mine.status = 'in')), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------------
-- Friend requests: tell the person asked, and the person who asked once they say yes.
-- ---------------------------------------------------------------------------
create or replace function public.friendship_notes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  other uuid;
begin
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and new.status = 'accepted') then
    -- Answered or taken back, so it's no longer news.
    update public.player_notifications set read_at = now()
     where user_id = old.addressee and kind = 'friend_request' and read_at is null
       and extra ->> 'by' = old.requester::text;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if uid is null or uid not in (new.requester, new.addressee) then return new; end if;
  other := case when uid = new.requester then new.addressee else new.requester end;
  if new.status = 'pending' and tg_op = 'INSERT' then
    -- Asking, taking it back and asking again only counts as news once a week.
    if not exists (select 1 from public.player_notifications
                    where user_id = other and kind = 'friend_request' and extra ->> 'by' = uid::text
                      and created_at > now() - interval '7 days') then
      perform public.add_note(other, 'friend_request', jsonb_build_object('by', uid));
    end if;
  elsif new.status = 'accepted' and (tg_op = 'INSERT' or old.status <> 'accepted') then
    perform public.add_note(other, 'friend_accepted', jsonb_build_object('by', uid));
  end if;
  return new;
end $$;
revoke execute on function public.friendship_notes() from public, anon, authenticated;
create trigger friendships_notes after insert or update of status or delete on public.friendships
  for each row execute function public.friendship_notes();

-- The words, with the three new kinds at the end.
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
    when 'crew_invite' then (
      select jsonb_build_object('title', 'You''re invited to a crew',
        'body', '@' || by.handle || ' wants you in ' || coalesce(cr.name, 'their crew') || '.', 'url', '/crew-invite')
      from public.crews cr join public.crew_invites ci on ci.crew_id = cr.id and ci.user_id = n.user_id
      where cr.id = (n.extra ->> 'crew_id')::bigint)
    when 'crew_joined' then (
      select jsonb_build_object('title', 'Your crew just grew',
        'body', '@' || by.handle || ' joined ' || coalesce(cr.name, 'your crew') || '.', 'url', '/crew')
      from public.crews cr where cr.id = (n.extra ->> 'crew_id')::bigint)
    when 'crew_quest_done' then jsonb_build_object(
      'title', 'Your crew finished a quest',
      'body', (n.extra ->> 'title') || ' is done, and you earned the coin.',
      'url', '/quest/' || (n.extra ->> 'quest'))
    when 'crew_name_removed' then jsonb_build_object(
      'title', 'Pick a new crew name',
      'body', 'Your crew''s name was taken down because it broke the rules.',
      'url', '/crew')
    when 'game_invite' then (
      select jsonb_build_object('title', 'You''re invited to play',
        'body', '@' || by.handle || ' has a game at ' || gc.name || ' on ' || public.game_when(g.starts_at) || '.',
        'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_interest' then (
      select jsonb_build_object(
        'title', case when (n.extra ->> 'booked')::boolean then 'A spot''s been booked' else 'Someone wants in' end,
        'body', coalesce('@' || by.handle::text, n.extra ->> 'guest')
                || case when (n.extra ->> 'booked')::boolean then ' says they''ve booked for your game at ' else ' is interested in your game at ' end
                || gc.name || '.',
        'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_out' then (
      select jsonb_build_object('title', 'A spot just opened up',
        'body', '@' || by.handle || ' can''t make your game at ' || gc.name || '.', 'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_in' then (
      select jsonb_build_object('title', 'You''re in',
        'body', 'You have a spot at ' || gc.name || ' on ' || public.game_when(g.starts_at) || '.', 'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_changed' then (
      select jsonb_build_object('title', 'Your game has changed',
        'body', 'It''s now at ' || gc.name || ' on ' || public.game_when(g.starts_at) || '.', 'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_cancelled' then (
      select jsonb_build_object('title', 'Game cancelled',
        'body', 'The game at ' || gc.name || ' on ' || public.game_when(g.starts_at) || ' is off.', 'url', '/calendar')
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid)
    when 'game_tomorrow' then (
      select jsonb_build_object('title', 'You''re playing tomorrow',
        'body', gc.name || ', ' || public.game_when(g.starts_at) || '. Scan in when you get there.', 'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'game_on' then (
      select jsonb_build_object('title', 'You''re on',
        'body', 'Scan the stand on the desk at ' || gc.name || '.', 'url', '/game/' || g.id)
      from public.games g join public.clubs gc on gc.id = g.club_id
      where g.id = (n.extra ->> 'game_id')::uuid and g.cancelled_at is null)
    when 'friend_request' then (
      select jsonb_build_object('title', 'New friend request',
        'body', '@' || by.handle || ' wants to be friends.', 'url', '/friends')
      from public.friendships f where f.requester = by.id and f.addressee = n.user_id and f.status = 'pending')
    when 'friend_accepted' then (
      select jsonb_build_object('title', 'You''ve got a new friend',
        'body', 'You and @' || by.handle || ' are friends now.', 'url', '/u/' || by.handle)
      from public.friendships f
      where f.status = 'accepted' and by.id in (f.requester, f.addressee) and n.user_id in (f.requester, f.addressee))
  end
  from public.player_notifications n
  left join public.clubs c on c.id = n.club_id
  left join public.held_rewards h on h.id = n.held_reward_id
  left join public.rewards r on r.id = h.reward_id
  left join public.retailers re on re.id = r.retailer_id
  left join public.crown_winners cw on cw.id = (n.extra ->> 'winner_id')::bigint
  left join public.profiles by on by.id = (n.extra ->> 'by')::uuid
  where n.id = note_id;
$$;

-- ---------------------------------------------------------------------------
-- Admin: games planned at clubs that haven't joined. Clubs and totals, never who planned them.
-- ---------------------------------------------------------------------------
create or replace function public.games_without_coin()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_staff_role() then raise exception 'Staff only' using errcode = '42501'; end if;
  return (
    with t as (
      select c.slug, c.name, c.town, count(*)::int as games, count(distinct g.host)::int as hosts,
             (select count(*)::int from public.club_wants w where w.club_id = c.id) as wants
        from public.games g join public.clubs c on c.id = g.club_id
       where g.created_at > now() - interval '30 days' and c.partner_status <> 'active'
       group by c.id, c.slug, c.name, c.town)
    select jsonb_build_object('games', coalesce(sum(games), 0),
             'clubs', coalesce((select jsonb_agg(to_jsonb(x)) from
                        (select * from t order by games desc, wants desc, name limit 20) x), '[]'::jsonb)) from t);
end $$;
revoke execute on function public.games_without_coin() from public, anon;
grant execute on function public.games_without_coin() to authenticated;

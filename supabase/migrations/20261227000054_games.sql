-- Games and the calendar: a planned visit to a club, who is coming, and one link to share.
-- Who sees what:
--   * people invited, people sent the link and people with a spot see the day and time;
--   * other friends see the club and the day only, and only when the host lets friends see it;
--   * someone opening the link without an account sees the club, the time and how many are in, never who;
--   * the booking link goes to the same people as the time, so an invite can be booked straight away.
-- We can't see bookings on other sites, so "booked" is only ever what a player tells the host.
-- Planning never earns anything: only scans pay XP and coins.

insert into public.settings (key, value, description, is_public) values
  ('games.max_upcoming', '30', 'Most upcoming games one player can host', false),
  ('games.max_guests', '20', 'Most people without an account who can say they are interested in one game', false)
on conflict (key) do nothing;

create table public.games (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references auth.users (id) on delete cascade,
  club_id bigint not null references public.clubs (id) on delete cascade,
  starts_at timestamptz not null,
  spots smallint not null default 4 check (spots between 2 and 16),
  friends_can_see boolean not null default false,
  note text check (note is null or char_length(note) <= 200),
  -- Where to book a spot. Any site: we store the link, we don't read it.
  booking_url text check (booking_url is null or (booking_url ~ '^https://[^\s<>"]+$' and char_length(booking_url) <= 500)),
  link_code text not null unique default public.random_code(20),
  cancelled_at timestamptz,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index games_host_idx on public.games (host, starts_at);
create index games_club_idx on public.games (club_id);
create index games_starts_idx on public.games (starts_at) where cancelled_at is null;
create trigger games_updated_at before update on public.games
  for each row execute function public.set_updated_at();

create table public.game_players (
  game_id uuid not null references public.games (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('invited', 'interested', 'in', 'out')),
  -- How they got here. A friend who spotted it on the calendar doesn't see the time until they have a spot.
  via text not null check (via in ('host', 'invite', 'link', 'friend')),
  booked boolean not null default false,   -- they say they've booked with the host's booking link
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (game_id, user_id)
);
create index game_players_user_idx on public.game_players (user_id, status);
create trigger game_players_updated_at before update on public.game_players
  for each row execute function public.set_updated_at();

-- People who tapped Interested on the shared link without having the app. A first name and nothing else.
create table public.game_guests (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 20),
  device uuid not null,   -- a random id made by their browser, so tapping twice counts once
  booked boolean not null default false,   -- they say they've booked
  has_spot boolean not null default false, -- the host gave them a spot
  created_at timestamptz not null default now(),
  unique (game_id, device)
);

/** How many spots are taken, by players and by guests the host has said yes to. */
create or replace function public.game_taken(target_game uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from public.game_players where game_id = target_game and status = 'in')
         + (select count(*)::int from public.game_guests where game_id = target_game and has_spot);
$$;
revoke execute on function public.game_taken(uuid) from public, anon, authenticated;

/** Is the signed-in player the host, or on the list, for this game? Safe to use in row rules. */
create or replace function public.on_game_list(target_game uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.game_players where game_id = target_game and user_id = (select auth.uid())
                   and (via <> 'friend' or status = 'in'));
$$;
revoke execute on function public.on_game_list(uuid) from public, anon;
grant execute on function public.on_game_list(uuid) to authenticated;

alter table public.games enable row level security;
alter table public.game_players enable row level security;
alter table public.game_guests enable row level security;
create policy games_read on public.games for select using (public.on_game_list(id));
-- Who else is coming depends on how you got there, so other people's rows only come from game_view().
create policy game_players_read on public.game_players for select using (user_id = (select auth.uid()));
create policy game_guests_read on public.game_guests for select
  using (exists (select 1 from public.games g where g.id = game_id and g.host = (select auth.uid())));
revoke all on public.games, public.game_players, public.game_guests from anon;
revoke insert, update, delete on public.games, public.game_players, public.game_guests from authenticated;
-- The browser id is only for counting.
revoke select on public.game_guests from authenticated;
grant select (id, game_id, name, created_at) on public.game_guests to authenticated;

/** "Saturday 16 January, 6pm" in UK time. */
create or replace function public.game_when(at timestamptz)
returns text language sql stable set search_path = '' as $$
  select to_char(t, 'FMDay FMDD FMMonth, ') ||
         case when extract(minute from t) = 0 then to_char(t, 'FMHH12am') else to_char(t, 'FMHH12:MIam') end
  from (select at at time zone 'Europe/London' as t) x;
$$;

/** One game as this viewer may see it. Null when they may not see it at all. */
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
                                          'head_path', l.head_path, 'status', gp.status, 'booked', gp.booked, 'host', p.id = g.host)
                       order by array_position(array['in', 'interested', 'invited', 'out'], gp.status), gp.created_at)
        from public.game_players gp join public.profiles p on p.id = gp.user_id
        left join public.player_looks l on l.user_id = p.id
       where gp.game_id = g.id and (mine.via <> 'link' or mine.status = 'in' or gp.user_id in (viewer, g.host))),
    'guests', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'booked', x.booked,
                                                              'has_spot', x.has_spot) order by x.created_at)
                          from public.game_guests x
                         where x.game_id = g.id and (mine.via <> 'link' or mine.status = 'in')), '[]'::jsonb));
end $$;
revoke execute on function public.game_view(uuid, uuid) from public, anon, authenticated;

create or replace function public.game_detail(game uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null then public.game_view(game, auth.uid()) end;
$$;
revoke execute on function public.game_detail(uuid) from public, anon;
grant execute on function public.game_detail(uuid) to authenticated;

/** Adds friends and crew mates to a game. Anyone else in the list is skipped. Returns how many were new. */
create or replace function public.add_game_invites(target_game uuid, inviter uuid, handles text[], whole_crew boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
  n integer := 0;
begin
  for who in
    select p.id from public.profiles p
     where p.id <> inviter
       and ((p.handle = any (coalesce(handles, '{}')::extensions.citext[])
             and (p.id = any (public.friend_ids(inviter)) or public.crew_of(p.id) = public.crew_of(inviter)))
            or (whole_crew and public.crew_of(p.id) = public.crew_of(inviter)))
     order by p.handle limit 40
  loop
    insert into public.game_players as gp (game_id, user_id, status, via) values (target_game, who, 'invited', 'invite')
    -- A friend who had already tapped Interested can now see the time.
    on conflict (game_id, user_id) do update set via = 'invite' where gp.via = 'friend';
    if found then
      n := n + 1;
      perform public.add_note(who, 'game_invite', jsonb_build_object('game_id', target_game, 'by', inviter));
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.add_game_invites(uuid, uuid, text[], boolean) from public, anon, authenticated;

/** What is wrong with a game's details, or null. */
create or replace function public.game_problem(starts timestamptz, game_note text, link text, player_spots integer)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when starts is null or starts < now() - interval '1 hour' then 'past'
    when starts > now() + interval '1 year' then 'too_far'
    when player_spots is null or player_spots not between 2 and 16 then 'spots'
    when char_length(coalesce(game_note, '')) > 200 or public.text_needs_review(nullif(btrim(game_note), '')) is not null then 'note'
    when nullif(btrim(link), '') is not null
         and (btrim(link) !~ '^https://[^\s<>"]+$' or char_length(btrim(link)) > 500) then 'booking_url'
  end;
$$;
revoke execute on function public.game_problem(timestamptz, text, text, integer) from public, anon, authenticated;

/** Plan a game. Returns {"result": "planned", "game": {...}} or {"result": why not}. */
create or replace function public.plan_game(
  club_slug text, starts timestamptz, player_spots integer default 4, invite text[] default '{}',
  whole_crew boolean default false, friends_can_see boolean default false, game_note text default null, link text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  club bigint;
  problem text;
  new_game uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then
    return jsonb_build_object('result', 'held');
  end if;
  select id into club from public.clubs c where c.slug = club_slug and public.club_is_listed(c.status);
  if club is null then return jsonb_build_object('result', 'no_club'); end if;
  problem := public.game_problem(starts, game_note, link, player_spots);
  if problem is not null then return jsonb_build_object('result', problem); end if;
  if (select count(*) from public.games g where g.host = uid and g.starts_at > now() and g.cancelled_at is null)
     >= public.setting_int('games.max_upcoming', 30) then return jsonb_build_object('result', 'too_many'); end if;
  insert into public.games (host, club_id, starts_at, spots, friends_can_see, note, booking_url)
  values (uid, club, starts, player_spots, coalesce(friends_can_see, false), nullif(btrim(game_note), ''), nullif(btrim(link), ''))
  returning id into new_game;
  insert into public.game_players (game_id, user_id, status, via) values (new_game, uid, 'in', 'host');
  perform public.add_game_invites(new_game, uid, invite, coalesce(whole_crew, false));
  return jsonb_build_object('result', 'planned', 'game', public.game_view(new_game, uid));
end $$;
revoke execute on function public.plan_game(text, timestamptz, integer, text[], boolean, boolean, text, text) from public, anon;
grant execute on function public.plan_game(text, timestamptz, integer, text[], boolean, boolean, text, text) to authenticated;

/** The host changes a game. Everyone with a spot or an invite is told when the club or time moves. */
create or replace function public.change_game(
  game uuid, club_slug text, starts timestamptz, player_spots integer, friends_can_see boolean,
  game_note text default null, link text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  uid uuid := auth.uid();
  g public.games;
  club bigint;
  problem text;
  p record;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into g from public.games where games.id = game and games.host = uid and games.cancelled_at is null for update;
  if not found then return jsonb_build_object('result', 'not_found'); end if;
  select c.id into club from public.clubs c where c.slug = club_slug and public.club_is_listed(c.status);
  if club is null then return jsonb_build_object('result', 'no_club'); end if;
  problem := public.game_problem(starts, game_note, link, player_spots);
  if problem is null and player_spots < public.game_taken(g.id) then
    problem := 'spots';
  end if;
  if problem is not null then return jsonb_build_object('result', problem); end if;
  update public.games set club_id = club, starts_at = starts, spots = player_spots,
         friends_can_see = coalesce(change_game.friends_can_see, false),
         note = nullif(btrim(game_note), ''), booking_url = nullif(btrim(link), ''),
         reminded_at = case when starts is distinct from g.starts_at then null else reminded_at end
   where games.id = g.id;
  if (club, starts) is distinct from (g.club_id, g.starts_at) then
    for p in select x.user_id from public.game_players x
              where x.game_id = g.id and x.status <> 'out' and x.user_id <> uid and (x.via <> 'friend' or x.status = 'in') loop
      perform public.add_note(p.user_id, 'game_changed', jsonb_build_object('game_id', g.id));
    end loop;
  end if;
  return jsonb_build_object('result', 'changed', 'game', public.game_view(g.id, uid));
end $$;
revoke execute on function public.change_game(uuid, text, timestamptz, integer, boolean, text, text) from public, anon;
grant execute on function public.change_game(uuid, text, timestamptz, integer, boolean, text, text) to authenticated;

create or replace function public.cancel_game(game uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  p record;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  update public.games set cancelled_at = now() where id = game and host = uid and cancelled_at is null;
  if not found then return 'not_found'; end if;
  for p in select user_id from public.game_players
            where game_id = game and status <> 'out' and user_id <> uid and (via <> 'friend' or status = 'in') loop
    perform public.add_note(p.user_id, 'game_cancelled', jsonb_build_object('game_id', game));
  end loop;
  return 'cancelled';
end $$;
revoke execute on function public.cancel_game(uuid) from public, anon;
grant execute on function public.cancel_game(uuid) to authenticated;

/** The host invites more people. */
create or replace function public.invite_to_game(game uuid, handles text[], whole_crew boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.games where id = game and host = uid and cancelled_at is null)
     or exists (select 1 from public.profiles where id = uid and held_at is not null) then return 0; end if;
  return public.add_game_invites(game, uid, handles, coalesce(whole_crew, false));
end $$;
revoke execute on function public.invite_to_game(uuid, text[], boolean) from public, anon;
grant execute on function public.invite_to_game(uuid, text[], boolean) to authenticated;

/**
 * Say 'in', 'interested', 'booked' or 'out'. Only invited players can take a spot themselves; others wait for the host.
 * 'booked' means they used the booking link: an invited player gets a spot if one is left, anyone else is put forward
 * to the host as booked. The answer says which happened: 'in' or 'interested'.
 */
create or replace function public.answer_game(game uuid, answer text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g public.games;
  mine public.game_players;
  says_booked boolean := answer = 'booked';
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if answer is null or answer not in ('in', 'interested', 'booked', 'out') then raise exception 'Unknown answer' using errcode = 'P0001'; end if;
  if answer <> 'out' and exists (select 1 from public.profiles where id = uid and held_at is not null) then return 'held'; end if;
  select * into g from public.games where id = game for update;
  if not found or public.game_view(game, uid) is null then return 'not_found'; end if;
  if g.cancelled_at is not null then return 'cancelled'; end if;
  if g.starts_at < now() - interval '3 hours' then return 'past'; end if;
  if g.host = uid then return 'host'; end if;
  select * into mine from public.game_players where game_id = game and user_id = uid;
  if mine.user_id is null and answer = 'out' then return 'out'; end if;
  if says_booked then
    -- Only people who can see the booking link can say they used it.
    if g.booking_url is null then return 'no_link'; end if;
    if mine.user_id is null or (mine.via = 'friend' and mine.status <> 'in') then return 'ask_host'; end if;
    answer := case when mine.status = 'in' or (mine.via = 'invite' and public.game_taken(game) < g.spots)
                   then 'in' else 'interested' end;
  end if;
  if answer = 'in' and mine.status is distinct from 'in' then
    if mine.via is distinct from 'invite' then return 'ask_host'; end if;
    if public.game_taken(game) >= g.spots then return 'full'; end if;
  end if;
  insert into public.game_players as gp (game_id, user_id, status, via) values (game, uid, answer, 'friend')
  on conflict (game_id, user_id) do update
     set status = excluded.status, booked = excluded.status <> 'out' and (gp.booked or says_booked);
  if says_booked and not mine.booked then
    perform public.add_note(g.host, 'game_interest', jsonb_build_object('game_id', game, 'by', uid, 'booked', true));
  elsif answer <> 'out' and mine.status is distinct from answer and coalesce(mine.status, 'invited') <> 'in' then
    perform public.add_note(g.host, 'game_interest', jsonb_build_object('game_id', game, 'by', uid));
  elsif answer = 'out' and mine.status = 'in' then
    perform public.add_note(g.host, 'game_out', jsonb_build_object('game_id', game, 'by', uid));
  end if;
  return answer;
end $$;
revoke execute on function public.answer_game(uuid, text) from public, anon;
grant execute on function public.answer_game(uuid, text) to authenticated;

/** The host gives someone a spot, or takes them off the list. */
create or replace function public.set_game_player(game uuid, player_handle text, has_spot boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g public.games;
  other uuid;
  was text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into g from public.games where id = game and host = uid and cancelled_at is null for update;
  if not found then return 'not_found'; end if;
  select gp.user_id, gp.status into other, was from public.game_players gp join public.profiles p on p.id = gp.user_id
   where gp.game_id = game and p.handle = ltrim(btrim(player_handle), '@')::extensions.citext;
  if other is null then return 'not_found'; end if;
  if other = uid then return 'host'; end if;
  if not has_spot then
    delete from public.game_players where game_id = game and user_id = other;
    return 'removed';
  end if;
  if was = 'in' then return 'in'; end if;
  -- An invite is a question: only someone who has said they're interested can be put in.
  if was <> 'interested' then return 'not_answered'; end if;
  if public.game_taken(game) >= g.spots then return 'full'; end if;
  update public.game_players set status = 'in' where game_id = game and user_id = other;
  perform public.add_note(other, 'game_in', jsonb_build_object('game_id', game));
  return 'in';
end $$;
revoke execute on function public.set_game_player(uuid, text, boolean) from public, anon;
grant execute on function public.set_game_player(uuid, text, boolean) to authenticated;

/** The host gives a guest a spot, or takes it back. */
create or replace function public.set_game_guest(guest bigint, gets_spot boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g public.games;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select gm.* into g from public.games gm join public.game_guests x on x.game_id = gm.id
   where x.id = guest and gm.host = uid and gm.cancelled_at is null for update of gm;
  if not found then return 'not_found'; end if;
  if not coalesce(gets_spot, false) then
    update public.game_guests set has_spot = false where id = guest;
    return 'interested';
  end if;
  if exists (select 1 from public.game_guests where id = guest and has_spot) then return 'in'; end if;
  if public.game_taken(g.id) >= g.spots then return 'full'; end if;
  update public.game_guests set has_spot = true where id = guest;
  return 'in';
end $$;
revoke execute on function public.set_game_guest(bigint, boolean) from public, anon;
grant execute on function public.set_game_guest(bigint, boolean) to authenticated;

/** The host takes a guest off the list. */
create or replace function public.remove_game_guest(guest bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from public.game_guests x using public.games g
   where x.id = guest and g.id = x.game_id and g.host = auth.uid() and auth.uid() is not null;
  return found;
end $$;
revoke execute on function public.remove_game_guest(bigint) from public, anon;
grant execute on function public.remove_game_guest(bigint) to authenticated;

/** A new link, so the old one stops working. */
create or replace function public.new_game_link(game uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare code text;
begin
  update public.games set link_code = public.random_code(20) where id = game and host = auth.uid() and auth.uid() is not null
  returning link_code into code;
  return code;
end $$;
revoke execute on function public.new_game_link(uuid) from public, anon;
grant execute on function public.new_game_link(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- The shared link. It works for a day after the game, then goes quiet.
-- ---------------------------------------------------------------------------

/** What the shared page shows to anyone with the link, signed in or not: counts, never names, and where to book. */
create or replace function public.game_link(code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'club', jsonb_build_object('slug', c.slug, 'name', c.name, 'town', c.town),
    'starts_at', g.starts_at, 'cancelled', g.cancelled_at is not null,
    'spots', g.spots,
    'in', public.game_taken(g.id),
    'booking_url', case when g.cancelled_at is null and g.starts_at > now() then g.booking_url end,
    'interested', (select count(*)::int from public.game_players where game_id = g.id and status = 'interested')
                  + (select count(*)::int from public.game_guests where game_id = g.id and not has_spot),
    -- Only for someone signed in who is already on the list.
    'game_id', case when public.on_game_list(g.id) then g.id end)
  from public.games g join public.clubs c on c.id = g.club_id
  where g.link_code = code and char_length(code) = 20 and g.starts_at > now() - interval '1 day';
$$;
revoke execute on function public.game_link(text) from public;
grant execute on function public.game_link(text) to anon, authenticated;

/** A signed-in player opens the link: they join the list as interested and can now see the game. */
create or replace function public.open_game_link(code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g public.games;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then
    return jsonb_build_object('result', 'held');
  end if;
  select * into g from public.games where link_code = code and starts_at > now() - interval '1 day' for update;
  if not found then return jsonb_build_object('result', 'not_found'); end if;
  if g.cancelled_at is not null then return jsonb_build_object('result', 'cancelled'); end if;
  if (select count(*) from public.game_players where game_id = g.id) >= 60 then return jsonb_build_object('result', 'full'); end if;
  insert into public.game_players as gp (game_id, user_id, status, via) values (g.id, uid, 'interested', 'link')
  on conflict (game_id, user_id) do update set via = 'link' where gp.via = 'friend';
  if found then
    perform public.add_note(g.host, 'game_interest', jsonb_build_object('game_id', g.id, 'by', uid));
  end if;
  return jsonb_build_object('result', 'ok', 'game', public.game_view(g.id, uid));
end $$;
revoke execute on function public.open_game_link(text) from public, anon;
grant execute on function public.open_game_link(text) to authenticated;

/** Someone without the app says they're interested, or that they've booked, and leaves a first name. */
create or replace function public.guest_interested(code text, guest_name text, device uuid, has_booked boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  g public.games;
  problem text := public.name_problem(guest_name, 20);
  says_booked boolean;
  known text;
begin
  if device is null then return 'not_found'; end if;
  select * into g from public.games where link_code = code and starts_at > now() for update;
  if not found then return 'not_found'; end if;
  if g.cancelled_at is not null then return 'cancelled'; end if;
  says_booked := coalesce(has_booked, false) and g.booking_url is not null;
  -- Interested first, booked a minute later: the same person, so tell the host once more and keep the first name.
  if says_booked then
    update public.game_guests x set booked = true
     where x.game_id = g.id and x.device = device and not x.booked returning x.name into known;
    if found then
      perform public.add_note(g.host, 'game_interest', jsonb_build_object('game_id', g.id, 'guest', known, 'booked', true));
      return 'ok';
    end if;
  end if;
  if exists (select 1 from public.game_guests x where x.game_id = g.id and x.device = device) then return 'already'; end if;
  if problem is not null then return problem; end if;
  if (select count(*) from public.game_guests x where x.game_id = g.id) >= public.setting_int('games.max_guests', 20) then
    return 'full';
  end if;
  insert into public.game_guests (game_id, name, device, booked)
  values (g.id, btrim(regexp_replace(guest_name, '\s+', ' ', 'g')), device, says_booked);
  perform public.add_note(g.host, 'game_interest',
                          jsonb_build_object('game_id', g.id, 'guest', btrim(regexp_replace(guest_name, '\s+', ' ', 'g')),
                                             'booked', says_booked));
  return 'ok';
end $$;
revoke execute on function public.guest_interested(text, text, uuid, boolean) from public;
grant execute on function public.guest_interested(text, text, uuid, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- The calendar
-- ---------------------------------------------------------------------------

/** Everything on the calendar between two days: my games, friends' games (day only) and clubs I bagged. */
create or replace function public.my_calendar(from_day date, to_day date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  people uuid[];
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if from_day is null or to_day is null or to_day < from_day or to_day - from_day > 62 then
    raise exception 'Pick up to two months' using errcode = '22023';
  end if;
  people := public.friend_ids(uid);
  return jsonb_build_object(
    'games', coalesce((
      select jsonb_agg(x.v order by x.starts_at) from (
        select g.starts_at, public.game_view(g.id, uid) as v
          from public.games g
         where g.starts_at >= (from_day::timestamp at time zone 'Europe/London')
           and g.starts_at < ((to_day + 1)::timestamp at time zone 'Europe/London')
           and g.cancelled_at is null
           and (exists (select 1 from public.game_players gp where gp.game_id = g.id and gp.user_id = uid and gp.status <> 'out')
                or (g.friends_can_see and g.host = any (people)
                    and not exists (select 1 from public.game_players gp
                                     where gp.game_id = g.id and gp.user_id = uid and gp.status = 'out')))
         order by g.starts_at limit 200) x
       where x.v is not null), '[]'::jsonb),
    'scans', coalesce((
      select jsonb_agg(jsonb_build_object('day', s.scan_day, 'slug', c.slug, 'name', c.name,
                                          'new', not exists (select 1 from public.scans b where b.user_id = uid and not b.flagged
                                                              and b.club_id = s.club_id and b.scan_day < s.scan_day))
                       order by s.scan_day, s.id)
        from public.scans s join public.clubs c on c.id = s.club_id
       where s.user_id = uid and not s.flagged and s.scan_day between from_day and to_day), '[]'::jsonb));
end $$;
revoke execute on function public.my_calendar(date, date) from public, anon;
grant execute on function public.my_calendar(date, date) to authenticated;

-- When two club listings are merged, games follow the one that is kept.
create or replace function public.move_games_on_merge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.games set club_id = new.merged_into where club_id = new.id;
  return new;
end $$;
revoke execute on function public.move_games_on_merge() from public, anon, authenticated;
create trigger clubs_move_games_on_merge after update of merged_into on public.clubs
  for each row when (new.merged_into is not null and new.merged_into is distinct from old.merged_into)
  execute function public.move_games_on_merge();

/** Tells everyone with a spot that they play tomorrow (from 9am the day before), and clears out old guest names. */
create or replace function public.game_jobs(at timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  local_now timestamp := at at time zone 'Europe/London';
  g record;
  p record;
  n integer := 0;
begin
  delete from public.game_guests x using public.games gm where gm.id = x.game_id and gm.starts_at < at - interval '30 days';
  if extract(hour from local_now) < 9 or extract(hour from local_now) >= 21 then return 0; end if;
  for g in update public.games set reminded_at = at
            where cancelled_at is null and reminded_at is null
              and (starts_at at time zone 'Europe/London')::date = local_now::date + 1
              and created_at < at - interval '3 hours'   -- no reminder for a game only just planned
            returning id loop
    for p in select user_id from public.game_players where game_id = g.id and status = 'in' loop
      perform public.add_note(p.user_id, 'game_tomorrow', jsonb_build_object('game_id', g.id));
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.game_jobs(timestamptz) from public, anon, authenticated;

do $do$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('padelhunt-games', '20 * * * *', 'select public.game_jobs()');
exception when others then
  raise notice 'Game reminders are not scheduled: %', sqlerrm;
end $do$;

-- ---------------------------------------------------------------------------
-- The words for crew and game notes, added to the ones already there.
-- ---------------------------------------------------------------------------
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

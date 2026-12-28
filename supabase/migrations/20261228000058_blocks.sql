-- Blocking. Neither player can then add, invite or open the other. Only the blocker can see that it happened:
-- to the other player it looks as if there's nobody there.

create table public.blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index blocks_blocked_idx on public.blocks (blocked);
alter table public.blocks enable row level security;
create policy blocks_read on public.blocks for select using (blocker = (select auth.uid()));
revoke all on public.blocks from anon;
revoke insert, update, delete on public.blocks from authenticated;

/** Has either of these two blocked the other? */
create or replace function public.blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;
revoke execute on function public.blocked_between(uuid, uuid) from public, anon, authenticated;

/**
 * Block a player. Ends a friendship or request, takes back crew invites, and takes each of you off games
 * the other is hosting. Returns 'blocked', 'blocked_crew' when you're still in the same crew (nobody is
 * moved out of a crew without being asked), 'self' or 'not_found'.
 */
create or replace function public.block_player(target_handle text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  other uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select id into other from public.profiles where handle operator(extensions.=) ltrim(btrim(target_handle), '@')::extensions.citext;
  if other is null then return 'not_found'; end if;
  if other = uid then return 'self'; end if;
  if (select count(*) from public.blocks where blocker = uid) >= 1000 then return 'too_many'; end if;
  insert into public.blocks (blocker, blocked) values (uid, other) on conflict do nothing;
  delete from public.friendships
   where (requester = uid and addressee = other) or (requester = other and addressee = uid);
  delete from public.crew_invites
   where (invited_by = uid and user_id = other) or (invited_by = other and user_id = uid);
  delete from public.game_players gp using public.games g
   where g.id = gp.game_id and g.starts_at > now()
     and ((g.host = uid and gp.user_id = other) or (g.host = other and gp.user_id = uid));
  delete from public.player_notifications
   where (user_id = uid and extra ->> 'by' = other::text) or (user_id = other and extra ->> 'by' = uid::text);
  return case when public.crew_of(uid) = public.crew_of(other) then 'blocked_crew' else 'blocked' end;
end $$;
revoke execute on function public.block_player(text) from public, anon;
grant execute on function public.block_player(text) to authenticated;

create or replace function public.unblock_player(target_handle text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from public.blocks b using public.profiles p
   where b.blocker = auth.uid() and p.id = b.blocked and p.handle operator(extensions.=) ltrim(btrim(target_handle), '@')::extensions.citext;
  return found;
end $$;
revoke execute on function public.unblock_player(text) from public, anon;
grant execute on function public.unblock_player(text) to authenticated;

/** Everyone the signed-in player has blocked, newest first. */
create or replace function public.my_blocks()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'head_path', l.head_path)
                            order by b.created_at desc), '[]'::jsonb)
    from public.blocks b join public.profiles p on p.id = b.blocked
    left join public.player_looks l on l.user_id = p.id
   where b.blocker = (select auth.uid()) and p.handle is not null;
$$;
revoke execute on function public.my_blocks() from public, anon;
grant execute on function public.my_blocks() to authenticated;

-- However a friendship or a spot in a game comes about, it can't be between two players who are blocked.
create or replace function public.skip_blocked_friend()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  return case when public.blocked_between(new.requester, new.addressee) then null else new end;
end $$;
revoke execute on function public.skip_blocked_friend() from public, anon, authenticated;
create trigger friendships_skip_blocked before insert on public.friendships
  for each row execute function public.skip_blocked_friend();

create or replace function public.skip_blocked_player()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  return case when public.blocked_between(new.user_id, (select host from public.games where id = new.game_id))
              then null else new end;
end $$;
revoke execute on function public.skip_blocked_player() from public, anon, authenticated;
create trigger game_players_skip_blocked before insert on public.game_players
  for each row execute function public.skip_blocked_player();

-- Asking to be friends: a player who blocked you looks like nobody; one you blocked says so.
alter function public.send_friend_request(text) rename to send_friend_request_core;
revoke execute on function public.send_friend_request_core(text) from public, anon, authenticated;
/** Ask a player to be friends. As before, plus 'blocked' when you've blocked them. */
create or replace function public.send_friend_request(target_handle text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  other uuid;
  spelled text;   -- their username as they write it, whatever capitals were typed
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select id, handle::text into other, spelled from public.profiles where handle operator(extensions.=) ltrim(btrim(target_handle), '@')::extensions.citext;
  if exists (select 1 from public.blocks where blocker = auth.uid() and blocked = other) then return 'blocked'; end if;
  if exists (select 1 from public.blocks where blocker = other and blocked = auth.uid()) then return 'not_found'; end if;
  return public.send_friend_request_core(coalesce(spelled, target_handle));
end $$;
revoke execute on function public.send_friend_request(text) from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;

alter function public.player_profile(text) rename to player_profile_core;
revoke execute on function public.player_profile_core(text) from public, anon, authenticated;
/** A player's page, as before. Someone you blocked is only a name; someone who blocked you isn't there. */
create or replace function public.player_profile(profile_handle text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p record;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if profile_handle is null or profile_handle !~ '^[A-Za-z0-9_]{3,24}$' then return null; end if;
  select id, handle, display_name into p from public.profiles where handle operator(extensions.=) profile_handle::extensions.citext;
  if exists (select 1 from public.blocks where blocker = p.id and blocked = auth.uid()) then return null; end if;
  if exists (select 1 from public.blocks where blocker = auth.uid() and blocked = p.id) then
    return jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'area', null, 'rel', 'blocked',
                              'private', true, 'head_path', null);
  end if;
  return public.player_profile_core(coalesce(p.handle::text, profile_handle));
end $$;
revoke execute on function public.player_profile(text) from public, anon;
grant execute on function public.player_profile(text) to authenticated;

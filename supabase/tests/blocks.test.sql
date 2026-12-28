begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Players a to d. a and b are friends; c and d are strangers to everyone.
create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000d00' || who || '0')::uuid;
$$;
insert into auth.users (id, email) select pg_temp.id(x), 'day-' || x || '@test.local' from unnest(array['a','b','c','d']) x;
update public.profiles set handle = 'day_' || substr(id::text, 35, 1), is_public = true
 where id in (select pg_temp.id(x) from unnest(array['a','b','c','d']) x);
insert into public.friendships (requester, addressee, status, accepted_at) values (pg_temp.id('a'), pg_temp.id('b'), 'accepted', now());
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.notes(who text, k text) returns integer language sql security definer as $$
  select count(*)::int from public.player_notifications where user_id = pg_temp.id(who) and kind = k;
$$;
grant execute on function pg_temp.notes(text, text) to authenticated;
create temp table ids as select row_number() over (order by tour_ref) as n, id, slug, name, location from public.clubs where tour_ref in ('C001','C002','C003');
grant select on ids to authenticated;
create function pg_temp.game() returns uuid language sql security definer as $$ select id from public.games limit 1 $$;
create function pg_temp.code() returns text language sql security definer as $$ select link_code from public.games limit 1 $$;
grant execute on function pg_temp.game(), pg_temp.code() to authenticated;

set local role authenticated;
select pg_temp.act('a');
select is(public.create_crew('Net Results'), 'created', 'a starts a crew');
select is(public.invite_to_crew('day_b'), 'invited', 'and asks b');
select is(public.plan_game((select slug from ids where n = 1), now() + interval '1 day', 4, array['day_b']) ->> 'result', 'planned', 'and plans a game with b');

-- Blocking ends everything between them ------------------------------------------------
select pg_temp.act('b');
select is(public.block_player('@DAY_A'), 'blocked', 'b blocks a');
select is(public.block_player('day_a'), 'blocked', 'twice is fine');
select is(public.block_player('day_b'), 'self', 'not yourself');
select is(public.block_player('nobody_here'), 'not_found', 'or nobody');
select is((select count(*)::int from public.my_friends()), 0, 'no longer friends');
select is(jsonb_array_length(public.my_crew() -> 'invites'), 0, 'the crew invite is gone');
select is(public.game_detail(pg_temp.game()), null, 'and so is the game');
select is(jsonb_array_length(public.notification_inbox()), 0, 'and the notes about them');
select is(public.my_blocks() -> 0 ->> 'handle', 'day_a', 'b can see who they blocked');
select is(public.player_profile('day_a') ->> 'rel', 'blocked', 'whose page is only a name');
select is(public.player_profile('day_a') -> 'stats', null, 'with nothing on it');
select is(public.send_friend_request('day_a'), 'blocked', 'and who they can''t add by mistake');

-- The other side can't tell ------------------------------------------------------------
select pg_temp.act('a');
select is((select count(*)::int from public.blocks), 0, 'a cannot see the block');
select is(jsonb_array_length(public.my_blocks()), 0, 'any way they look');
select is(public.player_profile('day_b'), null, 'b is not there');
select is(public.send_friend_request('day_b'), 'not_found', 'and cannot be asked');
select is(public.invite_to_crew('day_b'), 'not_friends', 'or invited to a crew');
select is(public.invite_to_game(pg_temp.game(), array['day_b']), 0, 'or to a game');
select is(pg_temp.notes('b', 'game_invite'), 0, 'so b hears nothing');
select pg_temp.act('b');
select is(public.open_game_link(pg_temp.code()) -> 'game', 'null'::jsonb, 'a shared link doesn''t join b to a''s game either');
select throws_ok('insert into public.blocks (blocker, blocked) values (pg_temp.id(''b''), pg_temp.id(''c''))', '42501', null, 'no direct writes');

-- Unblocking ---------------------------------------------------------------------------
select pg_temp.act('a');
select is(public.unblock_player('day_b'), false, 'a cannot undo b''s block');
select pg_temp.act('b');
select is(public.unblock_player('day_a'), true, 'b can');
select is(public.player_profile('day_a') ->> 'rel', 'none', 'they start again as strangers');
select is(public.send_friend_request('day_a'), 'sent', 'and can be friends');

-- Crew mates ---------------------------------------------------------------------------
reset role;
insert into public.crew_members (crew_id, user_id) select crew_id, pg_temp.id('c') from public.crew_members where user_id = pg_temp.id('a');
set local role authenticated;
select pg_temp.act('c');
select is(public.block_player('day_a'), 'blocked_crew', 'blocking a crew mate says you still share a crew');
select pg_temp.act('a');
select is(public.invite_to_game(pg_temp.game(), array['day_c'], true), 0, 'but they cannot be put in your games');
set local role anon;
select throws_ok('select * from public.blocks', '42501', null, 'nobody signed out can read blocks');
select throws_ok('select public.my_blocks()', '42501', null, 'any way');
select * from finish();
rollback;

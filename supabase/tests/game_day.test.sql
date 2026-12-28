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
update public.clubs set partner_status = 'active' where id = (select id from ids where n = 1);
update public.clubs set partner_status = 'none' where id = (select id from ids where n = 2);
create function pg_temp.game(k int) returns uuid language sql security definer as $$
  select g.id from public.games g join ids on ids.id = g.club_id where ids.n = k order by g.created_at desc limit 1 $$;
grant execute on function pg_temp.game(int) to authenticated;

-- As the game starts ---------------------------------------------------------------
set local role authenticated;
select pg_temp.act('a');
select is(public.plan_game((select slug from ids where n = 1), now() + interval '1 hour', 4, array['day_b']) ->> 'result', 'planned', 'a game an hour from now');
select is(public.plan_game((select slug from ids where n = 2), now() + interval '1 hour', 4, array['day_b']) ->> 'result', 'planned', 'and one where there is no coin');
select pg_temp.act('b');
select is(public.answer_game(pg_temp.game(1), 'in'), 'in', 'b is in');
reset role;
select is(public.game_start_notes(), 0, 'nothing before it starts');
select is(public.game_start_notes(now() + interval '61 minutes'), 2, 'both players are told as it starts');
select is(public.game_start_notes(now() + interval '66 minutes'), 0, 'and only once');
select is(pg_temp.notes('a', 'game_on'), 1, 'not for the club with no coin');
select is(public.push_message((select max(id) from public.player_notifications where kind = 'game_on')) ->> 'title', 'You''re on', 'in our words');
select is(public.push_message((select max(id) from public.player_notifications where kind = 'game_on')) ->> 'url', '/game/' || pg_temp.game(1), 'and opens the game');
update public.games set starts_at = now() + interval '3 hours' where id = pg_temp.game(1);
insert into public.scans (user_id, club_id, method, scan_day)
  select pg_temp.id('b'), id, 'location', ((now() + interval '3 hours') at time zone 'Europe/London')::date from ids where n = 1;
select is(public.game_start_notes(now() + interval '181 minutes'), 1, 'a new time tells people again, but not someone already scanned in');
update public.games set starts_at = now() - interval '2 hours' where id = pg_temp.game(1);
select is(public.game_start_notes(), 0, 'a game found too late is left alone');
update public.games set starts_at = now() + interval '3 hours' where id = pg_temp.game(1);
select ok(not has_function_privilege('authenticated', 'public.game_start_notes(timestamptz)', 'execute'), 'players cannot send these');

-- Who scanned in --------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('a');
select is((select x -> 'scanned' from jsonb_array_elements(public.game_detail(pg_temp.game(1)) -> 'players') x where x ->> 'handle' = 'day_b'), 'true'::jsonb, 'the game shows b scanned in');
select is((select x -> 'scanned' from jsonb_array_elements(public.game_detail(pg_temp.game(1)) -> 'players') x where x ->> 'handle' = 'day_a'), 'false'::jsonb, 'and a has not');

-- Friend requests -------------------------------------------------------------------
select is(public.send_friend_request('day_c'), 'sent', 'a asks c');
select is(pg_temp.notes('c', 'friend_request'), 1, 'c is told');
select pg_temp.act('c');
select is(public.notification_inbox() -> 0 ->> 'body', '@day_a wants to be friends.', 'by name');
select pg_temp.act('a');
select public.remove_friend(pg_temp.id('c'));
select pg_temp.act('c');
select is(public.unread_notification_count(), 0, 'taking it back clears it');
select is(jsonb_array_length(public.notification_inbox()), 0, 'from the inbox too');
select pg_temp.act('a');
select is(public.send_friend_request('day_c'), 'sent', 'asking again');
select is(pg_temp.notes('c', 'friend_request'), 1, 'does not tell c twice in a week');
select pg_temp.act('c');
select is(public.respond_friend_request(pg_temp.id('a'), true), 'accepted', 'c says yes');
select is(pg_temp.notes('a', 'friend_accepted'), 1, 'a is told');
select is(pg_temp.notes('c', 'friend_accepted'), 0, 'c is not told about their own answer');
select pg_temp.act('d');
select public.set_note_pref('friends', false);
select pg_temp.act('a');
select is(public.send_friend_request('day_d'), 'sent', 'a asks d');
select is(pg_temp.notes('d', 'friend_request'), 0, 'who turned friend alerts off');

-- Games where there is no coin ------------------------------------------------------
select throws_ok('select public.games_without_coin()', '42501', null, 'staff only');
reset role;
insert into public.staff_roles (user_id, role) values (pg_temp.id('d'), 'admin');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('d'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select is((public.games_without_coin() ->> 'games')::int, 1, 'staff see how many');
select is(public.games_without_coin() -> 'clubs' -> 0 ->> 'slug', (select slug from ids where n = 2), 'and where');
set local role anon;
select throws_ok('select public.games_without_coin()', '42501', null, 'nobody signed out can ask');
select * from finish();
rollback;

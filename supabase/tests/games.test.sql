begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Six players: a to f. a is friends with b, c, d and e. f is a stranger.
create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000c00' || who || '0')::uuid;
$$;
insert into auth.users (id, email) select pg_temp.id(x), 'crew-' || x || '@test.local' from unnest(array['a','b','c','d','e','f']) x;
update public.profiles set handle = 'crew_' || substr(id::text, 35, 1), is_public = true where id in
  (select pg_temp.id(x) from unnest(array['a','b','c','d','e','f']) x);
insert into public.friendships (requester, addressee, status, accepted_at)
  select pg_temp.id('a'), pg_temp.id(x), 'accepted', now() from unnest(array['b','c','d','e']) x;
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
$$;
create temp table ids as select row_number() over (order by tour_ref) as n, id, slug from public.clubs where tour_ref in ('C001','C002','C003','C004','C005');
grant select on ids to anon, authenticated;
create function pg_temp.club(k int) returns bigint language sql as $$ select id from ids where n = k $$;
create function pg_temp.slug(k int) returns text language sql as $$ select slug from ids where n = k $$;
create function pg_temp.scan(who text, k int, at timestamptz default now()) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values (pg_temp.id(who), pg_temp.club(k), 'location', at, (at at time zone 'Europe/London')::date);
$$;

create function pg_temp.game() returns uuid language sql security definer as $$ select id from public.games order by created_at desc, id limit 1 $$;
create function pg_temp.code() returns text language sql security definer as $$ select link_code from public.games order by created_at desc, id limit 1 $$;
grant execute on function pg_temp.game(), pg_temp.code() to anon, authenticated;
create temp table t as select date_trunc('hour', now()) + interval '3 days' as at;
grant select on t to anon, authenticated;

-- Planning -------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('a');
select is(public.plan_game('no-such-club', now() + interval '1 day') ->> 'result', 'no_club', 'the club must exist');
select is(public.plan_game(pg_temp.slug(1), now() - interval '2 days') ->> 'result', 'past', 'not in the past');
select is(public.plan_game(pg_temp.slug(1), now() + interval '2 years') ->> 'result', 'too_far', 'or years away');
select is(public.plan_game(pg_temp.slug(1), now() + interval '1 day', 40) ->> 'result', 'spots', 'or for 40 people');
select is(public.plan_game(pg_temp.slug(1), now() + interval '1 day', link => 'javascript:alert(1)') ->> 'result', 'booking_url', 'booking links are https only');
select is(public.plan_game(pg_temp.slug(1), now() + interval '1 day', game_note => 'call me 07123456789') ->> 'result', 'note', 'no phone numbers in notes');
select is(public.plan_game(pg_temp.slug(1), (select at from t), 3, array['crew_b', 'crew_c', 'crew_f'], false, true, 'Bring balls',
                           'https://example.com/booking/1') ->> 'result', 'planned', 'a game is planned');
select is(jsonb_array_length(public.game_detail(pg_temp.game()) -> 'players'), 3, 'the host and two friends; the stranger is skipped');
select is((public.game_detail(pg_temp.game()) ->> 'spots_left')::int, 2, 'the host takes a spot');

-- Who sees what ----------------------------------------------------------------------
select pg_temp.act('b');
select ok(public.game_detail(pg_temp.game()) ->> 'starts_at' is not null, 'someone invited sees the time');
select ok(public.notification_inbox() -> 0 ->> 'body' like '@crew_a has a game at %', 'and gets a note');
select pg_temp.act('d');
select is(public.game_detail(pg_temp.game()) -> 'starts_at', 'null'::jsonb, 'a friend who was not invited does not see the time');
select ok(public.game_detail(pg_temp.game()) ? 'day' and not public.game_detail(pg_temp.game()) ?| array['players', 'note', 'link_code', 'booking_url'],
          'only the day and the club');
select is(jsonb_array_length(public.my_calendar(current_date, current_date + 10) -> 'games'), 1, 'and finds it on the calendar');
select is((select count(*)::int from public.games), 0, 'but cannot read the table');
select pg_temp.act('f');
select is(public.game_detail(pg_temp.game()), null, 'a stranger sees nothing');
select is(jsonb_array_length(public.my_calendar(current_date, current_date + 10) -> 'games'), 0, 'on the calendar either');
select is(public.answer_game(pg_temp.game(), 'interested'), 'not_found', 'and cannot answer');

-- Answering --------------------------------------------------------------------------------
select pg_temp.act('b');
select is(public.answer_game(pg_temp.game(), 'in'), 'in', 'an invited player takes a spot');
select pg_temp.act('d');
select is(public.answer_game(pg_temp.game(), 'in'), 'ask_host', 'a friend cannot just take one');
select is(public.answer_game(pg_temp.game(), 'interested'), 'interested', 'but can say they are interested');
select is(public.game_detail(pg_temp.game()) -> 'starts_at', 'null'::jsonb, 'which still does not show the time');
select pg_temp.act('b');
select is(public.set_game_player(pg_temp.game(), 'crew_d', true), 'not_found', 'only the host gives out spots');
select pg_temp.act('a');
select is(public.set_game_player(pg_temp.game(), 'crew_c', true), 'not_answered', 'nobody is put in without saying yes');
select is(public.set_game_player(pg_temp.game(), 'crew_d', true), 'in', 'the host gives d a spot');
select pg_temp.act('d');
select ok(public.game_detail(pg_temp.game()) ->> 'starts_at' is not null, 'and now d sees the time');
select pg_temp.act('c');
select is(public.answer_game(pg_temp.game(), 'in'), 'full', 'no spots left');

-- The shared link ------------------------------------------------------------------------------
reset role;
set local role anon;
select is((public.game_link(pg_temp.code()) ->> 'in')::int, 3, 'the link shows how many are in');
select ok(not public.game_link(pg_temp.code()) ?| array['players', 'host', 'note'], 'and nobody''s name');
select is(public.game_link(pg_temp.code()) ->> 'booking_url', 'https://example.com/booking/1', 'and where to book');
select is(public.game_link('wrong'), null, 'a wrong code shows nothing');
select is(public.guest_interested(pg_temp.code(), 'Priya', '11111111-1111-1111-1111-111111111111'), 'ok', 'someone without the app can be interested');
select is(public.guest_interested(pg_temp.code(), 'Priya', '11111111-1111-1111-1111-111111111111'), 'already', 'once');
select is(public.guest_interested(pg_temp.code(), 'sh1t', '11111111-1111-1111-1111-111111111112'), 'blocked', 'with a clean name');
select is(public.guest_interested(pg_temp.code(), 'Priya', '11111111-1111-1111-1111-111111111111', true), 'ok', 'then say they have booked');
select is(public.guest_interested(pg_temp.code(), 'Priya', '11111111-1111-1111-1111-111111111111', true), 'already', 'once');
select throws_ok('select public.set_game_guest(1, true)', '42501', null, 'but cannot give themselves a spot');
select throws_ok('select * from public.games', '42501', null, 'signed-out people cannot read games');
select throws_ok('select * from public.game_guests', '42501', null, 'or guests');
select throws_ok($$select public.open_game_link('x')$$, '42501', null, 'or join as a player');
reset role;
set local role authenticated;
select pg_temp.act('f');
select is(public.open_game_link(pg_temp.code()) ->> 'result', 'ok', 'a signed-in player opens the link');
select is(jsonb_array_length(public.game_detail(pg_temp.game()) -> 'players'), 2, 'and sees only the host and themselves until they have a spot');
select is(public.game_detail(pg_temp.game()) -> 'guests', '[]'::jsonb, 'and no guests');
select is(public.answer_game(pg_temp.game(), 'in'), 'ask_host', 'the link does not give a spot');
select pg_temp.act('a');
select is(public.game_detail(pg_temp.game()) #>> '{guests,0,name}', 'Priya', 'the host sees the guest');
select ok((public.game_detail(pg_temp.game()) #>> '{guests,0,booked}')::boolean, 'and that they say they have booked');
select ok(exists (select 1 from jsonb_array_elements(public.notification_inbox()) x
                   where x ->> 'title' = 'A spot''s been booked' and x ->> 'body' like 'Priya says they''ve booked%'), 'and gets a note about it');
select is(public.set_game_guest((public.game_detail(pg_temp.game()) #>> '{guests,0,id}')::bigint, true), 'full', 'a full game has no spot for a guest');
select throws_ok('select device from public.game_guests', '42501', null, 'but not their browser id');
select ok(public.new_game_link(pg_temp.game()) is not null, 'the host can make a new link');

-- Changing, reminding and cancelling -----------------------------------------------------------------
select is(public.change_game(pg_temp.game(), pg_temp.slug(2), (select at from t) + interval '1 day', 2, true) ->> 'result', 'spots', 'not fewer spots than players');
select is(public.change_game(pg_temp.game(), pg_temp.slug(2), (select at from t) + interval '1 day', 4, false) ->> 'result', 'changed', 'the game moves');
select pg_temp.act('b');
select is(public.change_game(pg_temp.game(), pg_temp.slug(1), (select at from t), 4, true) ->> 'result', 'not_found', 'only the host can move it');
select is(public.answer_game(pg_temp.game(), 'out'), 'out', 'b drops out');
reset role;
select is((select count(*)::int from public.player_notifications where user_id = pg_temp.id('b') and kind = 'game_changed'), 1, 'players are told it moved');
select is((select count(*)::int from public.player_notifications where user_id = pg_temp.id('a') and kind = 'game_out'), 1, 'the host is told someone dropped out');
update public.games set created_at = now() - interval '1 day';
select is(public.game_jobs((((select (starts_at at time zone 'Europe/London')::date from public.games) - 1) + time '10:00') at time zone 'Europe/London'), 2,
          'everyone with a spot is reminded the day before');
select is(public.game_jobs((((select (starts_at at time zone 'Europe/London')::date from public.games) - 1) + time '11:00') at time zone 'Europe/London'), 0, 'once');
set local role authenticated;
select pg_temp.act('b');
select is(public.cancel_game(pg_temp.game()), 'not_found', 'only the host can cancel');
select pg_temp.act('a');
select is(public.cancel_game(pg_temp.game()), 'cancelled', 'the host cancels');
select is(jsonb_array_length(public.my_calendar(current_date, current_date + 10) -> 'games'), 0, 'and it leaves the calendar');
reset role;
select is((select count(*)::int from public.xp_events where user_id in (select pg_temp.id(x) from unnest(array['a','b','d']) x)), 0, 'planning never earns XP');
-- Old guest names are cleared.
select public.game_jobs((select starts_at from public.games) + interval '31 days');
select is((select count(*)::int from public.game_guests), 0, 'guest names go a month after the game');
delete from auth.users where id = pg_temp.id('a');
select is((select count(*)::int from public.games), 0, 'a deleted account takes its games with it');

-- Booking from the invite ---------------------------------------------------------------------------------
insert into public.friendships (requester, addressee, status, accepted_at)
  select pg_temp.id('b'), pg_temp.id(x), 'accepted', now() from unnest(array['c','d']) x;
set local role authenticated;
select pg_temp.act('b');
select is(public.plan_game(pg_temp.slug(1), (select at from t), 3, array['crew_c'], false, true) ->> 'result', 'planned', 'a game with no booking link');
select pg_temp.act('c');
select is(public.answer_game(pg_temp.game(), 'booked'), 'no_link', 'nothing to book without a link');
select throws_ok('select public.answer_game(pg_temp.game(), null)', 'P0001', null, 'an empty answer is refused');
select pg_temp.act('b');
select is(public.change_game(pg_temp.game(), pg_temp.slug(1), (select at from t), 3, true, null, ' https://example.com/booking/2 ') ->> 'result', 'changed', 'the host adds one later');
select pg_temp.act('c');
select is(public.game_detail(pg_temp.game()) ->> 'booking_url', 'https://example.com/booking/2', 'an invited player sees it');
select is(public.answer_game(pg_temp.game(), 'booked'), 'in', 'and booking gives them their spot');
select pg_temp.act('d');
select is(public.answer_game(pg_temp.game(), 'booked'), 'ask_host', 'a friend who was not invited cannot say they booked');
select pg_temp.act('f');
select is(public.open_game_link(pg_temp.code()) ->> 'result', 'ok', 'a player with the shared link joins the list');
select is(public.answer_game(pg_temp.game(), 'booked'), 'interested', 'says they booked, and waits for the host');
select is(jsonb_array_length(public.game_detail(pg_temp.game()) -> 'players'), 2, 'still without seeing who else is in');
reset role;
select is((select count(*)::int from public.player_notifications where user_id = pg_temp.id('b') and kind = 'game_interest' and (extra ->> 'booked')::boolean), 2, 'the host hears about both');
set local role anon;
select is(public.guest_interested(pg_temp.code(), 'Priya', '11111111-1111-1111-1111-111111111111', true), 'ok', 'a guest books straight away');
reset role;
create temp table guest as select max(id) as id from public.game_guests;
grant select on guest to authenticated;
set local role authenticated;
select pg_temp.act('c');
select is(public.set_game_guest((select id from guest), true), 'not_found', 'only the host gives a guest a spot');
select pg_temp.act('b');
select is(public.set_game_guest((select id from guest), true), 'in', 'the host does');
select is((public.game_detail(pg_temp.game()) ->> 'spots_left')::int, 0, 'and it uses a spot');
select is(public.set_game_player(pg_temp.game(), 'crew_f', true), 'full', 'so nobody else fits');
select is(public.change_game(pg_temp.game(), pg_temp.slug(1), (select at from t), 2, true) ->> 'result', 'spots', 'and the game cannot shrink');
select is(public.set_game_guest((select id from guest), false), 'interested', 'the host can take it back');
select is(public.set_game_player(pg_temp.game(), 'crew_f', true), 'in', 'and give it to someone else');
select pg_temp.act('c');
select is(public.answer_game(pg_temp.game(), 'out'), 'out', 'someone who booked can drop out');
reset role;
select ok(not (select booked from public.game_players where user_id = pg_temp.id('c')), 'and is no longer marked as booked');
select public.cancel_game(pg_temp.game()) from (select pg_temp.act('b')) x;
select is(public.game_link(pg_temp.code()) ->> 'booking_url', null, 'a cancelled game has nothing to book');
select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Players a to f; a is friends with b. x runs both clubs, one Gold and one Basic.
create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000f0' || lpad(ascii(who)::text, 3, '0'))::uuid;
$$;
create temp table who as select unnest(array['a','b','c','d','e','f','x']) as x;
grant select on who to authenticated, anon;
insert into auth.users (id, email) select pg_temp.id(x), 'ev-' || x || '@test.local' from who;
update public.profiles p set handle = 'ev_' || w.x, is_public = true from who w where p.id = pg_temp.id(w.x);
insert into public.friendships (requester, addressee, status, accepted_at) values (pg_temp.id('a'), pg_temp.id('b'), 'accepted', now());
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
$$;
insert into public.clubs (slug, name, status, partner_status, partner_since, location, town, booking_url, source) values
  ('ev-gold', 'Event Gold', 'claimed', 'active', now() - interval '1 year', extensions.st_makepoint(-20, 40)::extensions.geography, 'Testville', 'https://example.com/book', 'manual'),
  ('ev-basic', 'Event Basic', 'claimed', 'active', now() - interval '1 year', extensions.st_makepoint(-20.05, 40)::extensions.geography, 'Testville', null, 'manual'),
  ('ev-none', 'Event None', 'claimed', 'active', now() - interval '1 year', extensions.st_makepoint(-20.05, 40)::extensions.geography, 'Testville', null, 'manual');
insert into public.club_subscriptions (club_id, tier, billing, status) select id, case slug when 'ev-gold' then 'gold' else 'basic' end, 'month', 'active' from public.clubs where slug in ('ev-gold', 'ev-basic');
insert into public.club_members (club_id, user_id, role) select id, pg_temp.id('x'), 'owner' from public.clubs where slug like 'ev-%';
insert into public.club_scan_codes (club_id, code) select id, 'evcode1234567890' from public.clubs where slug = 'ev-gold' on conflict (club_id) do update set code = excluded.code;
create function pg_temp.form(extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('kind', 'americano', 'title', 'Friday Americano', 'details', 'Swap partners every round.', 'starts_at', now() + interval '3 days',
    'ends_at', now() + interval '3 days 2 hours', 'level', '2-4', 'adults_only', true, 'booking', 'link', 'price_pence', 1200) || extra;
$$;
create function pg_temp.list(n int, extra jsonb default '{}') returns jsonb language sql as $$
  select pg_temp.form(jsonb_build_object('kind', 'beginners', 'title', 'Beginners Night', 'booking', 'list', 'price_pence', null, 'places', n) || extra) $$;
create function pg_temp.has_note(t text) returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = t) $$;
create temp table ev (n text primary key, id uuid);
grant all on ev to authenticated; grant select on ev to anon;

-- Putting one up ------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('c');
select is(public.follow_club('ev-gold', true), true, 'c follows the club');
select pg_temp.act('d');
select is(public.set_event_interest('americano', true), 'no_place', 'we need to know where to look');
select is(public.set_event_interest('americano', true, 40.01, -20), 'on', 'd wants to hear about Americanos nearby');
select pg_temp.act('e'); select public.set_event_interest('americano', true, 45, -20);
select throws_ok($$select public.save_event('ev-gold', pg_temp.form())$$, '42501', null, 'a player can''t add an event');
select throws_ok($$select public.club_calendar('ev-gold')$$, '42501', null, 'or see the club''s calendar');
select pg_temp.act('x');
select is(public.save_event('ev-none', pg_temp.form()) ->> 'result', 'no_plan', 'the club needs a plan');
select is(public.save_event('ev-gold', pg_temp.form('{"title":"Hi"}')) ->> 'result', 'title', 'a real name');
select is(public.save_event('ev-gold', pg_temp.form('{"details":"Call 07123456789"}')) ->> 'result', 'details', 'no phone numbers');
select is(public.save_event('ev-gold', pg_temp.form('{"booking_url":"http://x.y"}')) ->> 'result', 'booking_url', 'https links only');
select is(public.save_event('ev-basic', pg_temp.form()) ->> 'result', 'booking_url', 'and it needs one');
select is(public.save_event('ev-gold', pg_temp.list(10, '{"price_pence":500}')) ->> 'result', 'price', 'a PadelHunt list is for free events');
select is(public.save_event('ev-gold', pg_temp.form(jsonb_build_object('starts_at', now() - interval '1 hour', 'ends_at', now() + interval '1 hour'))) ->> 'result', 'past', 'not in the past');
insert into ev select 'link', (public.save_event('ev-gold', pg_temp.form()) ->> 'id')::uuid;
select ok((select id from ev where n = 'link') is not null, 'the event is live');
insert into ev select 'draft', (public.save_event('ev-gold', pg_temp.form('{"live":false,"title":"Not yet"}')) ->> 'id')::uuid;
select pg_temp.act('c'); select ok(pg_temp.has_note('New at Event Gold'), 'the follower hears about it');
select pg_temp.act('d'); select ok(pg_temp.has_note('New at Event Gold'), 'and the player nearby');
select pg_temp.act('e'); select ok(not pg_temp.has_note('New at Event Gold'), 'not one far away');
select is(public.event_detail((select id from ev where n = 'draft')), null, 'nobody sees a draft');
select is(public.whats_on(40, -20) #>> '{events,0,title}', 'Friday Americano', 'it is on the list');
select is(jsonb_array_length(public.whats_on(45, -20) -> 'events'), 0, 'for players in reach');
select is(jsonb_array_length(public.whats_on(40, -20, find => 'AMERIC') -> 'events'), 1, 'and can be searched for');
select is(jsonb_array_length(public.whats_on(40, -20, find => '%') -> 'events'), 1, 'a percent sign is nothing special');
select is(jsonb_array_length(public.whats_on(40, -20, only_kind => 'social') -> 'events'), 0, 'or filtered');
select throws_ok($$select * from public.club_events$$, '42501', null, 'the table itself is closed');
set local role anon;
select is(public.event_link((select id from ev where n = 'link')) ->> 'club', 'Event Gold', 'a shared link works signed out');
select ok(not public.event_link((select id from ev where n = 'link')) ?| array['going', 'friends', 'booking_url'], 'without who is going');
select throws_ok($$select * from public.club_event_people$$, '42501', null, 'signed out you see no lists');
select throws_ok($$select public.whats_on(40, -20)$$, '42501', null, 'or anything else');

-- Limits on Basic ----------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('x');
select is(public.save_event('ev-basic', pg_temp.list(10, '{"weekly":true}')) ->> 'result', 'gold', 'weekly events are part of Gold');
select public.save_event('ev-basic', pg_temp.list(10)); 
insert into ev select 'basic', (public.save_event('ev-basic', pg_temp.list(10, '{"title":"Second one"}')) ->> 'id')::uuid;
select is(public.save_event('ev-basic', pg_temp.list(10, '{"title":"Third one"}')) ->> 'result', 'limit', 'two at once on Basic');
select is(public.save_event('ev-basic', pg_temp.list(10, '{"title":"Third one","live":false}')) ->> 'result', 'saved', 'a draft is fine');
select is(public.save_event('ev-basic', pg_temp.list(12, '{"title":"Second one"}'), (select id from ev where n = 'basic')) ->> 'result', 'saved', 'and so is changing one');
select is(public.use_token_on_event((select id from ev where n = 'basic')), 'gold', 'Double XP is Gold');

-- Weekly ------------------------------------------------------------------------------------
insert into ev select 'week', (public.save_event('ev-gold', pg_temp.form('{"title":"Weekly Social","kind":"social","weekly":true}')) ->> 'id')::uuid;
select ok((select jsonb_array_length(public.club_calendar('ev-gold') -> 'events')) = 3, 'a weekly event shows once');
reset role;
select is((select count(*)::int from public.club_events where title = 'Weekly Social'), 5, 'with the next nights made ahead');
select is((select count(distinct (starts_at at time zone 'Europe/London')::time)::int from public.club_events where title = 'Weekly Social'), 1, 'at the same time by the clock');
select is((select count(*)::int from public.player_notifications where kind = 'event_new' and user_id = pg_temp.id('c')), 2, 'and one message, not five');
set local role authenticated;
select public.save_event('ev-gold', pg_temp.form('{"title":"Weekly Social","kind":"social","weekly":false}'), (select id from ev where n = 'week'));
reset role;
select is((select count(*)::int from public.club_events where title = 'Weekly Social'), 1, 'stopping it clears the empty nights');
set local role authenticated;

-- Booked elsewhere ---------------------------------------------------------------------------
select pg_temp.act('b');
select is(public.join_event((select id from ev where n = 'link'), 'Bea', true), 'not_found', 'a booked event has no list');
select is(public.say_booked((select id from ev where n = 'link'), true), 'going', 'b says they have booked');
select public.tap_event((select id from ev where n = 'link'));
select pg_temp.act('a');
select is(public.event_detail((select id from ev where n = 'link')) #>> '{friends,0,handle}', 'ev_b', 'a sees that b is going');
select pg_temp.act('c');
select is(public.event_detail((select id from ev where n = 'link')) -> 'friends', '[]'::jsonb, 'c doesn''t know b');
select is((public.event_detail((select id from ev where n = 'link')) ->> 'going')::int, 1, 'and only sees a number');
select pg_temp.act('b');
select is(jsonb_array_length(public.my_calendar(current_date, current_date + 10) -> 'events'), 1, 'it is in b''s calendar');
select is(public.invite_to_event((select id from ev where n = 'link'), array['ev_a', 'ev_c']), 1, 'b can only tell friends');
select is(public.say_booked((select id from ev where n = 'link'), false), 'out', 'or change their mind');
select is(jsonb_array_length(public.my_calendar(current_date, current_date + 10) -> 'events'), 0, 'and it is out of the calendar');

-- A list ---------------------------------------------------------------------------------------
select pg_temp.act('x');
insert into ev select 'list', (public.save_event('ev-gold', pg_temp.list(2)) ->> 'id')::uuid;
select pg_temp.act('a');
select is(public.join_event((select id from ev where n = 'list'), 'Ann'), 'adults', 'it is 18 and over');
select is(public.join_event((select id from ev where n = 'list'), 'call 07123456789', true), 'name', 'a first name only');
select is(public.join_event((select id from ev where n = 'list'), 'Ann', true), 'going', 'a has a place');
select pg_temp.act('b'); select is(public.join_event((select id from ev where n = 'list'), 'Bea', true), 'going', 'b too');
select pg_temp.act('c'); select is(public.join_event((select id from ev where n = 'list'), 'Cat', true), 'waiting', 'c waits');
select pg_temp.act('d'); select is(public.join_event((select id from ev where n = 'list'), 'Dan', true), 'waiting', 'and d');
select is((public.event_detail((select id from ev where n = 'list')) ->> 'taken')::int, 2, 'it is full');
select pg_temp.act('a'); select ok(public.leave_event((select id from ev where n = 'list')), 'a can''t make it');
select pg_temp.act('c');
select is(public.event_detail((select id from ev where n = 'list')) ->> 'mine', 'offered', 'c is offered the place');
select ok(pg_temp.has_note('A place has opened up'), 'and told');
select pg_temp.act('d');
select is(public.join_event((select id from ev where n = 'list'), 'Dan', true), 'waiting', 'd can''t jump in');
reset role;
update public.club_event_people set offered_until = now() - interval '1 minute' where state = 'offered';
select is(public.event_offers(), 1, 'two hours on, the offer moves along');
set local role authenticated;
select is(public.event_detail((select id from ev where n = 'list')) ->> 'mine', 'offered', 'to d');
select is(public.join_event((select id from ev where n = 'list'), null), 'going', 'who takes it');
select is((select count(*)::int from public.club_event_people), 1, 'each player reads only their own row');

-- What the club sees --------------------------------------------------------------------------
select throws_ok($$select public.club_event((select id from ev where n = 'list'))$$, '42501', null, 'the list is for the club only');
select pg_temp.act('x');
select is(public.club_event((select id from ev where n = 'list')) #>> '{people,0,name}', 'Bea', 'first names');
select ok(not (public.club_event((select id from ev where n = 'list')) #> '{people,0}') ?| array['handle', 'user_id', 'email'], 'and nothing else');
select is(public.message_event((select id from ev where n = 'list'), 'We start half an hour later.') ->> 'told', '2', 'it can message them');
select is(public.message_event((select id from ev where n = 'list'), 'Pay at www.example.com') ->> 'result', 'message', 'without links');
select ok(public.remove_from_event((select id from ev where n = 'list'), (public.club_event((select id from ev where n = 'list')) #>> '{people,0,id}')::bigint), 'and take a name off');
select pg_temp.act('b'); select is(public.join_event((select id from ev where n = 'list'), 'Bea', true), 'removed', 'who can''t come back');
select pg_temp.act('x');
select is(public.club_calendar('ev-gold') -> 'planned' -> 0, 'null'::jsonb, 'under five planned visits is never shown');
reset role;
insert into public.club_event_people (event_id, user_id, state) select (select id from ev where n = 'link'), pg_temp.id(x), 'going' from who where x <> 'x' on conflict (event_id, user_id) do update set state = 'going';
set local role authenticated;
select ok((public.club_calendar('ev-gold') -> 'planned')::text like '%"hunters": 6%', 'six is');
select is(public.club_calendar('ev-gold') -> 'wanted', 'null'::jsonb, 'nothing is wanted by enough players');

-- Double XP and scanning in ---------------------------------------------------------------------
select is(public.use_token_on_event((select id from ev where n = 'link')), 'on', 'a token makes it Double XP');
select is(public.use_token_on_event((select id from ev where n = 'link')), 'already', 'once');
select is((public.club_boost_status('ev-gold') ->> 'left')::int, 2, 'one token fewer');
select is((select count(*)::int from public.live_boosts() where slug = 'ev-gold'), 0, 'it isn''t a Double XP week');
reset role;
insert into public.quests (slug, title, rule, target, xp, published) values
  ('ev-dream', 'Americano Dream', '{"count":"visits","scan":{"event":"americano"}}', 3, 300, true),
  ('ev-all', 'Any event', '{"count":"visits","scan":{"event":"any"}}', 1, 50, true);
select throws_ok($$insert into public.quests (slug, title, rule, target) values ('ev-bad', 'Bad', '{"scan":{"event":"party"}}', 1)$$, '23514', null, 'an event quest names a real kind');
set local role authenticated;
select pg_temp.act('a');
select is(public.event_detail((select id from ev where n = 'link')) #>> '{quest,title}', 'Americano Dream', 'the event says which quest it helps');
-- The event is on now.
reset role;
update public.club_boosts set starts_at = now() - interval '40 minutes', ends_at = now() + interval '1 hour' where event_id = (select id from ev where n = 'link');
update public.club_events set starts_at = now() - interval '10 minutes', ends_at = now() + interval '1 hour' where id = (select id from ev where n = 'link');
set local role authenticated;
create temp table s as select public.record_scan('ev-gold', 'evcode1234567890', 40, -20, 10) as j;
select is(j ->> 'result', 'collected', 'a scans in') from s;
select is(j #>> '{event,title}', 'Friday Americano', 'at the event') from s;
select is((j #>> '{event,xp}')::int, 200, 'for double the XP') from s;
select is((j #>> '{event,quest,progress}')::int, 1, 'and the quest moves') from s;
select is((select progress from public.quest_progress p join public.quests q on q.id = p.quest_id where q.slug = 'ev-dream' and p.user_id = pg_temp.id('a')), 1, 'one of three');
select is(public.record_scan('ev-gold', 'evcode1234567890', 40, -20, 10) ->> 'event', null, 'scanning again is nothing new');
-- Scanned earlier the same day, before the event: the second scan checks in.
reset role;
insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  select pg_temp.id('b'), id, 'location', now() - interval '75 minutes', (now() at time zone 'Europe/London')::date from public.clubs where slug = 'ev-gold';
select is((select count(*)::int from public.club_event_scans where user_id = pg_temp.id('b')), 0, 'too early to be at the event');
set local role authenticated;
select pg_temp.act('b');
select is(public.record_scan('ev-gold', 'evcode1234567890', 41, -20, 10) ->> 'event', null, 'not from miles away');
select is(public.record_scan('ev-gold', 'evcode1234567890', 40, -20, 10) #>> '{event,again}', 'true', 'the second scan of the day still checks in');
select is((select sum(amount * multiplier)::int from public.xp_events e join public.scans sc on sc.id = e.scan_id where sc.user_id = pg_temp.id('b') and sc.club_id = (select id from public.clubs where slug = 'ev-gold')), 100, 'with no extra XP for the visit');
select ok(exists (select 1 from public.quest_progress p join public.quests q on q.id = p.quest_id where q.slug = 'ev-all' and p.user_id = pg_temp.id('b') and p.completed_at is not null), 'and finishes the event quest');
reset role;
update public.club_event_people set state = 'out' where user_id = pg_temp.id('c');
insert into public.scans (user_id, club_id, method, scanned_at, scan_day) select pg_temp.id('c'), id, 'location', now(), (now() at time zone 'Europe/London')::date from public.clubs where slug = 'ev-gold';
select is((select count(*)::int from public.club_event_scans where user_id = pg_temp.id('c')), 0, 'someone who wasn''t going isn''t checked in');

-- Calling one off ----------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('x');
select is(public.call_off_event((select id from ev where n = 'list'), 'Sorry, our coach is ill.') ->> 'told', '1', 'everyone still on the list is told');
select pg_temp.act('d');
select ok(pg_temp.has_note('Beginners Night is called off'), 'd hears');
select is(public.event_detail((select id from ev where n = 'list')) ->> 'off_message', 'Sorry, our coach is ill.', 'with why');
select is(jsonb_array_length(public.my_calendar(current_date, current_date + 10) -> 'events'), 0 + (public.event_detail((select id from ev where n = 'link')) ->> 'mine' = 'going')::int, 'and it is out of the calendar');
select pg_temp.act('x');
insert into ev select 'xp', (public.save_event('ev-gold', pg_temp.form('{"title":"Token night"}')) ->> 'id')::uuid;
select public.use_token_on_event((select id from ev where n = 'xp'));
select is((public.club_boost_status('ev-gold') ->> 'left')::int, 1, 'another token');
select public.call_off_event((select id from ev where n = 'xp'));
select is((public.club_boost_status('ev-gold') ->> 'left')::int, 2, 'comes back when the event is called off');

-- Afterwards ------------------------------------------------------------------------------------------
reset role;
update public.club_events set starts_at = now() - interval '40 days', ends_at = now() - interval '40 days' + interval '2 hours' where id = (select id from ev where n = 'link');
select public.event_jobs(now());
select is((select count(*)::int from public.club_event_people where event_id = (select id from ev where n = 'link')), 0, 'a month later the list is gone');
set local role authenticated;
select is((public.club_event_numbers('ev-gold') ->> 'scanned')::int, 2, 'and the totals are not');
select is((public.club_event_numbers('ev-gold') ->> 'first_visits')::int, 2, 'both of them were new');
select ok(not public.club_event_numbers('ev-basic') ? 'came_back', 'who came back is part of Gold');
reset role;
select set_config('request.jwt.claims', '', true);
select lives_ok($$delete from auth.users where id in (select pg_temp.id(x) from who)$$, 'accounts can still be deleted');
select lives_ok($$update public.clubs set merged_into = (select id from public.clubs where slug = 'ev-basic') where slug = 'ev-gold'$$, 'and clubs merged');
select * from finish();
rollback;

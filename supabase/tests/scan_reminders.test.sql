begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
create function pg_temp.id(who text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000e4' || lpad(ascii(who)::text, 3, '0'))::uuid $$;
create function pg_temp.act(who text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true) $$;
create function pg_temp.notes(who text, k text) returns integer language sql security definer as $$ select count(*)::int from public.player_notifications where user_id = pg_temp.id(who) and kind = k $$;
create function pg_temp.last(k text) returns jsonb language sql security definer as $$ select public.push_message((select max(id) from public.player_notifications where kind = k and user_id::text like '00000000-0000-0000-0000-0000000e4%')) $$;
create temp table who as select unnest(array['a','b','c','d']) as x;
insert into auth.users (id, email) select pg_temp.id(x), 'rem-' || x || '@test.local' from who;
update public.profiles p set handle = 'rem_' || w.x from who w where p.id = pg_temp.id(w.x);
create temp table ids as select row_number() over (order by tour_ref) as n, id, slug from public.clubs where tour_ref in ('C001','C002');
update public.clubs set partner_status = 'active', name = 'Rem Club' where id = (select id from ids where n = 1);
update public.clubs set partner_status = 'none' where id = (select id from ids where n = 2);
insert into public.crews (name, captain) values ('Rem One', pg_temp.id('a'));
insert into public.crew_members (crew_id, user_id, joined_at) select (select id from public.crews where name = 'Rem One'), pg_temp.id(x), now() - interval '9 days' from who;

-- A game with a and b, a match with all four, an event with a and c, and a game where there's nothing to scan.
insert into public.games (id, host, club_id, starts_at) values ('00000000-0000-0000-0000-0000000ff001', pg_temp.id('a'), (select id from ids where n = 1), now() + interval '2 hours'), ('00000000-0000-0000-0000-0000000ff002', pg_temp.id('a'), (select id from ids where n = 2), now() + interval '2 hours');
insert into public.game_players (game_id, user_id, status, via) select g, pg_temp.id(x), 'in', 'invite' from unnest(array['00000000-0000-0000-0000-0000000ff001', '00000000-0000-0000-0000-0000000ff002']::uuid[]) g, unnest(array['a','b']) x on conflict do nothing;
select is(public.send_scan_reminders(now()), 0, 'nothing two hours before');
select is(public.send_scan_reminders(now() + interval '91 minutes'), 2, 'thirty minutes before, both players are told');
select is(public.send_scan_reminders(now() + interval '92 minutes'), 0, 'once');
select is(pg_temp.last('game_soon') ->> 'body', 'Scan in when you get to Rem Club.', 'with what to do');
select is(pg_temp.last('game_soon') ->> 'url', '/scan', 'and it opens the scanner');
insert into public.scans (user_id, club_id, method, scanned_at, scan_day) values (pg_temp.id('b'), (select id from ids where n = 1), 'location', now() + interval '100 minutes', current_date);
select is(public.send_scan_reminders(now() + interval '111 minutes'), 1, 'ten minutes before, only whoever hasn''t scanned');
select is(pg_temp.last('game_soon') ->> 'title', 'Ten minutes to go', 'in our words');
update public.games set starts_at = now() + interval '5 hours' where id = '00000000-0000-0000-0000-0000000ff001';
select is(public.send_scan_reminders(now() + interval '4 hours 45 minutes'), 2, 'a new time gets its own reminders');

insert into public.matches (id, kind, crew_a, crew_b, status, club_id, starts_at) select '00000000-0000-0000-0000-0000000ff003', 'crew', id, id, 'on', (select id from ids where n = 1), now() + interval '9 hours' from public.crews where name = 'Rem One';
insert into public.match_players select '00000000-0000-0000-0000-0000000ff003', v.side, v.slot, pg_temp.id(v.x), false, 'in' from (values ('a', 1, 'a'), ('a', 2, 'b'), ('b', 1, 'c'), ('b', 2, 'd')) v(side, slot, x);
select is(public.send_scan_reminders(now() + interval '8 hours 35 minutes'), 4, 'all four in a Crew Match');
select is(pg_temp.last('crew_match_soon') ->> 'url', '/scan', 'straight to the scanner');

-- Events ----------------------------------------------------------------------------------------------
insert into public.club_events (id, club_id, kind, title, starts_at, ends_at, booking, places, status) values ('00000000-0000-0000-0000-0000000ff004', (select id from ids where n = 1), 'social', 'Rem Social', now() + interval '24 hours', now() + interval '26 hours', 'list', 10, 'live');
insert into public.club_event_people (event_id, user_id, state) values ('00000000-0000-0000-0000-0000000ff004', pg_temp.id('a'), 'going'), ('00000000-0000-0000-0000-0000000ff004', pg_temp.id('c'), 'going');
insert into public.club_boosts (club_id, starts_at, ends_at, event_id) select club_id, starts_at, ends_at, id from public.club_events where title = 'Rem Social';
select is((select extract(epoch from e.starts_at - b.starts_at)::int || ' ' || extract(epoch from b.ends_at - e.ends_at)::int from public.club_boosts b join public.club_events e on e.id = b.event_id where e.title = 'Rem Social'), '3600 3600', 'Double XP covers an hour either side');
select is(public.send_scan_reminders(now() + interval '23 hours 40 minutes'), 2, 'both on the list are told');
insert into public.scans (user_id, club_id, method, scanned_at, scan_day) values (pg_temp.id('c'), (select id from ids where n = 1), 'location', now() + interval '22 hours 55 minutes', current_date + 3);
select is((select count(*)::int from public.club_event_scans where event_id = '00000000-0000-0000-0000-0000000ff004'), 0, 'a scan more than an hour before doesn''t count');
select is(public.event_check_in(pg_temp.id('c'), (select id from ids where n = 1), (select max(id) from public.scans where user_id = pg_temp.id('c')), now() + interval '23 hours 5 minutes'), 1, 'within the hour, it does');
select is(public.send_scan_reminders(now() + interval '26 hours 1 minute'), 1, 'at the end, only whoever hasn''t scanned');
select is(public.event_check_in(pg_temp.id('a'), (select id from ids where n = 1), (select max(id) from public.scans where user_id = pg_temp.id('c')), now() + interval '26 hours 50 minutes'), 1, 'and they have an hour to');
select is(public.event_check_in(pg_temp.id('b'), (select id from ids where n = 1), (select max(id) from public.scans where user_id = pg_temp.id('b')), now() + interval '26 hours 50 minutes'), 0, 'if they said they were coming');
update public.club_events set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where title = 'Rem Social';
select is((select extract(epoch from e.starts_at - b.starts_at)::int from public.club_boosts b join public.club_events e on e.id = b.event_id where e.title = 'Rem Social'), 3600, 'Double XP moves with the event');

-- After a game ----------------------------------------------------------------------------------------------
update public.games set starts_at = date_trunc('day', now()) + interval '10 hours' where id = '00000000-0000-0000-0000-0000000ff001';
select public.game_jobs(date_trunc('day', now()) + interval '13 hours'); select public.game_jobs(date_trunc('day', now()) + interval '14 hours');
select is(pg_temp.notes('b', 'game_how'), 1, 'they''re asked how it went, once');

-- Calendar, Home, Compete ----------------------------------------------------------------------------------------
update public.matches set game_id = '00000000-0000-0000-0000-0000000ff002' where id = '00000000-0000-0000-0000-0000000ff003';
update public.games set starts_at = now() + interval '1 hour' where id = '00000000-0000-0000-0000-0000000ff002';
set local role authenticated; select pg_temp.act('c');
select is(jsonb_array_length(public.my_calendar(current_date, current_date + 3) -> 'matches'), 1, 'a match is on the calendar');
select pg_temp.act('a');
select is((select count(*)::int from jsonb_array_elements(public.my_calendar(current_date, current_date + 3) -> 'games') g where g ->> 'id' = '00000000-0000-0000-0000-0000000ff002'), 0, 'the game it came from isn''t there as well');
select is(public.game_detail('00000000-0000-0000-0000-0000000ff002') ->> 'match_id', '00000000-0000-0000-0000-0000000ff003', 'and an old link finds the match');
select is(public.home_feed() #>> '{next_match,id}', '00000000-0000-0000-0000-0000000ff003', 'Home has it next');
select is(public.compete_home() #>> '{matches,coming,0,id}', '00000000-0000-0000-0000-0000000ff003', 'and so does Compete');
select is(public.compete_home() -> 'league', 'null'::jsonb, 'with no sign of Leagues');
select throws_ok('select 1 from public.scan_reminders', '42501', null, 'nobody reads what was sent');
set local role anon; select throws_ok('select public.compete_home()', '42501', null, 'and nothing without signing in');
select * from finish();
rollback;

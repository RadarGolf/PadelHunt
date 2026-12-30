begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.id(who text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000e2' || lpad(ascii(who)::text, 3, '0'))::uuid $$;
create function pg_temp.act(who text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true) $$;
create temp table who as select unnest(array['a','b','c','d','p']) as x;
grant select on who to authenticated;
insert into auth.users (id, email) select pg_temp.id(x), 'sea-' || x || '@test.local' from who;

-- Two counties with clubs of their own, and a club in Wales and one in Spain.
insert into public.areas (kind, name, slug) values ('county', 'Testshire', 'testshire-t'), ('county', 'Nextshire', 'nextshire-t');
insert into public.clubs (slug, name, location, nation, country_code, status, partner_status)
  select 'sea-' || n, 'Sea Club ' || n, extensions.st_makepoint(case when n = 7 then -3.2 when n = 8 then -3.7 when n = 6 then -1.0 else -1.5 end, case when n = 7 then 51.5 when n = 8 then 40.4 else 53.8 end)::extensions.geography,
         case when n = 7 then 'wales' when n = 8 then null else 'england' end, case when n = 8 then 'ES' else 'GB' end, 'claimed', 'active' from generate_series(1, 8) n;
create function pg_temp.club(n int) returns bigint language sql security definer as $$ select id from public.clubs where slug = 'sea-' || n $$;
insert into public.club_areas (club_id, area_id) select pg_temp.club(n), (select id from public.areas where slug = case when n = 6 then 'nextshire-t' else 'testshire-t' end) from generate_series(1, 6) n on conflict do nothing;
update public.clubs set nation = 'wales' where slug = 'sea-7';
update public.profiles p set handle = 'sea_' || w.x, is_public = w.x <> 'p', home_club_id = pg_temp.club(case when w.x = 'd' then 6 else 1 end) from who w where p.id = pg_temp.id(w.x);

create function pg_temp.scan(who text, n int, at timestamp) returns bigint language sql security definer as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day) values (pg_temp.id(who), pg_temp.club(n), 'location', at at time zone 'Europe/London', at::date) returning id $$;
create function pg_temp.points(who text) returns int language sql security definer as $$ select points from public.season_players where user_id = pg_temp.id(who) and season = '2027-01-01' $$;

-- Off until there's a start date -------------------------------------------------------------------
select is((select value from public.settings where key = 'season.starts_on'), 'null'::jsonb, 'Seasons ship switched off');
select pg_temp.scan('b', 7, '2027-01-01 10:00');
select is((select count(*)::int from public.season_scans where user_id = pg_temp.id('b')), 0, 'a scan scores nothing');
select is(public.table_season('2026-12-30'), public.table_season('2027-01-02'), 'and the Crew tables don''t start again in January');
select is(public.season_jobs('2027-01-02 10:00+00'), 0, 'no Season closes');
select is((select count(*)::int from public.seasons_closed), 0, 'not even quietly');
set local role authenticated; select pg_temp.act('b');
select is(public.my_season(), null, 'no page of my own');
select is(public.season_board('app'), null, 'no table');
select is(public.compete_home() -> 'season', 'null'::jsonb, 'nothing on Compete');
select is(public.compete_home() ->> 'intro_seen', 'true', 'and nothing to explain');
select is(public.home_feed() -> 'season', 'null'::jsonb, 'or on Home');
reset role;
update public.settings set value = '"2027-01-02"' where key = 'season.starts_on';
select is(public.season_jobs('2027-01-03 10:00+00'), 0, 'the first one doesn''t close whatever came before it');
select public.season_rebuild(pg_temp.id('b'), '2027-01-01');
select is((select points from public.season_players where user_id = pg_temp.id('b')), 0, 'and scans from before it started don''t count');
delete from public.scans where user_id = pg_temp.id('b'); delete from public.season_players where user_id = pg_temp.id('b');
update public.settings set value = '"2026-01-01"' where key = 'season.starts_on';

-- Points --------------------------------------------------------------------------------------
select pg_temp.scan('a', 1, '2027-01-04 10:00'); select is(pg_temp.points('a'), 5, 'a new club is five');
select pg_temp.scan('a', 1, '2027-01-05 10:00'); select is(pg_temp.points('a'), 6, 'a repeat is one');
select pg_temp.scan('a', 7, '2027-01-05 12:00'); select is(pg_temp.points('a'), 16, 'a new club in Wales is ten');
select pg_temp.scan('a', 8, '2027-01-05 14:00'); select is(pg_temp.points('a'), 26, 'and so is one in Spain');
select pg_temp.scan('a', 2, '2027-01-05 16:00'); select is(pg_temp.points('a'), 26, 'a third new club in a day scores nothing');
select pg_temp.scan('a', 2, '2027-01-06 16:00'); select is(pg_temp.points('a'), 31, 'but it''s still new the next day');
select pg_temp.scan('a', 1, ('2027-01-' || lpad(d::text, 2, '0') || ' 10:00')::timestamp) from generate_series(6, 10) d;
select is(pg_temp.points('a'), 35, 'a club gives five repeat points a week');
select pg_temp.scan('a', 1, '2027-01-11 10:00'); select is(pg_temp.points('a'), 36, 'and starts again on Monday');
select is((select array_agg(value order by value) from public.season_coins where user_id = pg_temp.id('a')), array[25], 'the 25 point Season Coin');
update public.scans set flagged = true where user_id = pg_temp.id('a') and club_id = pg_temp.club(7);
select is(pg_temp.points('a'), 27, 'a flagged scan takes its points with it, and the third club counts on the day after all');
update public.scans set flagged = false where user_id = pg_temp.id('a') and club_id = pg_temp.club(7);
select is(pg_temp.points('a'), 36, 'and gives them back');
update public.profiles set home_club_id = pg_temp.club(7) where id = pg_temp.id('a');
select pg_temp.scan('a', 3, '2027-01-12 10:00'); select is(pg_temp.points('a'), 41, 'moving home mid Season doesn''t change your country');
update public.profiles set home_club_id = pg_temp.club(1) where id = pg_temp.id('a');

-- Places ----------------------------------------------------------------------------------------
select pg_temp.scan('b', n, ('2027-01-0' || (3 + n) || ' 10:00')::timestamp) from generate_series(1, 5) n;
select pg_temp.scan('c', n, ('2027-01-0' || (3 + n) || ' 09:00')::timestamp) from generate_series(1, 5) n;
select pg_temp.scan('d', 6, '2027-01-04 10:00');
select pg_temp.scan('p', n, ('2027-01-0' || (3 + n) || ' 09:00')::timestamp) from generate_series(1, 6) n;
create temp table home as select id from public.areas where slug = 'testshire-t';
select is((select string_agg(p.handle::text || ':' || r.rnk, ' ' order by r.rnk) from public.season_ranks('2027-01-01', (select id from home)) r join public.profiles p on p.id = r.user_id),
  'sea_a:1 sea_c:2 sea_b:3', 'level on points and clubs, whoever got there first is ahead; private players aren''t in it');
select public.season_group_counties('2027-01-01');
select is((select count(distinct table_id)::int from public.season_tables where season = '2027-01-01' and county_id in (select id from public.areas where slug in ('testshire-t', 'nextshire-t'))), 1, 'small counties share a table');
select is((select table_id from public.season_tables where season = '2027-01-01' and county_id = (select id from public.areas where slug = 'nextshire-t')), (select id from home), 'under the bigger one''s name');
select is(public.season_table_of(pg_temp.id('d'), '2027-01-01'), (select id from home), 'so d is on it');

-- What one scan says ------------------------------------------------------------------------------
create temp table s as select pg_temp.scan('d', 7, '2027-01-07 10:00') as id;
select is(public.season_scan_result(pg_temp.id('d'), (select id from s)) ->> 'country', 'Wales', 'the reveal knows where it was');
select is(public.season_scan_result(pg_temp.id('d'), (select id from s)) ->> 'rank', '4', 'and my place');
select is(jsonb_array_length(public.season_scan_result(pg_temp.id('d'), (select id from s)) -> 'near'), 2, 'with whoever is around me');

-- The pages, this Season --------------------------------------------------------------------------
select pg_temp.scan('a', 1, now() at time zone 'Europe/London');
set local role authenticated; select pg_temp.act('a');
select is(public.season_board('county') #>> '{me,handle}', 'sea_a', 'my county''s table');
select is(public.season_board('app') ->> 'scope', 'app', 'and everyone''s');
select is(public.my_season() ->> 'points', '5', 'my own Season');
select is(public.my_season() ->> 'intro_seen', 'false', 'Seasons are explained first');
select public.season_intro_seen(); select is(public.my_season() ->> 'intro_seen', 'true', 'once');
select throws_ok('select 1 from public.season_players', '42501', null, 'nobody reads the tables directly');
select throws_ok('select 1 from public.crew_xp_events', '42501', null, 'or Crew XP');
set local role anon;
select throws_ok('select public.season_board(''app'')', '42501', null, 'and nothing without signing in');
select throws_ok('select 1 from public.season_results', '42501', null, 'or the results');
reset role;

-- The end --------------------------------------------------------------------------------------------
select is(public.season_jobs('2027-04-01 10:00+01'), 0, 'last Season stays open for a day, for scans saved offline');
select ok(public.season_jobs('2027-04-02 10:00+01') > 0, 'then it closes');
select is(public.season_jobs('2027-04-03 10:00+01'), 0, 'once');
select is((select tier::text || value from public.season_coins where user_id = pg_temp.id('a') and kind = 'county'), 'gold1', 'gold for first in the county');
select is((select tier::text || value from public.season_coins where user_id = pg_temp.id('b') and kind = 'county'), 'bronze3', 'bronze for third');
select is((select count(*)::int from public.season_coins where user_id = pg_temp.id('p') and kind = 'county'), 0, 'nothing public for someone private');
select ok((select amount from public.coin_events where user_id = pg_temp.id('a') and reason = 'season') = 1000, 'and Shop Coins for the top of the app');
set local role authenticated; select pg_temp.act('b');
select is(public.season_ending() ->> 'county_rank', '3', 'the page at the end');
select is(public.season_ending() ->> 'trophy', 'bronze', 'has the coin');
select ok(exists (select 1 from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = 'You won a Trophy Coin'), 'they''re told');
select public.season_ending_seen(); select is(public.season_ending(), null, 'it shows once');
select is(jsonb_array_length(public.season_coins_of('sea_a')), 2, 'coins show on a profile');
select is(public.season_coins_of('sea_p'), '[]'::jsonb, 'unless it''s private');
reset role;
select pg_temp.scan('b', 2, '2027-03-30 10:00'); select is((select points from public.season_results where user_id = pg_temp.id('b') and season = '2027-01-01'), 25, 'a closed Season doesn''t move');

-- Crew XP ----------------------------------------------------------------------------------------------
insert into public.crews (name, captain) values ('Sea One', pg_temp.id('a')), ('Sea Two', pg_temp.id('c'));
create function pg_temp.crew(n text) returns bigint language sql security definer as $$ select id from public.crews where name = n $$;
insert into public.crew_members (crew_id, user_id, joined_at) values (pg_temp.crew('Sea One'), pg_temp.id('a'), '2027-05-01'), (pg_temp.crew('Sea One'), pg_temp.id('b'), '2027-05-01'), (pg_temp.crew('Sea Two'), pg_temp.id('c'), '2027-05-01'), (pg_temp.crew('Sea Two'), pg_temp.id('d'), '2027-05-01');
create function pg_temp.xp(n text) returns int language sql security definer as $$ select coalesce(sum(amount), 0)::int from public.crew_xp_events where crew_id = pg_temp.crew(n) $$;
select pg_temp.scan('a', 1, '2027-05-03 10:00'); select is(pg_temp.xp('Sea One'), 0, 'one of you is not together');
select pg_temp.scan('b', 1, '2027-05-03 11:00'); select is(pg_temp.xp('Sea One'), 100, 'two of you at a club new to the Crew');
select pg_temp.scan('a', 1, '2027-05-04 10:00'); select pg_temp.scan('b', 1, '2027-05-04 11:00'); select is(pg_temp.xp('Sea One'), 150, 'less for one it knows');
insert into public.matches (id, kind, crew_a, crew_b, status, club_id, starts_at) values ('00000000-0000-0000-0000-0000000ea001', 'rival', pg_temp.crew('Sea One'), pg_temp.crew('Sea Two'), 'on', pg_temp.club(5), '2027-05-05 18:00+01');
insert into public.match_players select '00000000-0000-0000-0000-0000000ea001', v.side, v.slot, pg_temp.id(v.x), false, 'in' from (values ('a', 1, 'a'), ('a', 2, 'b'), ('b', 1, 'c'), ('b', 2, 'd')) v(side, slot, x);
select pg_temp.scan('c', 5, '2027-05-05 17:50'); select is(pg_temp.xp('Sea One'), 350, 'playing another Crew, as soon as one scans');
select is(pg_temp.xp('Sea Two'), 200, 'for both Crews');
select is(public.crew_level_no(pg_temp.crew('Sea One')), 2, 'that''s Level 2');
insert into public.crew_quest_progress (crew_id, quest_id, progress, goal, hunters, completed_at) select pg_temp.crew('Sea One'), id, 1, 1, 2, now() from public.quests order by id limit 1;
select is(pg_temp.xp('Sea One'), 850, 'and 500 for a Crew Quest');
set local role authenticated; select pg_temp.act('b');
select is(public.my_crew_level() ->> 'level', '3', 'the page');
select is(public.my_crew_level() ->> 'to_go', '650', 'says how far to the next');
select ok(exists (select 1 from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = 'Your Crew is Level 3'), 'and everyone is told');
select is(public.set_crew_banner('ocean'), 'not_captain', 'the captain picks a banner');
select pg_temp.act('a'); select is(public.set_crew_banner('ocean'), 'locked', 'once it''s unlocked');
select is(public.set_crew_banner('ember'), 'saved', 'like the first one');
reset role;

-- Match quests -------------------------------------------------------------------------------------------
insert into public.quests (slug, title, description, cadence, rule, target, published, audience, xp) values
  ('sea-play', 'Play one', 'Play a match', 'permanent', '{"count": "matches", "match": "rival"}', 1, true, 'player', 100),
  ('sea-win', 'Win one', 'Win a match', 'permanent', '{"count": "match_wins"}', 1, true, 'player', 100),
  ('sea-crew', 'Crew one', 'Play a Crew Match', 'permanent', '{"count": "matches", "match": "crew"}', 1, true, 'player', 100);
update public.matches set status = 'done', sets = '[[6,1],[6,1]]', finished = true, winner = 'a', scored_side = 'a', scored_at = now(), confirmed_at = now() where id = '00000000-0000-0000-0000-0000000ea001';
select is((select string_agg(q.slug, ' ' order by q.slug) from public.quest_progress p join public.quests q on q.id = p.quest_id where p.user_id = pg_temp.id('a') and q.slug like 'sea-%' and p.completed_at is not null), 'sea-play sea-win', 'a confirmed win moves both');
select is((select string_agg(q.slug, ' ' order by q.slug) from public.quest_progress p join public.quests q on q.id = p.quest_id where p.user_id = pg_temp.id('c') and q.slug like 'sea-%' and p.completed_at is not null), 'sea-play', 'and playing counts for the losers');

select * from finish();
rollback;

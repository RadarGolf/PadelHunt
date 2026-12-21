begin;
create extension if not exists pgtap with schema extensions;
-- These tests cover the rolling crown window (the live default is monthly since migration 38).
update public.settings set value = 'false' where key = 'crowns.monthly';
update public.settings set value = '2' where key = 'crowns.min_visits';
select plan(30);
-- These tests cover every club; Gold-only gating is tested in gold_extras.test.sql.
update public.settings set value = 'false' where key in ('crowns.gold_only', 'reviews.gold_only');

-- Three players: d1 and d2 are public, d3 is private. d1 and d2 are friends and share a home town.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'd1@test.local'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@test.local'),
  ('00000000-0000-0000-0000-0000000000d3', 'd3@test.local');
update public.profiles set handle = 'crown_d1' where id = '00000000-0000-0000-0000-0000000000d1';
update public.profiles set handle = 'crown_d2' where id = '00000000-0000-0000-0000-0000000000d2';
update public.profiles set handle = 'crown_d3', is_public = false where id = '00000000-0000-0000-0000-0000000000d3';
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b,
                                (select slug from public.clubs where tour_ref = 'C001') as a_slug,
                                (select id from public.areas where kind = 'city' order by id limit 1) as town;
grant select on ids to authenticated, anon;
update public.profiles set home_area_id = (select town from ids)
 where id in ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2');
insert into public.friendships (requester, addressee, status)
values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2', 'accepted');

create function pg_temp.scan(who text, club bigint, days_ago integer) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values (('00000000-0000-0000-0000-0000000000' || who)::uuid, club, 'location',
          now() - make_interval(days => days_ago), ((now() at time zone 'Europe/London')::date - days_ago));
$$;
create function pg_temp.as_player(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- ---------- XP: the first scan lands exactly on Level 2 ----------
select is((select xp from public.quests where slug = 'first-club'), 100, 'First Bag pays 100 XP');
select is((select title from public.quests where slug = 'first-club'), 'First Bag', 'First Blood is now First Bag');
select ok((select xp from public.quests where slug = 'clubs-50') > (select xp from public.quests where slug = 'clubs-10'),
          'bigger milestones pay more');
select pg_temp.scan('d1', (select a from ids), 200);
select is((select level from public.player_progress where user_id = '00000000-0000-0000-0000-0000000000d1'), 2,
          'one first scan reaches Level 2');
select ok((select xp from public.player_progress where user_id = '00000000-0000-0000-0000-0000000000d1')
          < (select xp_required from public.levels where level = 3), 'and stays under Level 3');

-- ---------- Crowns ----------
-- d1: 3 visits at A in the window (plus the old one above, outside it). d2: 2 visits. d3 (private): 5 visits.
select pg_temp.scan('d1', (select a from ids), 10);
select pg_temp.scan('d1', (select a from ids), 9);
select pg_temp.scan('d1', (select a from ids), 8);
select pg_temp.scan('d2', (select a from ids), 5);
select pg_temp.scan('d2', (select a from ids), 4);
select pg_temp.scan('d3', (select a from ids), d) from generate_series(1, 5) d;

select is((select user_id from public.crown_holders() where club_id = (select a from ids)),
          '00000000-0000-0000-0000-0000000000d1'::uuid, 'most visits in the window holds the crown');
select is((select visits from public.crown_holders() where club_id = (select a from ids)), 3,
          'visits outside the window do not count');
select ok(not exists (select 1 from public.club_visit_ranks() where user_id = '00000000-0000-0000-0000-0000000000d3'),
          'private players are not ranked');
select ok(not exists (select 1 from public.crown_holders() where club_id = (select b from ids)),
          'no crown without enough visits');

select pg_temp.as_player('d2');
select is((public.club_crown_board((select a_slug from ids)) -> 'holder' ->> 'handle'), 'crown_d1', 'board shows the holder');
select is((public.club_crown_board((select a_slug from ids)) -> 'me' ->> 'to_crown')::int, 2,
          'and how many visits the caller needs to take it');
select is(jsonb_array_length(public.club_crown_board((select a_slug from ids)) -> 'rows'), 2, 'board lists public players only');
reset role;

select pg_temp.as_player('d3');
select is((public.club_crown_board((select a_slug from ids)) -> 'me' ->> 'visits')::int, 5,
          'a private player still sees their own visits');
select is((public.club_crown_board((select a_slug from ids)) -> 'me' ->> 'ranked')::boolean, false, 'marked unranked');
reset role;

set local role anon;
set local request.jwt.claims = '{}';
select ok(public.club_crown_board((select a_slug from ids)) -> 'me' = 'null'::jsonb, 'anon gets the board without a me row');
reset role;

-- ---------- Leaderboards ----------
select pg_temp.scan('d2', (select b from ids), 3);
select pg_temp.as_player('d1');
select is((public.leaderboard('friends', 'visits', 'all') -> 'rows' -> 0 ->> 'handle'), 'crown_d1', 'friends board by visits');
select is((public.leaderboard('friends', 'visits', 'all') -> 'players')::int, 2, 'friends board has me and my friend');
select is((public.leaderboard('town', 'clubs', 'all') -> 'rows' -> 0 ->> 'handle'), 'crown_d2', 'town board by clubs');
select is((public.leaderboard('town', 'clubs', 'all') -> 'me' ->> 'to_next')::int, 2, 'shows how far to the next place');
select is((public.leaderboard('town', 'crowns', 'all') -> 'rows' -> 0 ->> 'handle'), 'crown_d1', 'crowns board');
select ok(not (public.leaderboard('uk', 'visits', 'all')::text like '%crown_d3%'), 'private players stay off the UK board');
select throws_ok($$ select public.leaderboard('galaxy', 'visits', 'all') $$, '22023', null, 'unknown scopes are refused');
select is(jsonb_array_length(public.activity_feed('friends') -> 'items') > 0, true, 'friend feed has items');
select ok(not (public.activity_feed('friends')::text ~ '\d{2}:\d{2}'), 'feed carries days, never times');
reset role;

-- ---------- Physical rewards ----------
insert into public.phone_verifications (user_id, phone_hash) values ('00000000-0000-0000-0000-0000000000d1', 'hash-d1');
update public.rewards set active = true where title = 'PadelHunt metal coin';
select is((public.grant_reward('00000000-0000-0000-0000-0000000000d1',
                               (select id from public.rewards where title = 'PadelHunt metal coin')) ->> 'result'),
          'needs_address', 'a physical reward waits for an address');

select pg_temp.as_player('d1');
select is(public.give_shipping_address((select id from public.my_shipments limit 1), 'Dee One', '1 Court Lane', null,
                                       'Manchester', 'm11ae'), 'saved', 'the player gives their address');
select is((select postcode from public.my_shipments limit 1), 'M1 1AE', 'postcode is tidied');
reset role;

select pg_temp.as_player('d2');
select is((select count(*)::int from public.reward_shipments), 0, 'other players cannot read addresses');
select is(public.give_shipping_address((select id from public.reward_shipments
                                         where user_id = '00000000-0000-0000-0000-0000000000d1' limit 1),
                                       'Hacker', '2 Evil Road', null, 'Leeds', 'LS1 1AA'), 'not_found',
          'or change them');
reset role;

set local role anon;
select throws_ok($$ select count(*) from public.reward_shipments $$, '42501', null, 'anon cannot touch shipments');
reset role;

select * from finish();
rollback;

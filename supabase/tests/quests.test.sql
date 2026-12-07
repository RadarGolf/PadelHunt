begin;
create extension if not exists pgtap with schema extensions;
select plan(53);
-- These tests count visits against fixed club badge tiers, whatever the shipped defaults are.
update public.settings set value = '5' where key = 'club_badge.silver_visits';
update public.settings set value = '15' where key = 'club_badge.gold_visits';

-- d1 hunter, d2 and d3 friends-to-be, d4 invited newcomer, d5 editor
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'q-hunter@test.local'),
  ('00000000-0000-0000-0000-0000000000d2', 'q-pal@test.local'),
  ('00000000-0000-0000-0000-0000000000d3', 'q-other@test.local'),
  ('00000000-0000-0000-0000-0000000000d4', 'q-new@test.local'),
  ('00000000-0000-0000-0000-0000000000d5', 'q-editor@test.local');
update public.profiles set handle = 'qhunter' where id = '00000000-0000-0000-0000-0000000000d1';
update public.profiles set handle = 'qpal' where id = '00000000-0000-0000-0000-0000000000d2';
update public.profiles set handle = 'qother' where id = '00000000-0000-0000-0000-0000000000d3';
update public.profiles set created_at = now() - interval '30 days' where id <> '00000000-0000-0000-0000-0000000000d4';
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000d5', 'editor');

create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b,
                                (select id from public.clubs where tour_ref = 'C003') as c,
                                (select id from public.clubs where tour_ref = 'C004') as d;
grant select on ids to authenticated;

-- Club facts for the test: four nations, a home town with two partner clubs.
update public.clubs set nation = 'scotland' where id = (select b from ids);
update public.clubs set nation = 'wales' where id = (select c from ids);
update public.clubs set nation = 'northern-ireland' where id = (select d from ids);
update public.clubs set partner_status = 'active' where id in ((select a from ids), (select b from ids));
-- Club a joined PadelHunt just before the test scans, so it counts as newly added for First Footer.
update public.clubs set partner_since = '2026-11-01 09:00+00' where id = (select a from ids);
insert into public.areas (kind, name, slug) values ('city', 'Testville', 'city-testville');
insert into public.club_areas (club_id, area_id)
select x, (select id from public.areas where slug = 'city-testville') from (select a as x from ids union all select b from ids) t;
update public.quests set coins = 40 where slug = 'night-owl';

create function pg_temp.done(who text, quest text) returns boolean language sql as $$
  select coalesce((select qp.completed_at is not null from public.quest_progress qp join public.quests q on q.id = qp.quest_id
                   where q.slug = quest and qp.user_id = ('00000000-0000-0000-0000-0000000000' || who)::uuid), false);
$$;
create function pg_temp.progress(who text, quest text) returns integer language sql as $$
  select coalesce((select qp.progress from public.quest_progress qp join public.quests q on q.id = qp.quest_id
                   where q.slug = quest and qp.user_id = ('00000000-0000-0000-0000-0000000000' || who)::uuid), 0);
$$;
create function pg_temp.scan(who text, club bigint, uk_time text) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values (('00000000-0000-0000-0000-0000000000' || who)::uuid, club, 'location',
          (uk_time::timestamp at time zone 'Europe/London'), uk_time::date);
$$;

-- ===== Content =====
select is((select count(*)::int from public.quests where slug in (
  'county-champion','traveller','farming-clubs','night-owl','ooo-friends','coast-to-coast','outdoorsy','clubs-50',
  'single-pringle','padel-and-scran','early-doors','lunch-break-legend','double-header','hat-trick-hero','weekend-warrior',
  'week-long-wonder','same-time-next-week','new-year-new-club','twelve-months-strong','four-nations','border-hopper',
  'long-haul','counties-10','half-the-map','beside-the-seaside','capital-gains','island-life','home-sweet-home',
  'loyal-legend','local-hero','over-the-fence','town-takeover','roof-over-your-head','rain-or-shine','big-venue-energy',
  'glass-act','pint-and-padel','brew-crew','racket-switch','gym-bunny','pick-n-mix','fresh-paint','tag-team',
  'full-court-press','recruitment-drive','follow-the-leader','away-day','swapsies','first-footer','trailblazer',
  'clubs-10','clubs-25','the-centurion','bronze-age','silver-service','golden-balls','clean-sweep')), 57,
  'all 57 approved quests exist');
select is((select title from public.quests where slug = 'clubs-50'), 'Padel Nomad', 'milestones take their coin names');
select is((select string_agg(title, ', ' order by slug) from public.quests where slug in ('clubs-10', 'clubs-25', 'counties-3', 'counties-10')),
          'Club Collector, Road Warrior, Country Mile, County Hopper', 'and the other milestones too');
select is((select title || ' ' || target from public.quests where slug = 'clubs-75'), 'Ultimate Hunter 75', 'Ultimate Hunter is 75 clubs');
select is((select tier::text from public.badges where slug = 'clubs-75'), 'gold', 'with a gold badge');
select is((select rule -> 'scan' ->> 'joined_within_days' from public.quests where slug = 'first-footer'), '30',
          'First Footer only counts newly added clubs');
select is((select published from public.quests where slug = 'glass-act'), false, 'Glass Act is cut from the quest set');
select is((select published from public.quests where slug = 'farming-clubs'), false, 'quests needing club facts we lack start as drafts');
select is(public.nation_from_postcode('CF10 1AA') || ' ' || public.nation_from_postcode('EH1 1AA') || ' ' ||
          public.nation_from_postcode('BT1 1AA') || ' ' || public.nation_from_postcode('M1 1AA') || ' ' ||
          public.nation_from_postcode('SY23 1AA') || ' ' || public.nation_from_postcode('SY1 1AA'),
          'wales scotland northern-ireland england wales england', 'nation from postcode, including border districts');
select throws_ok($$ insert into public.quests (slug, title, target, rule) values ('bad-rule', 'Bad rule', 1, '{"count":"nope"}') $$,
  '23514', null, 'a rule with an unknown count is refused');

-- ===== Time of day, same day, streaks =====
select pg_temp.scan('d1', (select a from ids), '2026-11-02 21:00');
select pg_temp.scan('d1', (select b from ids), '2026-11-03 01:00');
select ok(pg_temp.done('d1', 'night-owl'), 'Night Owl: two clubs between 8pm and 5am');
select ok(pg_temp.done('d1', 'early-doors'), 'Early Doors: a scan before 7am');
select is((select sum(amount)::int from public.coin_events e join public.quests q on q.id = e.quest_id
           where q.slug = 'night-owl' and e.user_id = '00000000-0000-0000-0000-0000000000d1'), 40, 'quest coins are paid');
select is(pg_temp.progress('d1', 'double-header'), 1, 'Double Header: clubs on different days do not count');
select pg_temp.scan('d1', (select c from ids), '2026-11-03 10:00');
select ok(pg_temp.done('d1', 'double-header'), 'Double Header: two clubs on one day');
select ok(pg_temp.done('d1', 'border-hopper'), 'Border Hopper: Scotland and Wales on the same day');
select is(pg_temp.progress('d1', 'four-nations'), 3, 'Four Nations: three of four so far');
select pg_temp.scan('d1', (select d from ids), '2026-11-04 18:00');
select ok(pg_temp.done('d1', 'four-nations'), 'Four Nations: all four');
select ok(not pg_temp.done('d1', 'lunch-break-legend'), 'Lunch Break Legend: not at 10am');

select pg_temp.scan('d1', (select a from ids), ('2026-11-' || d || ' 19:00')) from generate_series(10, 16) d;
select ok(pg_temp.done('d1', 'week-long-wonder'), 'Week-Long Wonder: 7 days in a row');
select is(pg_temp.progress('d1', 'same-time-next-week'), 3, 'Same Time Next Week: 3 weeks in a row at one club');
select pg_temp.scan('d1', (select a from ids), '2026-11-23 19:00');
select ok(pg_temp.done('d1', 'same-time-next-week'), 'Same Time Next Week: 4 weeks in a row');
select ok(pg_temp.done('d1', 'first-footer'), 'First Footer: first player to scan a newly added club');

-- ===== Home =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated","aal":"aal1"}';
select lives_ok($$ update public.profiles set home_club_id = (select a from ids),
                   home_area_id = (select id from public.areas where slug = 'city-testville')
                   where id = auth.uid() $$, 'players pick a home club and town');
select throws_ok($$ update public.profiles set invited_by = '00000000-0000-0000-0000-0000000000d3' where id = auth.uid() $$,
  '42501', null, 'players cannot say who invited them');
reset role;
select is(pg_temp.progress('d1', 'home-sweet-home'), 9, 'Home Sweet Home counts visits to the home club');
select ok(pg_temp.done('d1', 'town-takeover'), 'Town Takeover: every partner club in the home town');
select is((select goal from public.quest_progress qp join public.quests q on q.id = qp.quest_id
           where q.slug = 'town-takeover' and qp.user_id = '00000000-0000-0000-0000-0000000000d1'), 2,
          'and the goal is the number of partner clubs there');
select ok(not pg_temp.done('d1', 'loyal-legend'), 'Loyal Legend: not gold yet at 9 visits');
update public.settings set value = '10' where key = 'club_badge.gold_visits';
select pg_temp.scan('d1', (select a from ids), '2026-11-24 19:00');
select ok(pg_temp.done('d1', 'home-sweet-home'), 'Home Sweet Home: 10 visits');
select ok(pg_temp.done('d1', 'loyal-legend'), 'Loyal Legend follows the admin-set Gold badge visits');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3","role":"authenticated","aal":"aal1"}';
select is((select tier::text from public.my_collection where club_id = (select a from ids)), null,
          'my_collection is private to the signed-in player');
reset role;

-- ===== Friends =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated","aal":"aal1"}';
select is(public.send_friend_request('@qpal'), 'sent', 'ask a friend by username');
select is(public.send_friend_request('nobody-here'), 'not_found', 'unknown usernames are not found');
select is(public.send_friend_request('qhunter'), 'self', 'you cannot friend yourself');
select is((select tier::text from public.my_collection where club_id = (select a from ids)), 'gold', 'my collection shows club badge tiers');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.friendships), 0, 'others cannot see the request');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated","aal":"aal1"}';
select is((select state from public.my_friends() where handle = 'qhunter'), 'incoming', 'the request shows up for them');
select is(public.respond_friend_request('00000000-0000-0000-0000-0000000000d1', true), 'accepted', 'and they accept');
reset role;

select pg_temp.scan('d2', (select c from ids), '2026-11-03 10:30');
select ok(pg_temp.done('d1', 'tag-team') and pg_temp.done('d2', 'tag-team'), 'Tag Team: friends at one club within the hour');
select is(pg_temp.progress('d2', 'follow-the-leader'), 1, 'Follow the Leader: a club a friend scanned first');
select ok(not pg_temp.done('d2', 'first-footer'), 'First Footer: not if someone got there first');

-- ===== Invites =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated","aal":"aal1"}';
select ok(public.my_invite_code() ~ '^[0-9a-f]{12}$', 'a player gets an invite code');
select is(public.my_invite_code(), (select code from public.invite_codes), 'the same code each time, and they can read their own');
create temp table d1_code on commit drop as select public.my_invite_code() as code;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated","aal":"aal1"}';
select is((select count(*) from public.invite_codes), 0::bigint, 'other players cannot read invite codes');
select throws_ok($$ insert into public.invite_codes (user_id, code) values (auth.uid(), 'abc') $$, '42501', null,
                 'players cannot pick their own invite code');
select is(public.accept_invite((select code from d1_code)), 'qhunter',
          'a newcomer accepts an invite link');
set local role anon;
select throws_ok($$ select code from public.invite_codes $$, '42501', null, 'signed-out visitors cannot read invite codes');
set local role authenticated;
reset role;
select is((select invited_by from public.profiles where id = '00000000-0000-0000-0000-0000000000d4'),
          '00000000-0000-0000-0000-0000000000d1'::uuid, 'and it records who invited them');
select pg_temp.scan('d4', (select b from ids), '2026-11-25 12:00');
select ok(pg_temp.done('d1', 'recruitment-drive'), 'Recruitment Drive: the invited friend scanned a club');

-- ===== Safety and admin =====
insert into public.quests (slug, title, target, published, rule)
values ('broken-quest', 'Broken quest', 1, true, '{"count":"clubs","club":{"min_courts":"lots"}}');
select lives_ok($$ select pg_temp.scan('d3', (select a from ids), '2026-11-25 12:00') $$,
  'a quest with a bad value is skipped instead of stopping scans');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d5","role":"authenticated","aal":"aal2"}';
select is(public.quest_rule_club_count('{"count":"clubs","club":{"tags_any":["england"]}}'), 1,
          'the builder counts partner clubs that match a rule');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3","role":"authenticated","aal":"aal2"}';
select throws_ok($$ select public.quest_rule_club_count('{}') $$, '42501', null, 'only editors can use the builder check');
reset role;

select * from finish();
rollback;

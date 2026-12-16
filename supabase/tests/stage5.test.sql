begin;
create extension if not exists pgtap with schema extensions;
select plan(64);
-- The old phone-check rules (before Hunter Pro); Pro rules are tested in hunter_pro.test.sql.
update public.settings set value = 'true' where key = 'rewards.require_phone';
update public.settings set value = 'false' where key = 'rewards.codes_pro_only';
-- These tests cover every club; Gold-only gating is tested in gold_extras.test.sql.
update public.settings set value = 'false' where key in ('crowns.gold_only', 'reviews.gold_only');

-- c1 player (old account), c2 rival, c3 club owner of club A, c4 moderator, c5 brand-new account
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'reviewer@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'rival5@test.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'owner5@test.local'),
  ('00000000-0000-0000-0000-0000000000c4', 'mod5@test.local'),
  ('00000000-0000-0000-0000-0000000000c5', 'newbie@test.local');
update public.profiles set created_at = now() - interval '3 days' where id <> '00000000-0000-0000-0000-0000000000c5';
update public.profiles set handle = 'reviewer', is_public = true where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set handle = 'rival5', is_public = true where id = '00000000-0000-0000-0000-0000000000c2';
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000c4', 'moderator');

create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b,
                                (select slug from public.clubs where tour_ref = 'C001') as a_slug,
                                (select slug from public.clubs where tour_ref = 'C002') as b_slug;
grant select on ids to authenticated, anon;
insert into public.club_members (club_id, user_id, role) values ((select a from ids), '00000000-0000-0000-0000-0000000000c3', 'owner');

-- The approved base quests are tested in quests.test.sql; keep them out of the way here.
update public.quests set published = false
 where slug not in ('first-club', 'clubs-5', 'clubs-10', 'clubs-25', 'clubs-50', 'counties-3', 'counties-10', 'chappers-quest');

-- Mechanics only: use the original tuning (the 6 Dec numbers are tested in crowns_leaderboards.test.sql).
update public.quests set xp = null where slug = 'first-club';
update public.levels set xp_required = 500 where level = 3;

-- ===== XP from scans and quests =====
insert into public.scans (user_id, club_id, method) values ('00000000-0000-0000-0000-0000000000c1', (select a from ids), 'location');
select is((select sum(amount)::int from public.xp_events where user_id = '00000000-0000-0000-0000-0000000000c1' and reason = 'new_club'),
          100, 'a new club gives 100 XP');
select is((select amount from public.xp_events e join public.quests q on q.id = e.quest_id
           where e.user_id = '00000000-0000-0000-0000-0000000000c1' and q.slug = 'first-club'), 250,
          'finishing a quest with no discount gives the default quest XP');
select is((select xp from public.player_progress where user_id = '00000000-0000-0000-0000-0000000000c1'), 350, 'XP adds up');
select is((select level from public.player_progress where user_id = '00000000-0000-0000-0000-0000000000c1'), 2, '350 XP is level 2');
select is((select coins from public.player_progress where user_id = '00000000-0000-0000-0000-0000000000c1'), 100, 'level 2 pays 100 coins');

insert into public.scans (user_id, club_id, method, scan_day)
values ('00000000-0000-0000-0000-0000000000c1', (select a from ids), 'location', current_date - 1);
select is((select amount from public.xp_events where user_id = '00000000-0000-0000-0000-0000000000c1' and reason = 'repeat_visit'),
          10, 'a repeat visit gives 10 XP');

update public.settings set value = '150' where key = 'xp.new_club';
insert into public.scans (user_id, club_id, method, flagged)
values ('00000000-0000-0000-0000-0000000000c1', (select b from ids), 'location', true);
select is((select count(*)::int from public.xp_events e join public.scans s on s.id = e.scan_id
           where s.club_id = (select b from ids)), 0, 'flagged scans give no XP');
update public.scans set flagged = false where club_id = (select b from ids) and user_id = '00000000-0000-0000-0000-0000000000c1';
select is((select amount from public.xp_events e join public.scans s on s.id = e.scan_id
           where s.club_id = (select b from ids)), 150, 'clearing the flag pays out, at the new XP setting');
update public.scans set flagged = true where club_id = (select b from ids) and user_id = '00000000-0000-0000-0000-0000000000c1';
select is((select count(*)::int from public.xp_events e join public.scans s on s.id = e.scan_id
           where s.club_id = (select b from ids)), 0, 'flagging a scan later takes its XP back');
update public.scans set flagged = false where club_id = (select b from ids) and user_id = '00000000-0000-0000-0000-0000000000c1';
update public.settings set value = '100' where key = 'xp.new_club';
select is((select count(*)::int from public.coin_events where user_id = '00000000-0000-0000-0000-0000000000c1' and level = 2),
          1, 'level coins are paid once only');

insert into public.retailers (name) values ('Coin Shop');
insert into public.rewards (retailer_id, title, coin_price)
values ((select id from public.retailers where name = 'Coin Shop'), '5% off with coins', 100),
       ((select id from public.retailers where name = 'Coin Shop'), 'Big prize', 99999);
insert into public.reward_codes (reward_id, code) values ((select id from public.rewards where title = '5% off with coins'), 'COIN-1');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal2"}';
select is((select level from public.my_progress), 3, 'my_progress shows my level (510 XP)');
select is((select next_level_xp from public.my_progress), 900, 'and the XP for the next level');
select throws_ok($$ insert into public.xp_events (user_id, amount, reason) values ('00000000-0000-0000-0000-0000000000c1', 9999, 'adjustment') $$,
                 '42501', null, 'players cannot give themselves XP');
select throws_ok($$ update public.player_progress set coins = 99999 $$, '42501', null, 'or coins');
select throws_ok($$ select public.sync_player_progress('00000000-0000-0000-0000-0000000000c1') $$, '42501', null,
                 'players cannot run the XP engine directly');
select is(public.buy_reward((select id from public.rewards where title = 'Big prize')) ->> 'result', 'not_enough_coins',
          'cannot buy what you cannot afford');
select is(public.buy_reward((select id from public.rewards where title = '5% off with coins')) ->> 'result', 'needs_phone',
          'coin rewards need a phone check');
select is((select coins from public.my_progress), 200, 'and nothing is charged without a code');
reset role;
set local request.jwt.claims = '{}';
insert into public.phone_verifications (user_id, phone_hash) values ('00000000-0000-0000-0000-0000000000c1', 'hash-c1');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal2"}';
select is(public.buy_reward((select id from public.rewards where title = '5% off with coins')) ->> 'result', 'granted',
          'with a phone check, coins buy the code');
select is((select coins from public.my_progress), 100, 'and the price comes off the balance');

-- ===== Profiles, home town and sign-up questions =====
select throws_ok($$ update public.profiles set held_at = null, public_hidden_at = now() where id = '00000000-0000-0000-0000-0000000000c1' $$,
                 '42501', null, 'players cannot change moderator fields on their profile');
select lives_ok($$ update public.profiles set home_area_id = (select id from public.areas where kind = 'city' order by id limit 1)
                   where id = '00000000-0000-0000-0000-0000000000c1' $$, 'players pick a home town');
select lives_ok($$ update public.profiles set home_area_id = (select id from public.areas where kind = 'city' order by id offset 1 limit 1)
                   where id = '00000000-0000-0000-0000-0000000000c1' $$, 'and can fix a mistake straight away');
select throws_ok($$ update public.profiles set home_area_id = (select id from public.areas where kind = 'region' limit 1)
                    where id = '00000000-0000-0000-0000-0000000000c1' $$, 'P0001', null, 'home town must be a town, city or county');
reset role;
set local request.jwt.claims = '{}';
update public.profiles set home_area_set_at = now() - interval '2 days' where id = '00000000-0000-0000-0000-0000000000c1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal2"}';
select throws_ok($$ update public.profiles set home_area_id = (select id from public.areas where kind = 'city' order by id offset 2 limit 1)
                    where id = '00000000-0000-0000-0000-0000000000c1' $$, 'P0001', null, 'but then waits a month to change it');
select lives_ok($$ insert into public.player_preferences (user_id, play_frequency, court_preference, answered_at)
                   values ('00000000-0000-0000-0000-0000000000c1', 'weekly', 'indoor', now()) $$, 'players save sign-up answers');
select is(public.player_insights(), null, 'players cannot see the insight totals');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.player_preferences), 0, 'nobody else can read my answers');
select throws_ok($$ insert into public.player_preferences (user_id) values ('00000000-0000-0000-0000-0000000000c1') $$,
                 '42501', null, 'or write them');

-- ===== Reviews =====
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated","aal":"aal2"}';
select throws_ok(format($$ select public.submit_review(%L, 5) $$, (select a_slug from ids)), 'P0001', null,
                 'brand-new accounts cannot review yet');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal2"}';
select throws_ok(format($$ select public.submit_review(%L, 5) $$, (select a_slug from ids)), 'P0001', null,
                 'players must scan a club before rating it');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal2"}';
select throws_ok(format($$ select public.submit_review(%L, 5) $$, (select a_slug from ids)), 'P0001', null,
                 'club owners cannot rate their own club');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal2"}';
select is(public.submit_review((select a_slug from ids), 4, 5, 3, null, null, 'Great courts, friendly staff.', date '2026-11-14') ->> 'status',
          'live', 'a scanned player can rate the club');
select is((select verified_visit from public.reviews where user_id = '00000000-0000-0000-0000-0000000000c1'), true, 'marked as a verified visit');
select is((select played_month from public.reviews where user_id = '00000000-0000-0000-0000-0000000000c1'), date '2026-11-01',
          'only the month played is kept');
select is(public.submit_review((select a_slug from ids), 5, null, null, null, null, 'Even better second time.') ->> 'status', 'live',
          'editing a review updates it');
select is((select count(*)::int from public.reviews where user_id = '00000000-0000-0000-0000-0000000000c1'), 1, 'one review per club');
select throws_ok($$ update public.reviews set overall = 1 $$, '42501', null, 'reviews only change through submit_review');
select is(public.submit_review((select b_slug from ids), 2, null, null, null, null, 'Call me on 07700 900123 for lessons') ->> 'status',
          'held', 'phone numbers in reviews wait for a moderator');

reset role;
select is((select live_count from public.club_review_stats where club_id = (select a from ids)), 1, 'club stats count live reviews');
select is((select average from public.club_review_stats where club_id = (select a from ids)), 5.0::numeric, 'and keep the average');
select is((select player_score from public.club_map_pins where id = (select a from ids)), null, 'the score stays hidden until 5 reviews');

-- Club reply
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal2"}';
select throws_ok(format($$ select public.reply_to_review(%s, 'Thanks!') $$,
                        (select id from public.reviews where club_id = (select a from ids))), '42501', null,
                 'only the club can reply');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal2"}';
select is(public.reply_to_review((select id from public.reviews where club_id = (select a from ids)), 'Thanks for visiting!') ->> 'status',
          'live', 'the club owner replies');

set local role anon;
set local request.jwt.claims = '{}';
select is((select reply_body from public.club_reviews where club_id = (select a from ids)), 'Thanks for visiting!',
          'visitors see reviews with the club reply');
select is((select count(*)::int from public.club_reviews where club_id = (select b from ids)), 0, 'held reviews are not public');
select throws_ok($$ select count(*) from public.reports $$, '42501', null, 'visitors cannot read reports');
select throws_ok($$ select count(*) from public.player_preferences $$, '42501', null, 'or sign-up answers');

-- Reports: three reports hide a review until a moderator decides
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal2"}';
select throws_ok(format($$ select public.report_content('review', 'spam', %s) $$, (select id from public.reviews where club_id = (select a from ids))),
                 'P0001', null, 'you cannot report your own review');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal2"}';
select is(public.report_content('review', 'fake', (select id from public.reviews where club_id = (select a from ids))), 'reported', 'first report');
select is(public.report_content('review', 'fake', (select id from public.reviews where club_id = (select a from ids))), 'already_reported',
          'one report per person');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal2"}';
select is(public.report_content('review', 'offensive', (select id from public.reviews where club_id = (select a from ids))), 'reported', 'second report');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated","aal":"aal2"}';
select is(public.report_content('review', 'spam', (select id from public.reviews where club_id = (select a from ids))), 'held',
          'the third report hides the review');
select throws_ok(format($$ select public.moderate('review', 'approve', %s) $$, (select a from ids)), '42501', null,
                 'players cannot moderate');

-- Moderator decides
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated","aal":"aal2"}';
select lives_ok(format($$ select public.moderate('review', 'approve', %s) $$,
                       (select id from public.reviews where club_id = (select a from ids))), 'a moderator approves it');
select lives_ok(format($$ select public.moderate('review', 'remove', %s, null, 'Advertising is not allowed', true) $$,
                       (select id from public.reviews where club_id = (select b from ids))), 'and removes the advert, holding the account');
reset role;
select is((select status::text from public.reviews where club_id = (select a from ids)), 'live', 'approved review is live again');
select is((select count(*)::int from public.reports where status = 'dismissed'), 3, 'its reports are dismissed');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal2"}';
select is((select removed_reason from public.reviews where club_id = (select b from ids)), 'Advertising is not allowed',
          'the author sees why it was removed');
select throws_ok(format($$ select public.submit_review(%L, 5) $$, (select a_slug from ids)), 'P0001', null,
                 'a held account cannot post reviews');

-- ===== Levels are data =====
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal2"}';
select throws_ok($$ select public.save_levels('[{"level":1,"xp_required":0},{"level":2,"xp_required":1}]') $$, '42501', null,
                 'players cannot change levels');
reset role;
set local request.jwt.claims = '{}';
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000c2', 'editor');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal2"}';
select throws_ok($$ select public.save_levels('[{"level":1,"xp_required":0},{"level":2,"xp_required":500},{"level":3,"xp_required":400}]') $$,
                 'P0001', null, 'levels must need more XP each time');
select is(public.save_levels('[{"level":1,"xp_required":0},{"level":2,"xp_required":100,"coins":50},{"level":3,"xp_required":300,"coins":50},{"level":4,"xp_required":600,"coins":75}]'),
          4, 'editors replace the level table');
reset role;
set local request.jwt.claims = '{}';
select is((select level from public.player_progress where user_id = '00000000-0000-0000-0000-0000000000c1'), 3,
          'players move to their new level straight away');

select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
select plan(26);
-- The old phone-check rules (before Hunter Pro); Pro rules are tested in hunter_pro.test.sql.
update public.settings set value = 'true' where key = 'rewards.require_phone';
update public.settings set value = 'false' where key = 'rewards.codes_pro_only';

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'editor4@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'hunter@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', 'rival@test.local');
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000b1', 'editor');
update public.profiles set handle = 'hunter', is_public = true where id = '00000000-0000-0000-0000-0000000000b2';
update public.profiles set handle = 'rival', is_public = false where id = '00000000-0000-0000-0000-0000000000b3';

create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b,
                                (select id from public.clubs where tour_ref = 'C003') as c;
grant select on ids to authenticated;

-- The approved base quests are tested in quests.test.sql; keep them out of the way here.
update public.quests set published = false
 where slug not in ('first-club', 'clubs-5', 'clubs-10', 'clubs-25', 'clubs-50', 'counties-3', 'counties-10', 'chappers-quest');

-- ===== Starter content =====
select is((select count(*)::int from public.quests where cadence = 'achievement' and published), 7, 'seven milestone quests are live');
select ok((select target from public.quests where slug = 'chappers-quest') > 50, 'Chappers Quest lists the tour clubs');
select is((select published from public.quests where slug = 'chappers-quest'), false, 'Chappers Quest starts as a draft for review');
select lives_ok($$ select public.create_starter_quests() $$, 'starter content can be re-run safely');
select is((select count(*)::int from public.badges where slug = 'first-club'), 1, 'and does not duplicate badges');

-- ===== Test quests =====
insert into public.areas (kind, name, slug) values ('county', 'Testshire', 'county-testshire');
insert into public.club_areas (club_id, area_id)
select x, (select id from public.areas where slug = 'county-testshire') from (select a as x from ids union all select b from ids) t;
insert into public.retailers (name) values ('Test Sports');
insert into public.rewards (retailer_id, title) values ((select id from public.retailers where name = 'Test Sports'), '10% off test kit');
insert into public.reward_codes (reward_id, code) values ((select id from public.rewards where title = '10% off test kit'), 'TEST-0001');
insert into public.badges (slug, name, tier) values ('testshire', 'Testshire Champion', 'silver');
insert into public.quests (slug, title, rule, target, published, badge_id, reward_id) values
  ('hunt-testshire', 'Conquer Testshire',
   jsonb_build_object('count', 'clubs', 'club', jsonb_build_object('area_id', (select id from public.areas where slug = 'county-testshire'))), 2, true,
   (select id from public.badges where slug = 'testshire'), (select id from public.rewards where title = '10% off test kit'));
insert into public.quests (slug, title, target, published) values ('secret-draft', 'Draft hunt', 1, false);
insert into public.quests (slug, title, cadence, target, published, starts_at, only_scans_in_window) values
  ('december-hunt', 'December Hunt', 'monthly', 1, true, now() + interval '1 second', true);

-- ===== Engine =====
insert into public.scans (user_id, club_id, method) values ('00000000-0000-0000-0000-0000000000b2', (select a from ids), 'location');
select isnt((select completed_at from public.quest_progress qp join public.quests q on q.id = qp.quest_id
             where q.slug = 'first-club' and qp.user_id = '00000000-0000-0000-0000-0000000000b2'), null, 'first scan completes First Bag');
select ok(exists (select 1 from public.user_badges ub join public.badges b on b.id = ub.badge_id
                  where b.slug = 'first-club' and ub.user_id = '00000000-0000-0000-0000-0000000000b2'), 'and earns its badge');
select is((select progress from public.quest_progress qp join public.quests q on q.id = qp.quest_id
           where q.slug = 'hunt-testshire' and qp.user_id = '00000000-0000-0000-0000-0000000000b2'), 1, 'area quest shows 1 of 2');
select is((select count(*)::int from public.quest_progress qp join public.quests q on q.id = qp.quest_id
           where q.slug in ('secret-draft', 'december-hunt')), 0, 'draft and not-yet-started quests do not progress');

insert into public.scans (user_id, club_id, method, flagged) values ('00000000-0000-0000-0000-0000000000b2', (select b from ids), 'location', true);
select is((select progress from public.quest_progress qp join public.quests q on q.id = qp.quest_id
           where q.slug = 'hunt-testshire' and qp.user_id = '00000000-0000-0000-0000-0000000000b2'), 1, 'flagged scans do not count');
update public.scans set flagged = false where club_id = (select b from ids) and user_id = '00000000-0000-0000-0000-0000000000b2';
select isnt((select completed_at from public.quest_progress qp join public.quests q on q.id = qp.quest_id
             where q.slug = 'hunt-testshire' and qp.user_id = '00000000-0000-0000-0000-0000000000b2'), null, 'clearing the flag completes the quest');
select is((select reward_result from public.quest_progress qp join public.quests q on q.id = qp.quest_id
           where q.slug = 'hunt-testshire' and qp.user_id = '00000000-0000-0000-0000-0000000000b2'), 'needs_phone', 'reward waits for a phone check');
select is((select assigned_to from public.reward_codes where code = 'TEST-0001'), null, 'no code is handed out yet');

-- ===== Player view =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.my_quests where slug = 'secret-draft'), 0, 'players cannot see drafts');
select is((select progress from public.my_quests where slug = 'hunt-testshire'), 2, 'my_quests shows my progress');
select throws_ok($$ insert into public.quest_progress (user_id, quest_id, progress) values ('00000000-0000-0000-0000-0000000000b2', 1, 99) $$,
                 '42501', null, 'players cannot write progress');
select throws_ok($$ select public.refresh_quest_progress('00000000-0000-0000-0000-0000000000b2') $$, '42501', null, 'players cannot run the engine directly');
select is(public.claim_pending_rewards(), 0, 'still no code without a phone');

reset role;
set local request.jwt.claims = '{}';
insert into public.phone_verifications (user_id, phone_hash) values ('00000000-0000-0000-0000-0000000000b2', 'hash-b2');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated","aal":"aal2"}';
select is(public.claim_pending_rewards(), 1, 'after the phone check the reward is handed out');
select is((select code from public.my_rewards), 'TEST-0001', 'the code shows in my rewards');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.quest_progress), 0, 'players cannot see other players'' progress');
select is((public.public_profile('hunter') ->> 'clubs')::int, 2, 'public profiles show the collection count');
select is(jsonb_array_length(public.public_profile('hunter') -> 'badges'), 2, 'and the badge cabinet');
select is(public.public_profile('rival'), null, 'private profiles stay private');

-- ===== record_scan reports finished quests =====
reset role;
set local request.jwt.claims = '{}';
update public.clubs set partner_status = 'active', location_precision = 'exact',
  location = extensions.st_makepoint(-1.5, 53.8)::extensions.geography where id = (select c from ids);
insert into public.club_scan_codes (club_id, code) values ((select c from ids), 'TESTCODE12345678');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal2"}';
create temp table scan_out as
  select public.record_scan((select slug from public.clubs where id = (select c from ids)), 'TESTCODE12345678', 53.8, -1.5, 10) as r;
select is((select r -> 'completed' -> 0 ->> 'badge' from scan_out), 'First Bag', 'the scan result names the quest just finished');
select is((select r -> 'completed' -> 0 ->> 'slug' from scan_out), 'first-club', 'the scan result carries the quest slug for its coin');

select * from finish();
rollback;

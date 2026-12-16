begin;
create extension if not exists pgtap with schema extensions;
select plan(30);
-- The old phone-check rules (before Hunter Pro); Pro rules are tested in hunter_pro.test.sql.
update public.settings set value = 'true' where key = 'rewards.require_phone';
update public.settings set value = 'false' where key = 'rewards.codes_pro_only';

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'editor@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'owner@carbon.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'player@test.local'),
  ('00000000-0000-0000-0000-0000000000a4', 'other@test.local');
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000a1', 'editor');
-- Give C001 an exact pin and a website for the tests.
update public.clubs set website_url = 'https://www.carbon.test/book', location_precision = 'exact',
  location = extensions.st_makepoint(-2.2051, 53.4689)::extensions.geography where tour_ref = 'C001';
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as carbon,
                                (select id from public.clubs where tour_ref = 'C002') as nicholls;
grant select on ids to authenticated;

-- ===== Claims =====
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated","aal":"aal2"}';
select lives_ok($$ select public.submit_claim((select carbon from ids), 'Olly Owner', 'Owner', 'olly@carbon.test') $$, 'a player can claim a club');
select is((select status::text from public.clubs where id = (select carbon from ids)), 'claim_pending', 'claiming marks the club pending');
select is((select domain_match from public.club_claims limit 1), true, 'work email matching the club website is flagged');
select throws_ok($$ select public.decide_claim((select id from public.club_claims limit 1), true) $$, '42501', null, 'claimants cannot approve themselves');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.club_claims), 0, 'players cannot see other people''s claims');
select lives_ok($$ select public.submit_claim((select carbon from ids), 'Imposter', 'Owner', 'me@gmail.com') $$, 'a second person can also claim');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal2"}';
select lives_ok($$ select public.decide_claim((select id from public.club_claims where work_email = 'olly@carbon.test'), true) $$, 'an editor approves the claim');
select is((select status::text from public.clubs where id = (select carbon from ids)), 'claimed', 'approved club is claimed');
select ok(exists (select 1 from public.club_members where club_id = (select carbon from ids) and user_id = '00000000-0000-0000-0000-0000000000a2' and role = 'owner'), 'claimant becomes owner');
select is((select status::text from public.club_claims where work_email = 'me@gmail.com'), 'rejected', 'competing claims are rejected');

-- ===== Partners and QR code secrecy =====
select lives_ok($$ select public.set_partner((select carbon from ids), true) $$, 'editor makes the club a partner');
select ok((select code from public.club_scan_codes where club_id = (select carbon from ids)) ~ '^[A-Za-z0-9]{16}$', 'a 16-character code is created');
create temp table code as select code from public.club_scan_codes where club_id = (select carbon from ids);
grant select on code to authenticated;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.club_scan_codes), 0, 'players cannot read QR codes');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.club_scan_codes), 1, 'the club owner can read their QR code');
select throws_ok($$ update public.clubs set partner_status = 'paused' where id = (select carbon from ids) $$, '42501', null, 'owners cannot change their own partner status');

-- ===== Scans =====
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated","aal":"aal2"}';
select is(public.record_scan((select slug from public.clubs where id = (select nicholls from ids)), 'x', 53.47, -2.2, 10)->>'result', 'not_partner', 'non-partner clubs cannot be scanned');
select is(public.record_scan((select slug from public.clubs where id = (select carbon from ids)), 'wrongcode1234567', 53.4689, -2.2051, 10)->>'result', 'invalid_code', 'wrong codes are refused');
select is(public.record_scan((select slug from public.clubs where id = (select carbon from ids)), (select code from code), 53.50, -2.2051, 10)->>'result', 'needs_staff', 'too far away asks for staff');
select is(public.record_scan((select slug from public.clubs where id = (select carbon from ids)), (select code from code), 53.4689, -2.2051, 900)->>'result', 'needs_staff', 'inaccurate location asks for staff');
select is(public.record_scan((select slug from public.clubs where id = (select carbon from ids)), (select code from code), 53.4690, -2.2050, 20)->>'result', 'collected', 'a good scan collects the club');
select is(public.record_scan((select slug from public.clubs where id = (select carbon from ids)), (select code from code), 53.4690, -2.2050, 20)->>'result', 'already_today', 'one scan per club per day');
select is((select count(*)::int from public.my_collection), 1, 'the club is in my collection');
select throws_ok($$ insert into public.scans (user_id, club_id, method) values ('00000000-0000-0000-0000-0000000000a3', (select nicholls from ids), 'location') $$, '42501', null, 'players cannot write scans directly');

-- Staff fallback: owner confirms the request made earlier for player a4
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated","aal":"aal2"}';
select is(public.record_scan((select slug from public.clubs where id = (select carbon from ids)), (select code from code))->>'result', 'needs_staff', 'no location asks for staff');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated","aal":"aal2"}';
select is(public.decide_scan_request((select id from public.scan_requests where user_id = '00000000-0000-0000-0000-0000000000a4' limit 1), true)->>'result', 'confirmed', 'club staff confirm a request');
select ok(exists (select 1 from public.scans where user_id = '00000000-0000-0000-0000-0000000000a4' and method = 'staff'), 'confirmed request becomes a scan');

-- ===== Rewards =====
reset role;
set local request.jwt.claims = '{}';
insert into public.retailers (name, website_url) values ('PDH Sports', 'https://pdhsports.com');
insert into public.rewards (retailer_id, title) values ((select id from public.retailers where name = 'PDH Sports'), '15% off');
insert into public.reward_codes (reward_id, code) select (select id from public.rewards where title = '15% off'), c from unnest(array['AAA111', 'BBB222']) c;
select is(public.grant_reward('00000000-0000-0000-0000-0000000000a3', (select id from public.rewards where title = '15% off'))->>'result', 'needs_phone', 'rewards need a verified phone');
insert into public.phone_verifications (user_id, phone_hash) values ('00000000-0000-0000-0000-0000000000a3', 'hash-1');
select is(public.grant_reward('00000000-0000-0000-0000-0000000000a3', (select id from public.rewards where title = '15% off'))->>'code', 'AAA111', 'a verified player gets a code');
select is(public.grant_reward('00000000-0000-0000-0000-0000000000a3', (select id from public.rewards where title = '15% off'))->>'result', 'already_given', 'one code per reward per player');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.reward_codes), 0, 'players cannot see unassigned codes');

select * from finish();
rollback;

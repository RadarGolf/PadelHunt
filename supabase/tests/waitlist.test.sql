begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b;
grant select on ids to anon, authenticated;

select ok((select relrowsecurity from pg_class where oid = 'public.launch_waitlist'::regclass), 'the waitlist has row level security');

set local role anon;
select throws_ok($$ select public.join_waitlist('a@wait.test', null, '{}', false) $$, '22023', null, 'consent is required');
select throws_ok($$ select public.join_waitlist('not-an-email', null, '{}', true) $$, '22023', null, 'emails are checked');
select is((public.join_waitlist(' A@Wait.Test ', null, array[(select a from ids), (select b from ids), 999999999], true) ->> 'ok')::boolean,
          true, 'anyone can join');
select lives_ok($$ select public.join_waitlist('a@wait.test', null, '{}', true) $$, 'joining twice is fine');
select throws_ok($$ select * from public.launch_waitlist $$, '42501', null, 'anon cannot read the list');
select throws_ok($$ select * from public.waitlist_report $$, '42501', null, 'or the report');
reset role;

select is((select email from public.launch_waitlist where email like '%wait.test'), 'a@wait.test', 'the email is tidied');
select is((select cardinality(club_ids) from public.launch_waitlist where email = 'a@wait.test'), 2,
          'only real clubs are kept, and a repeat join without clubs keeps them');

-- They make an account later and confirm their email.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'a@wait.test');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000f1';
select is((select user_id from public.launch_waitlist where email = 'a@wait.test'), '00000000-0000-0000-0000-0000000000f1'::uuid,
          'the account is linked');
select is((select count(*)::int from public.club_wants where user_id = '00000000-0000-0000-0000-0000000000f1'), 2,
          'and their picks become wants');

select * from finish();
rollback;

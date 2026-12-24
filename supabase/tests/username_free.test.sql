begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'f1@example.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'f2@example.test');
update public.profiles set handle = 'Padel_Priya', is_public = false where id = '00000000-0000-0000-0000-0000000000f1';
update public.profiles set handle = 'courtney' where id = '00000000-0000-0000-0000-0000000000f2';

set local role anon;
select throws_ok($$ select public.username_free('anyone') $$, '42501', null, 'visitors cannot check usernames');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated","aal":"aal1"}';
select ok(public.username_free('nobody_has_this'), 'an unused username is free');
select ok(not public.username_free('Padel_Priya'), 'a private player''s username is taken');
select ok(not public.username_free('padel_priya'), 'capitals do not get round it');
select ok(public.username_free('Courtney'), 'your own username is free to you');
select ok(not public.username_free('ab'), 'too short is not free');
select ok(not public.username_free('has space'), 'nor is one with a space');
select throws_ok(
  $$ update public.profiles set handle = 'PADEL_PRIYA' where id = '00000000-0000-0000-0000-0000000000f2' $$,
  '23505', null, 'and saving a taken username is refused');
select lives_ok(
  $$ update public.profiles set handle = 'courtney_2' where id = '00000000-0000-0000-0000-0000000000f2' $$,
  'a free one saves');

select * from finish();
rollback;

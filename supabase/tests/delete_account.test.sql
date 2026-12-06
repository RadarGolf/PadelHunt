begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'd1@example.test'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@example.test'),
  ('00000000-0000-0000-0000-0000000000d3', 'd3@example.test');
select set_config('padelhunt.trusted', 'on', true);
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000d3', 'moderator');
insert into public.friendships (requester, addressee, status)
  values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2', 'accepted');
select set_config('padelhunt.trusted', 'off', true);

set local role anon;
select throws_ok($$ select public.delete_my_account() $$, '42501', null, 'visitors cannot call it');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated","aal":"aal1"}';
select is(public.delete_my_account(), 'deleted', 'a player can delete their own account');

reset role;
select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-0000000000d1'), 0::bigint, 'their login is gone');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'), 0::bigint, 'and their profile');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000d2'), 1::bigint, 'other players are untouched');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3","role":"authenticated","aal":"aal1"}';
select is(public.delete_my_account(), 'staff', 'staff accounts are removed by an admin instead');

select * from finish();
rollback;

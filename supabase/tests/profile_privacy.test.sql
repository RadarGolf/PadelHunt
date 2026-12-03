begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'e1@example.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'e2@example.test'),
  ('00000000-0000-0000-0000-0000000000e3', 'e3@example.test');
select set_config('padelhunt.trusted', 'on', true);
update public.profiles set handle = 'held_one', held_at = now(), held_reason = 'Spam reviews'
 where id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set handle = 'hidden_one', public_hidden_at = now()
 where id = '00000000-0000-0000-0000-0000000000e2';
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000e3', 'moderator');
select set_config('padelhunt.trusted', 'off', true);

set local role anon;
select is((select handle::text from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'), 'held_one',
          'visitors can still read a public profile''s username');
select throws_ok($$ select held_reason from public.profiles $$, '42501', null, 'visitors cannot read hold reasons');
select throws_ok($$ select phone_verified_at from public.profiles $$, '42501', null, 'or phone check dates');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000e2'), 0::bigint,
          'profiles hidden after reports are not readable');
select throws_ok($$ select * from public.profile_holds $$, '42501', null, 'visitors cannot use the staff view');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated","aal":"aal1"}';
select is((select count(*) from public.profiles where id = auth.uid()), 1::bigint, 'a hidden player still sees their own profile');
select is((select count(*) from public.profile_holds), 0::bigint, 'players see nothing in the staff view');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated","aal":"aal2"}';
select is((select held_reason from public.profile_holds where handle = 'held_one'), 'Spam reviews',
          'staff see hold reasons');

select * from finish();
rollback;

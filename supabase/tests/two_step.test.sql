begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000002a1', 'admin2@test.local'),
  ('00000000-0000-0000-0000-0000000002a2', 'mod2@test.local');
insert into public.staff_roles (user_id, role) values
  ('00000000-0000-0000-0000-0000000002a1', 'admin'),
  ('00000000-0000-0000-0000-0000000002a2', 'moderator');
insert into public.club_contacts (club_id, email)
  select id, 'two-step@club.test' from public.clubs where tour_ref = 'C001'
  on conflict (club_id) do update set email = excluded.email;

set local role authenticated;

-- Admin signed in with only a password: treated as a player.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000002a1","role":"authenticated","aal":"aal1"}';
select ok(not public.is_admin(), 'admin without two-step is not an admin');
select ok(not public.has_staff_role(), 'admin without two-step has no staff role');
select is((select count(*)::int from public.club_contacts), 0, 'admin without two-step cannot read club contacts');
select is((select count(*)::int from public.staff_roles), 1, 'staff can still see their own role, so the site can ask for a code');

-- After entering a code.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000002a1","role":"authenticated","aal":"aal2"}';
select ok(public.is_admin(), 'admin with two-step is an admin');
select ok((select count(*)::int from public.club_contacts) >= 1, 'admin with two-step can read club contacts');

-- A token with no assurance level at all is not trusted either.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000002a2","role":"authenticated"}';
select ok(not public.has_staff_role(array['moderator']::public.staff_role[]), 'moderator without a level is not staff');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000002a2","role":"authenticated","aal":"aal2"}';
select ok(public.has_staff_role(array['moderator']::public.staff_role[]), 'moderator with two-step is staff');

select * from finish();
rollback;

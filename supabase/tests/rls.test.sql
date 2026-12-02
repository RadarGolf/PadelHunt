begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Test users
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local', '{"full_name":"Ada Admin"}'),
  ('00000000-0000-0000-0000-00000000000b', 'player@test.local', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'owner@test.local', '{}');
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000a', 'admin');
insert into public.club_members (club_id, user_id, role)
  select id, '00000000-0000-0000-0000-00000000000c', 'owner' from public.clubs where slug = 'demo-london-padel';
insert into public.club_contacts (club_id, email)
  select id, 'hello@club.test' from public.clubs where slug = 'demo-london-padel';

select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'Ada Admin', 'signup creates a profile with the provider name');

-- Anonymous visitor
set local role anon;
select ok((select count(*) from public.club_map_pins) >= 2, 'anon can read map pins');
select throws_ok($$ select * from public.club_contacts $$, '42501', null, 'anon cannot read club contacts');
select throws_ok($$ insert into public.clubs (slug, name, location) values ('x-club', 'X', extensions.st_makepoint(0,51)::extensions.geography) $$,
  '42501', null, 'anon cannot create clubs');

-- Signed-in player
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select is((select count(*)::int from public.club_contacts), 0, 'player cannot read club contacts');
update public.clubs set name = 'Hacked' where slug = 'demo-london-padel';
select is((select name from public.clubs where slug = 'demo-london-padel'), 'Demo London Padel', 'player cannot edit a club');
update public.profiles set display_name = 'Player One' where id = '00000000-0000-0000-0000-00000000000b';
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000b'), 'Player One', 'player can edit own profile');
select is((select count(*)::int from public.audit_log), 0, 'player cannot read the audit log');

-- Club owner
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';
update public.clubs set description = 'Six indoor courts' where slug = 'demo-london-padel';
select is((select description from public.clubs where slug = 'demo-london-padel'), 'Six indoor courts', 'owner can edit their club description');
select throws_ok($$ update public.clubs set status = 'claimed' where slug = 'demo-london-padel' $$,
  '42501', null, 'owner cannot change club status');

-- Admin
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select is((select count(*)::int from public.club_contacts), 1, 'admin can read club contacts');
select ok((select count(*) from public.audit_log where table_name = 'clubs') >= 1, 'club edits are audited');

select * from finish();
rollback;

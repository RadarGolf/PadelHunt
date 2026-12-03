begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'editor@test.local'),
  ('00000000-0000-0000-0000-0000000000e2', 'player@test.local');
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000e1', 'editor');

select is((select count(*)::int from public.clubs where tour_ref is not null), 106, 'seed loads all 106 tour clubs');
select ok((select count(*) from public.club_map_pins where status = 'hidden') = 0, 'hidden clubs never reach the map');

-- Players cannot import
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated","aal":"aal2"}';
select throws_ok($$ select public.import_clubs('[{"name":"Fake","lat":51,"lng":0}]') $$, '42501', null, 'players cannot import clubs');

-- Editors can, and re-importing updates instead of duplicating
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","aal":"aal2"}';
select is(public.import_clubs('[{"name":"Test Arena","google_place_id":"pid-1","lat":51.5,"lng":-0.1,"facilities":["indoor"],"indoor_courts":4}]')->>'inserted', '1', 'editor import inserts');
select is(public.import_clubs('[{"name":"Test Arena Renamed","google_place_id":"pid-1","lat":51.5,"lng":-0.1}]')->>'updated', '1', 're-import by place id updates');
select is((select count(*)::int from public.clubs where google_place_id = 'pid-1'), 1, 'no duplicate club');
select is((select total_courts from public.club_map_pins where name = 'Test Arena Renamed'), 4, 'map pins expose total courts');

-- Boundaries auto-link clubs to areas
insert into public.areas (kind, name, slug, boundary) values ('county', 'Test County', 'county-test',
  extensions.st_multi(extensions.st_buffer(extensions.st_makepoint(-0.1, 51.5)::extensions.geography, 2000)::extensions.geometry)::extensions.geography);
update public.clubs set location = extensions.st_makepoint(-0.1001, 51.5001)::extensions.geography where google_place_id = 'pid-1';
select ok(exists (select 1 from public.club_areas ca join public.areas a on a.id = ca.area_id
  join public.clubs c on c.id = ca.club_id where a.slug = 'county-test' and c.google_place_id = 'pid-1'),
  'moving a club inside a boundary links it to that area');

-- Claimed clubs keep their own name on re-import
reset role;
update public.clubs set status = 'claimed' where google_place_id = 'pid-1';

select public.import_clubs('[{"name":"Overwritten","google_place_id":"pid-1","lat":51.5,"lng":-0.1}]');
select is((select name from public.clubs where google_place_id = 'pid-1'), 'Test Arena Renamed', 'claimed clubs keep their own name');

select * from finish();
rollback;

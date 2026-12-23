begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f2', 'player@test.local'),
  ('00000000-0000-0000-0000-0000000000f3', 'editor@test.local');
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000f3', 'editor');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b;
grant select on ids to authenticated, anon, service_role;

create function pg_temp.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;

-- A is listed and gets its tag from its website; B is hidden, so it must be left alone.
update public.clubs set status = 'unclaimed', town = 'Old Town' where id = (select a from ids);
update public.clubs set status = 'hidden' where id = (select b from ids);
insert into public.areas (kind, name, slug) values ('city', 'Wrongville', 'city-wrongville');
insert into public.club_areas (club_id, area_id)
  select (select a from ids), id from public.areas where slug = 'city-wrongville';
insert into public.club_place_checks (club_id, source, source_url, postcode, town, city, county, country)
values ((select a from ids), 'website', 'https://club.test/contact', 'BD4 7SL', 'Shipley', 'Bradford', 'Bradford', 'England'),
       ((select b from ids), 'map', null, null, 'Leeds', 'Leeds', 'Leeds', 'England');

select ok((select relrowsecurity from pg_class where oid = 'public.club_place_checks'::regclass), 'the table has row level security');

set local role anon;
select throws_ok($$ select * from public.club_place_checks $$, '42501', null, 'anon cannot read it');
select throws_ok($$ select public.apply_club_places(array[1]::bigint[]) $$, '42501', null, 'anon cannot apply tags');
reset role;

select pg_temp.as_user('f2');
select is((select count(*)::int from public.club_place_checks), 0, 'players see nothing');
select throws_ok($$ select public.apply_club_places(array[1]::bigint[]) $$, '42501', null, 'players cannot apply tags');
reset role;

select pg_temp.as_user('f3');
select is((select count(*)::int from public.club_place_checks), 2, 'staff can read the checks');
select throws_ok($$ select public.apply_club_places(array[1]::bigint[]) $$, '42501', null, 'only the Action applies tags');
reset role;

set local role service_role;
select is(public.apply_club_places(array[(select a from ids), (select b from ids)]), 1, 'only the listed club is tagged');
reset role;

select is((select town from public.clubs where id = (select a from ids)), 'Shipley', 'the club gets its town');
select is((select postcode from public.clubs where id = (select a from ids)), 'BD4 7SL', 'and the postcode from its website');
select is((select array_agg(a.slug order by a.slug) from public.club_areas ca join public.areas a on a.id = ca.area_id
           where ca.club_id = (select a from ids) and a.kind in ('city', 'county', 'country')),
          array['city-bradford', 'county-bradford', 'england'], 'it is linked to its city, county and country, and the old city is dropped');
select is((select parent_id from public.areas where slug = 'city-bradford'), (select id from public.areas where slug = 'england'),
          'the new city sits under its country');
select ok((select applied_at is not null from public.club_place_checks where club_id = (select a from ids)), 'the check is marked applied');

select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- f1 and f2 are friends, f3 is a stranger with a public profile, f4 is private, f5 is held.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'f1@test.local'),
  ('00000000-0000-0000-0000-0000000000f2', 'f2@test.local'),
  ('00000000-0000-0000-0000-0000000000f3', 'f3@test.local'),
  ('00000000-0000-0000-0000-0000000000f4', 'f4@test.local'),
  ('00000000-0000-0000-0000-0000000000f5', 'f5@test.local');
select set_config('padelhunt.trusted', 'on', true);
update public.profiles set handle = 'prof_f1' where id = '00000000-0000-0000-0000-0000000000f1';
update public.profiles set handle = 'prof_f2' where id = '00000000-0000-0000-0000-0000000000f2';
update public.profiles set handle = 'prof_f3' where id = '00000000-0000-0000-0000-0000000000f3';
update public.profiles set handle = 'prof_f4', is_public = false where id = '00000000-0000-0000-0000-0000000000f4';
update public.profiles set handle = 'prof_f5', held_at = now() where id = '00000000-0000-0000-0000-0000000000f5';
select set_config('padelhunt.trusted', 'off', true);
insert into public.friendships (requester, addressee, status, accepted_at)
values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2', 'accepted', now());

create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b;
grant select on ids to authenticated;
create function pg_temp.scan(who text, club bigint, days_ago integer) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values (('00000000-0000-0000-0000-0000000000' || who)::uuid, club, 'location',
          now() - make_interval(days => days_ago), ((now() at time zone 'Europe/London')::date - days_ago));
$$;
select pg_temp.scan('f1', (select a from ids), 1);
select pg_temp.scan('f2', (select a from ids), 2);
select pg_temp.scan('f2', (select b from ids), 9);
select pg_temp.scan('f3', (select a from ids), 3);
select pg_temp.scan('f4', (select a from ids), 3);

create function pg_temp.as_player(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

set local role anon;
select throws_ok($$ select public.player_profile('prof_f2') $$, '42501', null, 'visitors cannot open profiles');
reset role;

select pg_temp.as_player('f1');
select is(public.player_profile('prof_f2') ->> 'rel', 'friend', 'a friend shows as a friend');
select is((public.player_profile('prof_f2') -> 'stats' ->> 'clubs')::int, 2, 'friends see stats');
select is((public.player_profile('prof_f2') -> 'stats' ->> 'streak')::int, 2, 'scans this week and last make a 2 week streak');
select is(public.player_profile('prof_f2') -> 'head_to_head' -> 'clubs', '[1, 2]'::jsonb, 'head to head: me first, then them');
select is((public.player_profile('prof_f2') -> 'head_to_head' ->> 'theirs_only')::int, 1, 'one club they have and I don''t');
select ok(jsonb_array_length(public.player_profile('prof_f2') -> 'recent') between 1 and 3, 'friends see up to 3 recent events');

select is(public.player_profile('prof_f3') ->> 'rel', 'none', 'a stranger is not a friend');
select is((public.player_profile('prof_f3') ->> 'common')::int, 1, 'shows clubs we both have');
select ok(not (public.player_profile('prof_f3') ? 'head_to_head'), 'no head to head with a stranger');

select is(public.player_profile('prof_f4') ->> 'private', 'true', 'a private profile shows as private');
select ok(not (public.player_profile('prof_f4') ? 'stats'), 'and hides its stats');

select ok(public.player_profile('prof_f5') is null, 'a held profile can''t be opened');
select is(public.player_profile('prof_f1') ->> 'rel', 'me', 'your own profile');

select * from finish();
rollback;

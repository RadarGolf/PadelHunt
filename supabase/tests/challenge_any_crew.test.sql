begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- a captains Any One; f captains Any Two (a's friend is in it); i captains Any Three (a stranger); k captains Any Four with a private profile.
create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000c0' || lpad(ascii(who)::text, 3, '0'))::uuid;
$$;
create temp table who as select unnest(array['a','f','i','k','z']) as x;
grant select on who to authenticated, anon;
insert into auth.users (id, email) select pg_temp.id(x), 'any-' || x || '@test.local' from who;
update public.profiles p set handle = 'any_' || w.x, is_public = w.x <> 'k' from who w where p.id = pg_temp.id(w.x);
insert into public.friendships (requester, addressee, status, accepted_at) values (pg_temp.id('a'), pg_temp.id('f'), 'accepted', now());
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
$$;
insert into public.clubs (slug, name, status, location, town, source) values
  ('any-near', 'Any Near', 'claimed', extensions.st_makepoint(-20, 40)::extensions.geography, 'Nearton', 'manual'),
  ('any-far', 'Any Far', 'claimed', extensions.st_makepoint(-21, 40)::extensions.geography, 'Farville', 'manual');
update public.profiles set home_club_id = (select id from public.clubs where slug = 'any-far') where id = pg_temp.id('i');
insert into public.crews (name, captain) values ('Any One', pg_temp.id('a')), ('Any Two', pg_temp.id('f')), ('Any Three', pg_temp.id('i')), ('Any Four', pg_temp.id('k'));
insert into public.crew_members (crew_id, user_id) select id, captain from public.crews where name like 'Any %';
create function pg_temp.crew(n text) returns bigint language sql security definer as $$ select id from public.crews where name = n $$;
create function pg_temp.names(words text default null) returns text[] language sql as $$
  select coalesce(array_agg(x ->> 'name' order by o) filter (where x ->> 'name' like 'Any %'), '{}') from jsonb_array_elements(public.find_crews(words, 40, -20)) with ordinality t(x, o) $$;
create function pg_temp.dare(n text) returns text language sql as $$
  select public.challenge_crew(pg_temp.crew(n), true, 1, 'any-near', now() + interval '5 days') ->> 'result' $$;

set local role authenticated;
select pg_temp.act('a');
select is(pg_temp.names(), array['Any Two', 'Any Three'], 'the crew a friend is in, then a stranger''s, and not a private captain''s');
select is(public.find_crews('any two') #>> '{0,known}', 'true', 'a friend''s crew is known');
select is(public.find_crews('any three') #>> '{0,known}', 'false', 'a stranger''s is not');
select is(pg_temp.names('ANY thr'), array['Any Three'], 'found by name, whatever the capitals');
select is(pg_temp.names('farv'), array['Any Three'], 'or by town');
select is(pg_temp.names('100%'), '{}'::text[], 'a percent sign is only a character');
select ok(not (public.find_crews('any three') -> 0 ? 'away'), 'how far away it is isn''t sent');
select is(pg_temp.dare('Any One'), 'no_crew', 'not your own crew');
select is(pg_temp.dare('Any Four'), 'no_crew', 'a private captain is only asked by crews they know');
select is(pg_temp.dare('Any Three'), 'sent', 'no friend needed');
select is(pg_temp.dare('Any Three'), 'already', 'one at a time');

select pg_temp.act('i');
select ok(exists (select 1 from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = 'A challenge has arrived'), 'their captain hears');
select is(public.answer_challenge((public.my_fixtures() #>> '{fixtures,0,id}')::uuid, 'decline'), 'declined', 'and says not this time');
select pg_temp.act('a');
select is(pg_temp.dare('Any Three'), 'asked_lately', 'a stranger waits a week to ask again');
reset role;
alter table public.crew_fixtures disable trigger crew_fixtures_updated_at;
update public.crew_fixtures set updated_at = now() - interval '8 days' where from_crew = pg_temp.crew('Any One');
alter table public.crew_fixtures enable trigger crew_fixtures_updated_at;
set local role authenticated;
select is(pg_temp.dare('Any Three'), 'sent', 'then may');

-- Someone blocked is gone from both sides.
reset role; insert into public.blocks (blocker, blocked) values (pg_temp.id('i'), pg_temp.id('a')); set local role authenticated;
select is(pg_temp.names('any three'), '{}'::text[], 'a captain who blocked you isn''t there');
select is(pg_temp.dare('Any Three'), 'no_crew', 'and can''t be asked');

select pg_temp.act('z');
select is(public.find_crews(), '[]'::jsonb, 'without a crew there is nobody to challenge');
set local role anon;
select throws_ok($$select public.find_crews()$$, '42501', null, 'signed-out people see no crews');
reset role;
select * from finish();
rollback;

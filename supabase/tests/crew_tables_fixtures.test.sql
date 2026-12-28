begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Crew one: a (captain), b, c, d. Crew two: e (captain), f, g, h. Crew three: i on their own. a and f are friends; a and i are not.
create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000e0' || lpad(ascii(who)::text, 3, '0'))::uuid;
$$;
create temp table who as select unnest(array['a','b','c','d','e','f','g','h','i']) as x;
grant select on who to authenticated, anon;
insert into auth.users (id, email) select pg_temp.id(x), 'fix-' || x || '@test.local' from who;
update public.profiles p set handle = 'fix_' || w.x, is_public = true from who w where p.id = pg_temp.id(w.x);
insert into public.friendships (requester, addressee, status, accepted_at) values (pg_temp.id('a'), pg_temp.id('f'), 'accepted', now());
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
$$;
insert into public.crews (name, captain) values ('Fix One', pg_temp.id('a')), ('Fix Two', pg_temp.id('e')), ('Fix Three', pg_temp.id('i'));
insert into public.crew_members (crew_id, user_id, joined_at)
  select (select id from public.crews where name = case when x < 'e' then 'Fix One' when x < 'i' then 'Fix Two' else 'Fix Three' end), pg_temp.id(x), now() - interval '10 days' from who;
create function pg_temp.crew(n text) returns bigint language sql security definer as $$ select id from public.crews where name = n $$;
create temp table ids as select row_number() over (order by tour_ref) as n, id, slug from public.clubs where tour_ref in ('C001','C002','C003');
grant select on ids to authenticated, anon;
create function pg_temp.slug(k int) returns text language sql as $$ select slug from ids where n = k $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Europe/London')::date $$;
create function pg_temp.pts(h text) returns int language sql as $$ select (x ->> 'pts')::int from jsonb_array_elements(public.crew_table() -> 'rows') x where x ->> 'handle' = h $$;
create function pg_temp.has_note(t text) returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = t) $$;

-- Who won ------------------------------------------------------------------------------
select is(public.sets_winner('[[6,4],[3,6],[7,5]]', true), 'a', 'more sets wins');
select is(public.sets_winner('[[6,4],[3,6]]', true), 'draw', 'a set each is a draw');
select is(public.sets_winner('[[6,4],[3,6],[2,1]]', false), 'draw', 'a set nobody finished does not count');
select is(public.sets_winner('[[6,4],[2,3]]', false), 'a', 'but the finished ones do');
select is(public.sets_winner('[[6,"x"]]', true), null, 'nonsense is no score');
select is(public.sets_winner('[]', true), null, 'nor is nothing');
select is(public.season_view('2027-01-01') ->> 'ends', '2027-03-31', 'a season is three months');
select is(public.season_view('2027-01-01') ->> 'name', 'January to March', 'with a name');

-- The crew table ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('a');
select is(jsonb_array_length(public.crew_table() -> 'rows'), 4, 'everyone in the crew is in the table');
select is(public.add_crew_score(pg_temp.slug(1), pg_temp.today(), 'fix_b', array['fix_c', 'fix_e'], '[[6,4]]'), 'players', 'only crew mates');
select is(public.add_crew_score(pg_temp.slug(1), pg_temp.today() + 1, 'fix_b', array['fix_c', 'fix_d'], '[[6,4]]'), 'day', 'not before it is played');
select is(public.add_crew_score('nope', pg_temp.today(), 'fix_b', array['fix_c', 'fix_d'], '[[6,4]]'), 'no_club', 'at a real club');
select is(public.add_crew_score(pg_temp.slug(1), pg_temp.today(), 'fix_b', array['fix_c', 'fix_d'], '[[60,4]]'), 'score', 'with a real score');
select is(public.add_crew_score(pg_temp.slug(1), pg_temp.today(), 'fix_b', array['fix_c', 'fix_d'], '[[6,4],[6,3]]'), 'sent', 'a and b beat c and d');
select is(pg_temp.pts('fix_a'), 0, 'it does not count yet');
select is(jsonb_array_length(public.crew_table() -> 'to_answer'), 0, 'and it is not for a to agree');
create temp table m as select (public.crew_table() #>> '{recent,0,id}')::bigint as id;
select is(public.answer_crew_score((select id from m)), 'not_yours', 'a can''t agree their own score');
select pg_temp.act('b'); select is(public.answer_crew_score((select id from m)), 'not_yours', 'nor can their partner');
select pg_temp.act('e'); select is(public.answer_crew_score((select id from m)), 'not_yours', 'or another crew');
select is(public.crew_table() -> 'recent', '[]'::jsonb, 'who never see it');
select pg_temp.act('c');
select ok(pg_temp.has_note('@fix_a added a score'), 'c is told');
select is(public.crew_table() #>> '{to_answer,0,result}', 'lost', 'c sees it from their side');
select is(public.crew_table() #>> '{to_answer,0,sets,0,0}', '4', 'with their own games first');
select is(public.answer_crew_score((select id from m), '[[4,6],[6,3]]'), 'sent', 'c fixes it: a set each');
select pg_temp.act('d'); select is(public.answer_crew_score((select id from m)), 'not_yours', 'now it waits for the others');
select pg_temp.act('b'); select is(public.crew_table() #>> '{to_answer,0,result}', 'draw', 'b sees a draw');
select is(public.answer_crew_score((select id from m)), 'agreed', 'and agrees');
select is(pg_temp.pts('fix_a') + pg_temp.pts('fix_d'), 2, 'a point each');
select is(public.answer_crew_score((select id from m), '[[6,0]]'), 'not_yours', 'after that it is settled');
select is(public.drop_crew_score((select id from m)), false, 'and stays');
select public.add_crew_score(pg_temp.slug(2), pg_temp.today(), 'fix_c', array['fix_a', 'fix_d'], '[[6,1]]');
reset role; update public.crew_matches set scored_at = now() - interval '25 hours' where agreed_at is null; set local role authenticated;
select is(pg_temp.pts('fix_b'), 4, 'nobody objected, so a day later it counts');
select is(public.crew_table() #>> '{rows,0,rank}', '1', 'the top is first');
select is((select (x ->> 'rank')::int from jsonb_array_elements(public.crew_table() -> 'rows') x where x ->> 'handle' = 'fix_a'), 3, 'a is third');
select throws_ok($$select * from public.crew_matches$$, '42501', null, 'the table itself is closed');

-- Last season -----------------------------------------------------------------------------
select is(public.crew_table() -> 'ended', 'null'::jsonb, 'nothing happened last season');
reset role;
insert into public.crew_matches (crew_id, club_id, played_on, a1, a2, b1, b2, sets, winner, agreed_at)
  values (pg_temp.crew('Fix One'), (select id from ids where n = 1), public.season_start(pg_temp.today()) - 3, pg_temp.id('d'), pg_temp.id('c'), pg_temp.id('a'), pg_temp.id('b'), '[[6,1]]', 'a', now());
set local role authenticated;
select is(public.crew_table() #>> '{ended,rows,0,pts}', '3', 'last season''s end is there to see');
select is(pg_temp.pts('fix_b'), 4, 'and adds nothing to this one');
select public.season_seen();
select is(public.crew_table() -> 'ended', 'null'::jsonb, 'until it has been seen');

-- A challenge -------------------------------------------------------------------------------
select pg_temp.act('b');
select is(public.challenge_crew(pg_temp.crew('Fix Two'), true, 2, pg_temp.slug(1), now() + interval '5 days') ->> 'result', 'not_captain', 'only a captain sends a challenge');
select pg_temp.act('a');
select is(jsonb_array_length(public.crews_to_challenge()), 1, 'only the crew a friend is in');
select is(public.crews_to_challenge() #>> '{0,people,0,handle}', 'fix_f', 'with the friend first');
select is(public.challenge_crew(pg_temp.crew('Fix Three'), true, 2, pg_temp.slug(1), now() + interval '5 days') ->> 'result', 'no_crew', 'not one with no friends in it');
select is(public.challenge_crew(pg_temp.crew('Fix Two'), true, 9, pg_temp.slug(1), now() + interval '5 days') ->> 'result', 'courts', 'four courts at most');
select is(public.challenge_crew(pg_temp.crew('Fix Two'), true, 2, pg_temp.slug(1), now() - interval '5 days') ->> 'result', 'past', 'and a day to come');
select is(public.challenge_crew(pg_temp.crew('Fix Two'), true, 2, pg_temp.slug(1), now() + interval '5 days') ->> 'result', 'sent', 'sent');
select is(public.challenge_crew(pg_temp.crew('Fix Two'), true, 2, pg_temp.slug(1), now() + interval '6 days') ->> 'result', 'already', 'one at a time');
create temp table fx as select (public.my_fixtures() #>> '{fixtures,0,id}')::uuid as id;
select is(public.answer_challenge((select id from fx), 'accept'), 'not_yours', 'you can''t accept your own');
select pg_temp.act('i'); select is(public.crew_fixture((select id from fx)), null, 'another crew sees nothing');
select pg_temp.act('f'); select is(public.answer_challenge((select id from fx), 'accept'), 'not_captain', 'their captain answers');
select pg_temp.act('e');
select ok(pg_temp.has_note('A challenge has arrived'), 'and hears about it');
select is(public.crew_fixture((select id from fx)) ->> 'our_turn', 'true', 'it is their turn');
select is(public.answer_challenge((select id from fx), 'accept'), 'no_club', 'a home and away needs their own home date');
select is(public.answer_challenge((select id from fx), 'dates', pg_temp.slug(2), now() + interval '12 days', now() + interval '6 days'), 'sent', 'they suggest other dates');
select pg_temp.act('a');
select is(public.crew_fixture((select id from fx)) ->> 'dates_changed', 'true', 'a sees the dates moved');
select is(public.answer_challenge((select id from fx), 'accept'), 'on', 'and accepts');
select is(public.crew_fixture((select id from fx)) #>> '{dates,0,players,0,handle}', 'fix_a', 'the captain is in to begin with');
create temp table d as select (public.crew_fixture((select id from fx)) #>> '{dates,0,id}')::bigint as home, (public.crew_fixture((select id from fx)) #>> '{dates,1,id}')::bigint as away;
select is(public.ask_crew_to_fixture((select home from d)), 3, 'a asks the rest');
select is(public.ask_crew_to_fixture((select home from d)), 0, 'once a day');
select pg_temp.act('b'); select ok(pg_temp.has_note('It''s on') and pg_temp.has_note('Your crew needs you'), 'b hears both');
select is(public.join_fixture((select home from d), true), 'in', 'b is in');
select pg_temp.act('c'); select is(public.join_fixture((select home from d), true), 'in', 'c is in');
select pg_temp.act('d'); select is(public.join_fixture((select home from d), true), 'in', 'd is in');
select pg_temp.act('i'); select is(public.join_fixture((select home from d), true), 'not_yours', 'a stranger can''t join');

-- The score ---------------------------------------------------------------------------------
select pg_temp.act('a');
select is(public.score_fixture((select home from d), '[{"us":3},{"us":1}]'), 'too_soon', 'not before it is played');
reset role; update public.crew_fixture_dates set starts_at = now() - interval '1 minute' where id = (select home from d); set local role authenticated;
select is(public.score_fixture((select home from d), '[{"us":3}]'), 'score', 'every court needs one');
select is(public.score_fixture((select home from d), '[{"us":3,"pair":["fix_a","fix_b","fix_e"]},{"us":1,"pair":["fix_c","fix_d"]}]'), 'sent', 'won one, drew one');
select is(public.crew_fixture((select id from fx)) #>> '{dates,0,score,0,pair,1,handle}', 'fix_b', 'with who played');
select is(jsonb_array_length(public.crew_fixture((select id from fx)) #> '{dates,0,score,0,pair}'), 2, 'only our own');
select is(public.score_fixture((select home from d)), 'not_yours', 'a can''t agree their own score');
select is(jsonb_array_length(public.rivals_table() -> 'rows'), 1, 'it does not count yet');
select pg_temp.act('e');
select is((public.crew_fixture((select id from fx)) #>> '{dates,0,points,0}')::int, 1, 'the other side sees 1');
select is((public.rivals_table() ->> 'to_answer')::int, 1, 'and it is waiting for them');
select is(public.score_fixture((select home from d)), 'agreed', 'they agree');
select is(public.score_fixture((select home from d), '[{"us":3},{"us":3}]'), 'counted', 'and that is that');
select is(public.rivals_table() #>> '{rows,0,name}', 'Fix One', 'crew one is on top');
select is((public.rivals_table() #>> '{rows,0,pts}')::int, 4, 'with four points');
select is((public.rivals_table() #>> '{rows,1,pts}')::int, 1, 'to one');
select is(public.rivals_table() #>> '{heads,0,them}', '4', 'head to head says the same');
select is((select coalesce(sum(amount), 0)::int from public.xp_events where user_id = pg_temp.id('a')), 0, 'winning pays no XP');
select is(public.cancel_fixture((select id from fx)), 'off', 'the second date can be called off');
select is(jsonb_array_length(public.crew_fixture((select id from fx)) -> 'dates'), 1, 'and the first one stands');
select throws_ok($$select * from public.crew_fixtures$$, '42501', null, 'the table itself is closed');
set local role anon;
select throws_ok($$select public.crew_table()$$, '42501', null, 'nothing to call signed out');

-- Leaving -------------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', true);
select lives_ok($$delete from auth.users where id = pg_temp.id('a')$$, 'an account can still be deleted');
select is((select count(*)::int from public.crew_matches where crew_id = pg_temp.crew('Fix One')), 3, 'the scores stay for the others');
select lives_ok($$delete from auth.users where id in (select pg_temp.id(x) from who)$$, 'and so can everyone''s');
select is((select count(*)::int from public.crew_fixtures), 0, 'which closes the crews and their fixtures');
select * from finish();
rollback;

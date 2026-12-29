begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
create function pg_temp.id(who text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000e3' || lpad(ascii(who)::text, 3, '0'))::uuid $$;
create function pg_temp.act(who text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true) $$;
create temp table who as select unnest(array['a','b','c','d','e','f','p']) as x;
insert into auth.users (id, email) select pg_temp.id(x), 'hth-' || x || '@test.local' from who;
update public.profiles p set handle = 'hth_' || w.x, is_public = w.x <> 'p' from who w where p.id = pg_temp.id(w.x);
insert into public.crews (name, captain) values ('Hth One', pg_temp.id('a')), ('Hth Two', pg_temp.id('e'));
create function pg_temp.crew(n text) returns bigint language sql security definer as $$ select id from public.crews where name = n $$;
insert into public.crew_members (crew_id, user_id, joined_at) select pg_temp.crew(case when x < 'e' then 'Hth One' else 'Hth Two' end), pg_temp.id(x), now() - interval '90 days' from who where x < 'g';
create temp table ids as select row_number() over (order by tour_ref) as n, id, slug from public.clubs where tour_ref in ('C001','C002','C003');

-- Three normal games: a, b, c and private p. One is still to come, one belongs to others.
insert into public.games (id, host, club_id, starts_at) select ('00000000-0000-0000-0000-0000000fe00' || n)::uuid, pg_temp.id('a'), (select id from ids where ids.n = 1), now() + make_interval(days => case n when 3 then 1 else n - 10 end) from generate_series(1, 3) n;
delete from public.game_players where game_id::text like '00000000-0000-0000-0000-0000000fe00%';
insert into public.game_players (game_id, user_id, status, via) select g.id, pg_temp.id(x), 'in', 'invite' from public.games g, unnest(array['a','b','c','p']) x where g.id::text like '00000000-0000-0000-0000-0000000fe00%';
create function pg_temp.g(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000fe00' || n)::uuid $$;

set local role authenticated; select pg_temp.act('d');
select is(public.score_game(pg_temp.g(1), 'hth_a', array['hth_b', 'hth_c'], '[[6,1],[6,1]]'), 'not_yours', 'only the players add a score');
select is(public.game_after(pg_temp.g(1)), null, 'or see one');
select pg_temp.act('a');
select is(public.score_game(pg_temp.g(3), 'hth_b', array['hth_c', 'hth_p'], '[[6,1],[6,1]]'), 'closed', 'not before it''s played');
select is(public.score_game(pg_temp.g(1), 'hth_b', array['hth_c', 'hth_d'], '[[6,1],[6,1]]'), 'players', 'with the people who were in it');
select is(public.score_game(pg_temp.g(1), 'hth_b', array['hth_c', 'hth_c'], '[[6,1],[6,1]]'), 'players', 'once each');
select is(public.score_game(pg_temp.g(1), 'hth_b', array['hth_c', 'hth_p'], '[[6,1]]'), 'sets', 'and a whole score');
select is(public.score_game(pg_temp.g(1), 'hth_b', array['hth_c', 'hth_p'], '[[6,1],[6,1]]'), 'saved', 'a and b win');
select is(public.score_game(pg_temp.g(2), 'hth_c', array['hth_b'], '[[6,4],[3,6]]', false), 'saved', 'someone can be left out, and time can run out');
select is(public.game_after(pg_temp.g(1)) #>> '{score,result}', 'won', 'a sees a win');
select is((select x ->> 'first' from jsonb_array_elements(public.game_after(pg_temp.g(1)) -> 'others') x where x ->> 'handle' = 'hth_c'), 'true', 'their first game together');
select pg_temp.act('p'); select is(public.game_after(pg_temp.g(1)) #>> '{score,result}', 'lost', 'p sees a loss');
select is(public.game_after(pg_temp.g(1)) #>> '{score,sets,0,1}', '6', 'the right way round');
select is(public.score_game(pg_temp.g(1), 'hth_c', array['hth_a', 'hth_b'], '[[4,6],[3,6]]'), 'saved', 'and any of the four can fix it');
set local role anon;
select throws_ok('select 1 from public.game_scores', '42501', null, 'nobody reads scores directly');
select throws_ok('select public.head_to_head(''hth_a'')', '42501', null, 'or a head-to-head without signing in');
reset role;

-- Crew Matches: a and b beat c and d; a and c beat b and d. Rival matches: a, b beat e, f; c, d lose to e, f; one not confirmed.
create temp table mm (id uuid, kind text, side_a text[], side_b text[], winner text, sets jsonb, ago int, ok boolean);
insert into mm values
  (gen_random_uuid(), 'crew', '{a,b}', '{c,d}', 'a', '[[6,4],[3,6],[10,7]]', 5, true), (gen_random_uuid(), 'crew', '{a,c}', '{b,d}', 'a', '[[6,4],[6,4]]', 4, true),
  (gen_random_uuid(), 'rival', '{a,b}', '{e,f}', 'a', '[[6,1],[6,1]]', 3, true), (gen_random_uuid(), 'rival', '{e,f}', '{c,d}', 'a', '[[6,1],[6,1]]', 2, true), (gen_random_uuid(), 'rival', '{a,b}', '{e,f}', 'a', '[[6,1],[6,1]]', 1, false);
insert into public.matches (id, kind, crew_a, crew_b, status, club_id, starts_at, sets, finished, winner, scored_side, scored_at, confirmed_at)
  select id, kind, pg_temp.crew(case when 'e' = any (side_a) then 'Hth Two' else 'Hth One' end), pg_temp.crew(case when 'e' = any (side_b) then 'Hth Two' else 'Hth One' end), 'done', (select id from ids where n = 1), now() - make_interval(days => ago), sets, true, winner, 'a', now(), case when ok then now() end from mm;
insert into public.match_players select id, 'a', o, pg_temp.id(x), false, 'in' from mm, unnest(side_a) with ordinality t(x, o) union all select id, 'b', o, pg_temp.id(x), false, 'in' from mm, unnest(side_b) with ordinality t(x, o);
insert into public.scans (user_id, club_id, method, scanned_at, scan_day) values (pg_temp.id('a'), (select id from ids where n = 1), 'location', now() - interval '9 days', current_date - 9), (pg_temp.id('e'), (select id from ids where n = 2), 'location', now() - interval '9 days', current_date - 9), (pg_temp.id('p'), (select id from ids where n = 3), 'location', now() - interval '9 days', current_date - 9);

set local role authenticated; select pg_temp.act('a');
create temp table h as select public.head_to_head('hth_c') as j;
select is((select j -> 'against' ->> 'w' from h), '2', 'a leads c by two, one of them a normal game');
select is((select j #>> '{against,deciders,0}' from h), '1', 'with a decider won');
select is((select j -> 'against' -> 'last' from h), '["w", "w"]'::jsonb, 'newest last');
select is((select j -> 'run' ->> 'n' from h), '2', 'on a run of two');
select is((select j -> 'together' -> 'last' from h), '["d", "w"]'::jsonb, 'and on the same side twice');
select is((select j ->> 'crew_mate' from h), 'true', 'they''re Crew mates');
select is(public.head_to_head('hth_e') #>> '{hunt,missing}', '1', 'The Hunt: e has one club a doesn''t');
select is(public.head_to_head('hth_e') #>> '{against,w}', '1', 'a score nobody confirmed isn''t in it');
select is(public.head_to_head('hth_p') #>> '{against,w}', '1', 'someone private I''ve played still has our matches');
select is(public.head_to_head('hth_p') -> 'hunt', 'null'::jsonb, 'but not their hunt');
select pg_temp.act('d'); select is(public.head_to_head('hth_p'), null, 'and nothing at all if we''ve never played');
select is(public.my_crew_record() ->> 'l', '2', 'd''s record in the Crew');
select is(public.my_crew_record() -> 'partner', 'null'::jsonb, 'with no best partner yet');
select pg_temp.act('a'); select is(public.my_crew_record() ->> 'w', '2', 'and a''s');
select is(public.my_crew_record() #>> '{partner,won}', '1', 'with one');
select pg_temp.act('b'); select is(public.my_crew_record() #>> '{toughest,handle}', 'hth_a', 'a is the toughest for b');

-- Crew against Rival ------------------------------------------------------------------------------
create temp table c as select public.crew_head_to_head(pg_temp.crew('Hth Two')) as j;
select is((select (j ->> 'w') || (j ->> 'd') || (j ->> 'l') from c), '101', 'one each');
select is((select j -> 'last' from c), '["w", "l"]'::jsonb, 'in order');
select is((select j -> 'clubs' from c), '[1, 1]'::jsonb, 'a club each');
select is((select (j ->> 'only_us') || (j ->> 'only_them') from c), '11', 'and not the same one');
select is((select j #>> '{pairs,0,wins}' from c), '1', 'our strongest pair');
select is((select j #>> '{top,1,pts}' from c), '3', 'their top scorer');
select pg_temp.act('p'); select is(public.crew_head_to_head(pg_temp.crew('Hth Two')), null, 'nobody outside sees it');
select * from finish();
rollback;

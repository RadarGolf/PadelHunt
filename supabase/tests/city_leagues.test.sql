begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
-- Seven Crews in one city: one to six have eight players, seven has nine. An admin z.
create function pg_temp.id(crew int, n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000d' || lpad(crew::text, 2, '0') || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.act(crew int, n int) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(crew, n), 'role', 'authenticated', 'aal', case when crew = 9 then 'aal2' else 'aal1' end)::text, true) $$;
create temp table who as select c, n from generate_series(1, 7) c, generate_series(1, 9) n where n < 9 or c = 7 union all select 9, 1;
insert into auth.users (id, email) select pg_temp.id(c, n), 'lg-' || c || '-' || n || '@test.local' from who;
insert into public.areas (kind, name, slug) values ('city', 'Leagueton', 'leagueton-t');
update public.profiles p set handle = 'lg_' || c || '_' || n, home_area_id = (select id from public.areas where slug = 'leagueton-t') from who where p.id = pg_temp.id(c, n);
insert into public.crews (name, captain) select 'League ' || c, pg_temp.id(c, 1) from generate_series(1, 7) c;
insert into public.crew_members (crew_id, user_id, joined_at) select (select id from public.crews where name = 'League ' || c), pg_temp.id(c, n), now() - interval '30 days' + make_interval(mins => n) from who where c < 8;
insert into public.staff_roles (user_id, role) values (pg_temp.id(9, 1), 'admin');
create function pg_temp.crew(c int) returns bigint language sql security definer as $$ select id from public.crews where name = 'League ' || c $$;
create function pg_temp.city() returns bigint language sql security definer as $$ select id from public.areas where slug = 'leagueton-t' $$;
create function pg_temp.league() returns bigint language sql security definer as $$ select id from public.leagues where area_id = pg_temp.city() and not test order by id desc limit 1 $$;
create function pg_temp.names(c int, k int default 8) returns text[] language sql as $$ select array_agg('lg_' || c || '_' || n order by n) from generate_series(1, k) n $$;

set local role authenticated;
select pg_temp.act(1, 1);
select throws_ok('select 1 from public.leagues', '42501', null, 'nobody reads the tables directly');
select throws_ok('select public.league_admin()', '42501', null, 'admin is for staff');
select throws_ok('select public.set_league_city(1, true)', '42501', null, 'and so are the switches');
select pg_temp.act(9, 1);
select is((select x ->> 'ready' from jsonb_array_elements(public.league_admin() -> 'cities') x where x ->> 'name' = 'Leagueton'), '7', 'the admin page counts Crews that are big enough');
select is(public.set_league_city(pg_temp.city(), true), 'saved', 'an admin turns a city on');
select pg_temp.act(1, 1); select is(public.my_league(), null, 'but nobody sees it while Leagues are off');
select is(public.enter_league(pg_temp.league(), pg_temp.names(1)), 'closed', 'or can enter');
reset role; update public.settings set value = 'true' where key = 'league.on'; set local role authenticated;
select pg_temp.act(1, 2); select is(public.my_league() ->> 'city', 'Leagueton', 'once they''re on, the Crew sees its city');
select is(public.enter_league(pg_temp.league(), pg_temp.names(1)), 'not_captain', 'the captain enters');
select pg_temp.act(1, 1);
select is(jsonb_array_length(public.league_pairs_to_enter()), 4, 'eight players are four pairs');
select is(public.enter_league(pg_temp.league(), pg_temp.names(1, 6)), 'pairs', 'every pair, not just some');
select is(public.enter_league(pg_temp.league(), pg_temp.names(2)), 'pairs', 'from this Crew');
select is(public.enter_league(pg_temp.league(), pg_temp.names(1)), 'entered', 'in');
select is(public.enter_league(pg_temp.league(), pg_temp.names(1)), 'already', 'once');
select is(public.leave_league(pg_temp.league()), 'left', 'and out again before it starts');
select is(public.enter_league(pg_temp.league(), pg_temp.names(1)), 'entered', 'and back');
select pg_temp.act(2, 1); select public.enter_league(pg_temp.league(), pg_temp.names(2));
select pg_temp.act(3, 1); select public.enter_league(pg_temp.league(), pg_temp.names(3));
select pg_temp.act(4, 1); select public.enter_league(pg_temp.league(), pg_temp.names(4));
select pg_temp.act(5, 1); select public.enter_league(pg_temp.league(), pg_temp.names(5));
select is(jsonb_array_length(public.my_league() -> 'crews'), 5, 'five are in');
select pg_temp.act(7, 1); select is(public.enter_league(pg_temp.league(), pg_temp.names(7)), 'started', 'the sixth starts it, with a spare player');
select pg_temp.act(6, 1); select is(public.my_league(), null, 'the seventh Crew waits for the next one');

reset role;
create temp table lg as select pg_temp.league() as id;
grant select on lg to authenticated;
select is((select count(*)::int from public.matches where league_id = (select id from lg)), 60, 'sixty matches');
select is((select array_agg(distinct n) from (select count(*) as n from public.matches m, unnest(array[m.crew_a, m.crew_b]) c where league_id = (select id from lg) group by c) x), array[20]::bigint[], 'twenty for each Crew');
select is((select array_agg(distinct n) from (select count(*) as n from public.matches m, unnest(array[m.pair_a, m.pair_b]) p where league_id = (select id from lg) group by p) x), array[5]::bigint[], 'five for each pair');
select is((select ends_on - starts_on from public.leagues where id = (select id from lg)), 91, 'thirteen weeks');

set local role authenticated; select pg_temp.act(1, 3);
select is(jsonb_array_length(public.league_matches() -> 'mine'), 5, 'my pair''s matches');
create temp table one as select (public.league_matches() #>> '{mine,0,id}')::uuid as id;
select is(public.crew_match((select id from one)) ->> 'stage', 'no_time', 'each waits for a time');
select is(public.suggest_match_time((select id from one), (select slug from public.clubs order by id limit 1), now() + interval '100 days'), 'league_over', 'before the League ends');
select is(public.suggest_match_time((select id from one), (select slug from public.clubs order by id limit 1), now() + interval '3 days'), 'sent', 'and sets one like any other match');
select is(public.pick_match_pair((select id from one), array['lg_1_3', 'lg_1_5']), 'not_yours', 'only the captain subs a player');
select is(public.call_off_match((select id from one)), 'closed', 'nobody calls a League match off');
select pg_temp.act(1, 1);
select is(public.pick_match_pair((select id from one), array['lg_1_3', 'lg_1_5']), 'saved', 'the captain can');
select is(public.pick_match_pair((select id from one), array['lg_1_3', 'lg_2_5']), 'players', 'with someone in the Crew');
create temp table pr as select (public.league_matches() #>> '{pairs,1,id}')::bigint as id;
select is(public.change_league_pair((select id from pr), array['lg_1_3', 'lg_1_6']), 'saved', 'or change a pair for the rest');
select pg_temp.act(1, 6); select is(jsonb_array_length(public.league_matches() -> 'mine'), 9, 'the matches already set stay as they were');
select pg_temp.act(2, 1); select is(public.change_league_pair((select id from pr), array['lg_1_3', 'lg_1_6']), 'not_yours', 'another captain can''t');

-- The table -----------------------------------------------------------------------------------------
reset role;
create function pg_temp.play(a int, b int, k int, won text) returns void language sql as $$
  update public.matches set status = 'done', starts_at = now() - interval '1 day', club_id = (select min(id) from public.clubs), sets = case won when 'a' then '[[6,1],[6,1]]' when 'b' then '[[1,6],[1,6]]' else '[[6,1],[1,6]]' end::jsonb, finished = won <> 'draw', winner = won, scored_side = 'a', scored_at = now(), confirmed_at = now()
   where id in (select id from public.matches where league_id = (select id from lg) and crew_a = pg_temp.crew(a) and crew_b = pg_temp.crew(b) and starts_at is null order by id limit 1) $$;
select pg_temp.play(1, 2, 0, 'b'); select pg_temp.play(1, 3, 0, 'a'); select pg_temp.play(1, 3, 1, 'a'); select pg_temp.play(2, 3, 0, 'a'); select pg_temp.play(4, 5, 0, 'draw');
select is((select string_agg(c.name || ' ' || s.pts, ', ' order by s.rnk) from public.league_standings((select id from lg)) s join public.crews c on c.id = s.crew_id where s.pts > 1), 'League 2 6, League 1 6', 'level on points, the Crew that won when they met goes ahead');
select is((select w || '-' || d || '-' || l from public.league_standings((select id from lg)) s where crew_id = pg_temp.crew(4)), '0-1-0', 'a draw is a point each');
set local role authenticated; select pg_temp.act(1, 1);
select is((select count(*)::int from jsonb_array_elements(public.crew_board() -> 'rows') x where (x ->> 'pts')::int > 0), 0, 'a League match isn''t in the Crew table');
select is(public.my_rivals(), '[]'::jsonb, 'and doesn''t make a Rival');
select is(public.my_league() ->> 'played', '5', 'five played');
reset role;

-- The end --------------------------------------------------------------------------------------------
select is(public.league_jobs(now() + interval '5 days'), 0, 'it isn''t over yet');
select is((select status || coalesce(starts_at::text, ' no time') from public.matches where id = (select id from one)), 'asking no time', 'a time nobody agreed is dropped');
select is(public.league_jobs(now() + interval '92 days'), 1, 'until the last day has gone');
select is((select walkover from public.matches where id = (select id from one)), case when (select crew_a from public.matches where id = (select id from one)) = pg_temp.crew(1) then 'a' else 'b' end, 'an unplayed match goes to the Crew that offered a time');
select is((select count(*)::int from public.season_coins where kind = 'league' and user_id in (select pg_temp.id(1, n) from generate_series(1, 8) n)), 8, 'everyone in a top three Crew wins the coin');
select is((select place from public.league_crews where league_id = (select id from lg) and crew_id = pg_temp.crew(1)), 1, 'League 1 wins it with the extra match');
set local role authenticated; select pg_temp.act(1, 2);
select is(public.my_league() ->> 'status', 'done', 'and the final table stays up');
select ok(exists (select 1 from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = 'Your Crew came 1st in Leagueton'), 'they''re told');

-- A test League -----------------------------------------------------------------------------------------
reset role; update public.settings set value = 'false' where key = 'league.on'; set local role authenticated;
select pg_temp.act(1, 2); select is(public.my_league(), null, 'switched off, it''s gone from the app again');
select pg_temp.act(9, 1); select is(public.open_test_league(pg_temp.city()), 'opened', 'an admin can still open a test one');
select pg_temp.act(1, 1); select is(public.my_league(), null, 'which players don''t see');
select * from finish();
rollback;

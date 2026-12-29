begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Crew one: a (captain), b, c, d. Crew two: e (captain), f, g, h (h is private). z is a's friend with no Crew; y is a stranger.
create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000e1' || lpad(ascii(who)::text, 3, '0'))::uuid;
$$;
create temp table who as select unnest(array['a','b','c','d','e','f','g','h','y','z']) as x;
grant select on who to authenticated, anon;
insert into auth.users (id, email) select pg_temp.id(x), 'mat-' || x || '@test.local' from who;
update public.profiles p set handle = 'mat_' || w.x, is_public = w.x <> 'h' from who w where p.id = pg_temp.id(w.x);
insert into public.friendships (requester, addressee, status, accepted_at) values (pg_temp.id('a'), pg_temp.id('z'), 'accepted', now());
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
$$;
insert into public.crews (name, captain) values ('Mat One', pg_temp.id('a')), ('Mat Two', pg_temp.id('e'));
insert into public.crew_members (crew_id, user_id, joined_at)
  select (select id from public.crews where name = case when x < 'e' then 'Mat One' else 'Mat Two' end), pg_temp.id(x), now() - interval '10 days' from who where x < 'i';
create function pg_temp.crew(n text) returns bigint language sql security definer as $$ select id from public.crews where name = n $$;
create temp table ids as select row_number() over (order by tour_ref) as n, id, slug from public.clubs where tour_ref in ('C001','C002');
update public.clubs set partner_status = 'active' where id = (select id from ids where n = 1);
update public.clubs set partner_status = 'none' where id = (select id from ids where n = 2);
grant select on ids to authenticated, anon;
create function pg_temp.slug(k int) returns text language sql as $$ select slug from ids where n = k $$;
create function pg_temp.has_note(t text) returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = t) $$;
-- Moves a match in time, as the test can't wait.
create function pg_temp.shift(m uuid, at timestamptz) returns void language sql security definer as $$ update public.matches set starts_at = at where id = m $$;
create function pg_temp.scan(who text, k int, at timestamptz) returns void language sql security definer as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day) values (pg_temp.id(who), (select id from ids where n = k), 'location', at, (at at time zone 'Europe/London')::date) on conflict do nothing $$;
create function pg_temp.pts(h text) returns int language sql as $$ select (x ->> 'pts')::int from jsonb_array_elements(public.crew_board() -> 'rows') x where x ->> 'handle' = h $$;
create temp table made (name text primary key, id uuid);
grant all on made to authenticated;
create function pg_temp.m(n text) returns uuid language sql as $$ select id from made where name = n $$;
create function pg_temp.stage(n text) returns text language sql as $$ select public.crew_match(pg_temp.m(n)) ->> 'stage' $$;

-- Scores -------------------------------------------------------------------------------
select is(public.score_problem('[[6,4],[3,6],[10,7]]', true), null, 'two sets and a decider is fine');
select is(public.score_problem('[[6,4],[3,6]]', true), 'level', 'a finished match needs a winner');
select is(public.score_problem('[[6,4]]', true), 'sets', 'and at least two sets');
select is(public.score_problem('[[6,4],[3,6]]', false), null, 'unless time ran out');
select is((select row(sets_a, sets_b, games_a, games_b, decider)::text from public.sets_tally('[[6,4],[3,6],[10,7]]', true)), '(2,1,9,10,a)', 'a decider is a set, not games');
select is((select row(sets_a, sets_b, games_a, games_b, decider)::text from public.sets_tally('[[6,4],[3,6],[6,4]]', true)), '(2,1,15,14,)', 'a third set is both');
select is((select row(sets_a, sets_b)::text from public.sets_tally('[[6,4],[2,3]]', false)), '(1,0)', 'a set nobody finished counts for nobody');

-- Nobody outside sees the tables themselves -----------------------------------------------
set local role anon;
select throws_ok('select 1 from public.matches', '42501', null, 'anon can''t read matches');
select throws_ok('select 1 from public.match_players', '42501', null, 'or who plays in them');
select throws_ok('select public.my_matches()', '42501', null, 'or call the functions');
set local role authenticated;
select throws_ok('select 1 from public.matches', '42501', null, 'players only see them through the functions');

-- Inside a Crew --------------------------------------------------------------------------
select pg_temp.act('y');
select is(public.start_match('mat_b', array['mat_c', 'mat_d']) ->> 'result', 'no_crew', 'you need a Crew to start one');
select pg_temp.act('b');
select is(public.start_match('mat_c', array['mat_d']) ->> 'result', 'players', 'and four players');
select is(public.start_match('mat_c', array['mat_c', 'mat_d']) ->> 'result', 'players', 'each of them once');
select is(public.start_match('mat_c', array['mat_z', 'mat_y']) ->> 'result', 'guests', 'with one guest a side at most');
insert into made select 'one', (public.start_match('mat_c', array['mat_a', 'mat_d']) ->> 'id')::uuid;
select is(pg_temp.stage('one'), 'no_time', 'any member can start one, and it waits for a time');
select is(public.crew_match(pg_temp.m('one')) #>> '{us,players,0,handle}', 'mat_b', 'my side comes first');
select is(public.answer_match(pg_temp.m('one'), true), 'no_time', 'nobody can say yes to no time');
select pg_temp.act('c'); select ok(pg_temp.has_note('You''re in a Crew Match'), 'the others are told');
select pg_temp.act('e'); select is(public.crew_match(pg_temp.m('one')), null, 'another Crew can''t see it');
select is(public.suggest_match_time(pg_temp.m('one'), pg_temp.slug(1), now() + interval '2 days'), 'not_yours', 'or suggest a time');
select pg_temp.act('d');
select is(public.suggest_match_time(pg_temp.m('one'), 'nope', now() + interval '2 days'), 'no_club', 'a time needs a club');
select is(public.suggest_match_time(pg_temp.m('one'), pg_temp.slug(1), now() - interval '2 days'), 'past', 'and to be coming up');
select is(public.suggest_match_time(pg_temp.m('one'), pg_temp.slug(1), now() + interval '2 days'), 'sent', 'any of the four can suggest one');
select is(public.crew_match(pg_temp.m('one')) ->> 'my_answer', 'in', 'which counts as their yes');
select is(pg_temp.stage('one'), 'waiting', 'the rest have to answer');
select is(public.nudge_match(pg_temp.m('one')), 'sent', 'they can be reminded');
select is(public.nudge_match(pg_temp.m('one')), 'lately', 'but not over and over');
select pg_temp.act('a'); select is(public.answer_match(pg_temp.m('one'), true), 'in', 'a says yes');
select pg_temp.act('b'); select is(public.answer_match(pg_temp.m('one'), true), 'in', 'b says yes');
select pg_temp.act('c'); select ok(pg_temp.has_note('@mat_d suggests a time'), 'c was told the time');
select is(public.answer_match(pg_temp.m('one'), true), 'on', 'the fourth yes sets it');
select is(pg_temp.stage('one'), 'book', 'now someone books');
select is(public.book_match(pg_temp.m('one'), 'http://nope'), 'link', 'a link has to be a safe one');
select is(public.book_match(pg_temp.m('one'), 'https://playtomic.com/x'), 'booked', 'c books');
select is(pg_temp.stage('one'), 'ready', 'all set');
select is(public.score_match(pg_temp.m('one'), '[[6,4],[6,2]]'), 'closed', 'no score before it''s played');
select is(public.answer_match(pg_temp.m('one'), false), 'out', 'c can''t make it after all');
select is(pg_temp.stage('one'), 'waiting', 'so it isn''t set any more');
select is(public.answer_match(pg_temp.m('one'), true), 'on', 'and then can');
select is(public.swap_match_partner(pg_temp.m('one'), 'mat_d'), 'saved', 'c would rather play with d');
select is((select jsonb_agg(p ->> 'handle' order by p ->> 'handle')::text from jsonb_array_elements(public.crew_match(pg_temp.m('one')) #> '{us,players}') p), '["mat_c", "mat_d"]', 'so they are a pair');
select is(public.swap_match_partner(pg_temp.m('one'), 'mat_b'), 'saved', 'and back again');
select is(pg_temp.stage('one'), 'ready', 'it stays set');

select pg_temp.shift(pg_temp.m('one'), now() - interval '2 hours');
select is(pg_temp.stage('one'), 'scan', 'once it starts, one of them has to scan');
select is(public.score_match(pg_temp.m('one'), '[[6,4],[6,2]]'), 'no_scan', 'before there can be a score');
select pg_temp.scan('d', 2, now() - interval '1 hour'); select is(pg_temp.stage('one'), 'scan', 'not at another club');
select pg_temp.scan('d', 1, now() - interval '1 hour'); select is(pg_temp.stage('one'), 'score', 'one scan does for all four');
select is(public.score_match(pg_temp.m('one'), '[[6,4],[3,6]]'), 'level', 'it needs a winner');
select is(public.score_match(pg_temp.m('one'), '[[6,4],[3,6],[10,7]]'), 'sent', 'c adds the score: b and c win');
select is(pg_temp.pts('mat_b'), 0, 'it doesn''t count yet');
select is(public.answer_match_score(pg_temp.m('one')), 'not_yours', 'c can''t confirm their own');
select pg_temp.act('d'); select is(public.answer_match_score(pg_temp.m('one')), 'not_yours', 'd waits for the captain');
select pg_temp.act('a'); select is(public.my_matches() #>> '{to_confirm,0,id}', pg_temp.m('one')::text, 'who has it on their list');
select is(public.crew_match(pg_temp.m('one')) ->> 'result', 'lost', 'from their side');
select is(public.crew_match(pg_temp.m('one')) #>> '{sets,2,0}', '7', 'with their games first');
select is(public.answer_match_score(pg_temp.m('one')), 'confirmed', 'the captain confirms');
select is(pg_temp.pts('mat_b'), 3, 'three points');
select is(pg_temp.pts('mat_c'), 3, 'for each of the pair');
select is(pg_temp.pts('mat_d'), 0, 'none for a loss');
select is(public.crew_board() #>> '{rows,0,form,0,r}', 'w', 'and the form shows it');
select pg_temp.act('c'); select ok(pg_temp.has_note('Your win is confirmed'), 'c is told');

-- A guest, and a captain on the side that adds the score ----------------------------------------
select pg_temp.act('a');
select is(public.find_guests() #>> '{friends,0,handle}', 'mat_z', 'friends come first');
select is(public.find_guests('mat_y') #>> '{others,0,handle}', 'mat_y', 'anyone public can be found');
select is(jsonb_array_length(public.find_guests('mat_') -> 'others'), 4, 'a private player isn''t in a search');
select is(public.find_guests('mat_h') #>> '{others,0,handle}', 'mat_h', 'except by their exact username');
insert into made select 'guest', (public.start_match('mat_z', array['mat_c', 'mat_d']) ->> 'id')::uuid;
select is(public.crew_match(pg_temp.m('guest')) #>> '{us,answers,1,guest}', 'true', 'z plays as a guest');
select pg_temp.act('z');
select is(public.crew_match(pg_temp.m('guest')) ->> 'stage', 'no_time', 'and can see their match');
select is(public.pick_match_pair(pg_temp.m('guest'), array['mat_z', 'mat_y']), 'not_yours', 'but can''t change who plays');
select is(public.suggest_match_time(pg_temp.m('guest'), pg_temp.slug(2), now() + interval '1 day'), 'sent', 'a guest can suggest a time');
select pg_temp.act('a'); select public.answer_match(pg_temp.m('guest'), true);
select pg_temp.act('c'); select public.answer_match(pg_temp.m('guest'), true);
select pg_temp.act('d'); select public.answer_match(pg_temp.m('guest'), true);
select pg_temp.shift(pg_temp.m('guest'), now() - interval '2 hours');
select is(pg_temp.stage('guest'), 'score', 'a club with no code needs no scan');
select pg_temp.act('z'); select is(public.score_match(pg_temp.m('guest'), '[[6,4],[4,6]]', false), 'sent', 'time ran out at a set each');
select pg_temp.act('a'); select is(public.answer_match_score(pg_temp.m('guest')), 'not_yours', 'a captain on that side can''t confirm it');
select pg_temp.act('c'); select is(public.answer_match_score(pg_temp.m('guest'), '[[6,4],[6,4]]'), 'sent', 'so c does, and fixes it');
select pg_temp.act('d'); select is(public.answer_match_score(pg_temp.m('guest')), 'not_yours', 'the fix goes to the other side');
select pg_temp.act('z'); select is(public.answer_match_score(pg_temp.m('guest')), 'not_yours', 'not to a guest');
select pg_temp.act('a'); select is(public.crew_match(pg_temp.m('guest')) ->> 'result', 'lost', 'a sees the new score');
select is(public.answer_match_score(pg_temp.m('guest')), 'confirmed', 'and confirms');
select is(pg_temp.pts('mat_c'), 6, 'c has two wins');
select is(jsonb_array_length(public.crew_board() -> 'rows'), 4, 'guests are never in the table');

-- A guest link --------------------------------------------------------------------------------
create temp table link as select public.start_match('mat_b', array['mat_c', '+link']) as r;
select ok((select r ->> 'code' from link) is not null, 'a place can wait for a link');
insert into made select 'link', (select (r ->> 'id')::uuid from link);
grant select on link to anon;
set local role anon;
select is(public.match_link((select r ->> 'code' from link)) ->> 'open', 'true', 'anyone can open it');
select is(public.match_link('nonsense'), null, 'but not guess it');
set local role authenticated;
select pg_temp.act('b'); select is(public.join_match((select r ->> 'code' from link)) ->> 'result', 'joined', 'someone already in it just goes there');
select pg_temp.act('y'); select is(public.join_match((select r ->> 'code' from link)) ->> 'result', 'joined', 'a stranger joins');
select is(public.crew_match(pg_temp.m('link')) #>> '{us,players,0,handle}', 'mat_y', 'and is in the match');
select pg_temp.act('z'); select is(public.join_match((select r ->> 'code' from link)) ->> 'result', 'gone', 'once it''s full, it''s full');
select pg_temp.act('c'); select is(public.call_off_match(pg_temp.m('link')), 'not_yours', 'players can''t call it off');
select pg_temp.act('a'); select is(public.call_off_match(pg_temp.m('link')), 'off', 'the starter can');

-- Against a Rival ----------------------------------------------------------------------------
select is(jsonb_array_length(public.rival_players(pg_temp.crew('Mat Two'))), 3, 'I can name their public players');
select is(public.start_match('mat_z', array['mat_f', 'mat_g'], pg_temp.crew('Mat Two')) ->> 'result', 'players', 'no guests against a Rival');
select is(public.start_match('mat_b', array['mat_f', 'mat_h'], pg_temp.crew('Mat Two')) ->> 'result', 'players', 'nobody private by name');
insert into made select 'open', (public.start_match('mat_b', null, pg_temp.crew('Mat Two')) ->> 'id')::uuid;
select is(pg_temp.stage('open'), 'choosing', 'or let them choose');
select is(public.start_match('mat_c', null, pg_temp.crew('Mat Two')) ->> 'result', 'already', 'one open challenge at a time');
select is(public.pick_match_pair(pg_temp.m('open'), array['mat_f', 'mat_g'], 'b'), 'players', 'a can''t pick for them');
select pg_temp.act('f'); select is(public.pick_match_pair(pg_temp.m('open'), array['mat_f', 'mat_g']), 'not_yours', 'only their captain picks');
select pg_temp.act('e');
select ok(pg_temp.has_note('Mat One want a match'), 'who is told');
select is(public.my_matches() #>> '{to_pick,0,id}', pg_temp.m('open')::text, 'and has it on their list');
select is(public.crew_match(pg_temp.m('open')) #>> '{them,players,0,handle}', 'mat_a', 'they see who''s asking');
select is(public.pick_match_pair(pg_temp.m('open'), array['mat_f', 'mat_c']), 'players', 'their own members only');
select is(public.pick_match_pair(pg_temp.m('open'), array['mat_f', 'mat_h']), 'saved', 'the captain doesn''t have to play');
select is(pg_temp.stage('open'), 'no_time', 'next, a time');
select pg_temp.act('a');
select ok(pg_temp.has_note('Mat Two said yes'), 'a hears back');
select is(public.crew_match(pg_temp.m('open')) #>> '{them,players,1,handle}', 'mat_h', 'the four can see each other');
select pg_temp.act('d'); select is(public.crew_match(pg_temp.m('open')) #>> '{them,players,1,handle}', null, 'someone private has no name to the rest of the Crew');
select pg_temp.act('h'); select is(public.suggest_match_time(pg_temp.m('open'), pg_temp.slug(1), now() + interval '3 days'), 'sent', 'h suggests one');
select pg_temp.act('f'); select public.answer_match(pg_temp.m('open'), true);
select pg_temp.act('b'); select public.answer_match(pg_temp.m('open'), true);
select pg_temp.act('a'); select is(public.pick_match_pair(pg_temp.m('open'), array['mat_a', 'mat_d']), 'saved', 'a swaps b for d, and is in');
select is(public.crew_match(pg_temp.m('open')) #>> '{us,answers,1,answer}', null, 'd still has to say');
select pg_temp.act('b'); select ok(pg_temp.has_note('You''re not playing this one'), 'b is told');
select pg_temp.act('d'); select is(public.answer_match(pg_temp.m('open'), true), 'on', 'd says yes and it''s set');
select is(jsonb_array_length(public.my_rivals()), 1, 'they''re a Rival now');
select is(public.my_rivals() #>> '{0,played}', '0', 'with nothing played');
select pg_temp.shift(pg_temp.m('open'), now() - interval '4 hours'); select pg_temp.scan('f', 1, now() - interval '4 hours');
select is(public.score_match(pg_temp.m('open'), '[[6,1],[6,1]]'), 'sent', 'd adds a win');
select pg_temp.act('a'); select is(public.answer_match_score(pg_temp.m('open')), 'not_yours', 'our captain can''t confirm it');
select pg_temp.act('h'); select is(public.answer_match_score(pg_temp.m('open')), 'not_yours', 'nor can their players yet');
select pg_temp.act('e'); select is(public.crew_match(pg_temp.m('open')) ->> 'result', 'lost', 'their captain sees a loss');
select is(public.answer_match_score(pg_temp.m('open')), 'confirmed', 'and confirms it');
select is(public.rival_board(pg_temp.crew('Mat One')) ->> 'theirs', '3', 'three points to us');
select is((select string_agg(coalesce(x ->> 'handle', 'private') || ':' || (x ->> 'pts'), ' ' order by (x ->> 'pts')::int desc, x ->> 'handle') from jsonb_array_elements(public.rival_board(pg_temp.crew('Mat One')) -> 'rows') x),
  'mat_a:3 mat_d:3 mat_f:0 mat_h:0', 'and the players from both, ranked together');
select pg_temp.act('b'); select is(pg_temp.pts('mat_a'), 0, 'a Rival match isn''t in the Crew table');
select pg_temp.act('z'); select is(public.my_rivals(), '[]'::jsonb, 'nobody else sees any of it');
select is(public.rival_board(pg_temp.crew('Mat One')), null, 'or the table');

-- Saying no -------------------------------------------------------------------------------------
select pg_temp.act('b'); insert into made select 'no', (public.start_match('mat_c', null, pg_temp.crew('Mat Two')) ->> 'id')::uuid;
select pg_temp.act('e'); select is(public.answer_match(pg_temp.m('no'), false), 'declined', 'a captain can say not this time');
select pg_temp.act('b'); select ok(pg_temp.has_note('Not this time'), 'b is told');
select ok(public.start_match('mat_c', array['mat_e', 'mat_f'], pg_temp.crew('Mat Two')) ->> 'result' = 'sent', 'a Rival can be asked again straight away');

-- Best six of the last ten ------------------------------------------------------------------------
reset role;
delete from public.matches where kind = 'crew';
insert into public.matches (id, kind, crew_a, crew_b, status, club_id, starts_at, sets, finished, winner, scored_side, scored_at, confirmed_at)
  select ('00000000-0000-0000-0000-0000000f00' || lpad(n::text, 2, '0'))::uuid, 'crew', pg_temp.crew('Mat One'), pg_temp.crew('Mat One'), 'done', (select id from ids where ids.n = 1),
         now() - make_interval(mins => 200 - n), case when n in (1, 2, 5, 6, 7, 8, 9) then '[[6,1],[6,1]]' when n in (3, 4) then '[[6,1],[1,6]]' else '[[1,6],[1,6]]' end::jsonb, n not in (3, 4),
         case when n in (1, 2, 5, 6, 7, 8, 9) then 'a' when n in (3, 4) then 'draw' else 'b' end, 'a', now(), now() from generate_series(1, 12) n;
insert into public.match_players select m.id, s.side, s.slot, pg_temp.id(s.x), false, 'in' from public.matches m cross join (values ('a', 1, 'a'), ('a', 2, 'b'), ('b', 1, 'c'), ('b', 2, 'd')) s(side, slot, x) where m.kind = 'crew';
set local role authenticated;
select pg_temp.act('a');
-- The first two have dropped out. Last ten: d d w w w w w l l l, so five wins and a draw.
select is(pg_temp.pts('mat_a'), 16, 'best six from the last ten');
select is(pg_temp.pts('mat_c'), 11, 'three wins and two draws for the others');
select is((select count(*)::int from jsonb_array_elements(public.crew_board() #> '{rows,0,form}') f where (f ->> 'counts')::boolean), 6, 'six count');
select is(jsonb_array_length(public.crew_board() #> '{rows,0,form}'), 10, 'out of ten');

-- What runs every hour ---------------------------------------------------------------------------
reset role;
delete from public.matches;
insert into public.matches (id, kind, crew_a, crew_b, status, club_id, starts_at, updated_at, sets, finished, winner, scored_by, scored_side, scored_at) values
  ('00000000-0000-0000-0000-0000000fa001', 'crew', pg_temp.crew('Mat One'), pg_temp.crew('Mat One'), 'asking', (select id from ids where n = 1), now() - interval '1 hour', now(), null, null, null, null, null, null),
  ('00000000-0000-0000-0000-0000000fa002', 'crew', pg_temp.crew('Mat One'), pg_temp.crew('Mat One'), 'on', (select id from ids where n = 1), now() - interval '4 hours', now(), null, null, null, null, null, null),
  ('00000000-0000-0000-0000-0000000fa003', 'crew', pg_temp.crew('Mat One'), pg_temp.crew('Mat One'), 'on', (select id from ids where n = 2), now() - interval '8 days', now(), null, null, null, null, null, null),
  ('00000000-0000-0000-0000-0000000fa004', 'crew', pg_temp.crew('Mat One'), pg_temp.crew('Mat One'), 'done', (select id from ids where n = 1), now() - interval '9 days', now(), '[[6,1],[6,1]]', true, 'a', pg_temp.id('b'), 'a', now() - interval '8 days'),
  ('00000000-0000-0000-0000-0000000fa005', 'crew', pg_temp.crew('Mat One'), pg_temp.crew('Mat One'), 'done', (select id from ids where n = 1), now() - interval '3 days', now(), '[[6,1],[6,1]]', true, 'a', pg_temp.id('b'), 'a', now() - interval '3 days');
insert into public.match_players select m.id, s.side, s.slot, pg_temp.id(s.x), false, 'in' from public.matches m cross join (values ('a', 1, 'b'), ('a', 2, 'z'), ('b', 1, 'c'), ('b', 2, 'd')) s(side, slot, x);
select public.match_jobs(now());
select is((select string_agg(coalesce(off_reason, status || case when confirmed_at is null then '' else ' counts' end), ', ' order by id) from public.matches), 'no_answer, no_scan, no_score, done counts, done', 'each closes or counts on time');
select ok(public.can_confirm(m, pg_temp.id('c')), 'after two days the players who faced it can confirm') from public.matches m where id = '00000000-0000-0000-0000-0000000fa005';
select ok(not public.can_confirm(m, pg_temp.id('b')), 'but never the side that added it') from public.matches m where id = '00000000-0000-0000-0000-0000000fa005';
select is(public.match_check_in(pg_temp.id('c'), (select id from ids where n = 1), now() - interval '2 hours'), 1, 'a scan saved offline brings a match back');

-- Leaving a Crew ----------------------------------------------------------------------------------
delete from public.matches;
insert into public.matches (id, kind, crew_a, crew_b, status, club_id, starts_at) values ('00000000-0000-0000-0000-0000000fb001', 'crew', pg_temp.crew('Mat One'), pg_temp.crew('Mat One'), 'on', (select id from ids where n = 1), now() + interval '2 days');
insert into public.match_players select '00000000-0000-0000-0000-0000000fb001', s.side, s.slot, pg_temp.id(s.x), false, 'in' from (values ('a', 1, 'a'), ('a', 2, 'b'), ('b', 1, 'c'), ('b', 2, 'd')) s(side, slot, x);
set local role authenticated;
select pg_temp.act('d'); select public.leave_crew();
select is(public.crew_match('00000000-0000-0000-0000-0000000fb001'), null, 'someone who left can''t see it');
select pg_temp.act('c'); select is(public.crew_match('00000000-0000-0000-0000-0000000fb001') ->> 'stage', 'waiting', 'their place is open again');
select ok(pg_temp.has_note('Your match needs a player'), 'and the others know');
select is(public.pick_match_pair('00000000-0000-0000-0000-0000000fb001', array['mat_c', 'mat_y'], 'b'), 'saved', 'c brings a guest');

-- A normal game becomes one ---------------------------------------------------------------------------
reset role;
insert into public.games (id, host, club_id, starts_at, spots) values ('00000000-0000-0000-0000-0000000fc001', pg_temp.id('a'), (select id from ids where n = 1), now() + interval '1 day', 4), ('00000000-0000-0000-0000-0000000fc002', pg_temp.id('a'), (select id from ids where n = 1), now() + interval '5 days', 4);
delete from public.game_players where game_id in ('00000000-0000-0000-0000-0000000fc001', '00000000-0000-0000-0000-0000000fc002');
insert into public.game_players (game_id, user_id, status, via) select '00000000-0000-0000-0000-0000000fc001', pg_temp.id(x), 'in', 'invite' from unnest(array['a','b','c','y']) x;
insert into public.game_players (game_id, user_id, status, via) select '00000000-0000-0000-0000-0000000fc002', pg_temp.id(x), 'in', 'invite' from unnest(array['a','b','e','f']) x;
set local role authenticated;
select pg_temp.act('y'); select is(public.match_offer('00000000-0000-0000-0000-0000000fc001'), null, 'y has no Crew, so isn''t asked');
select pg_temp.act('a');
select is(public.match_offer('00000000-0000-0000-0000-0000000fc001') ->> 'kind', 'crew', 'three Crew mates and a guest make a Crew Match');
select is(public.match_offer('00000000-0000-0000-0000-0000000fc001') #>> '{guests,0,handle}', 'mat_y', 'and a knows who the guest is');
select is(public.match_offer('00000000-0000-0000-0000-0000000fc002') ->> 'rival_name', 'Mat Two', 'two pairs from two Crews make a Rival match');
insert into made select 'game', (public.match_from_game('00000000-0000-0000-0000-0000000fc002') ->> 'id')::uuid;
select is(pg_temp.stage('game'), 'book', 'it''s set straight away');
select is(public.match_from_game('00000000-0000-0000-0000-0000000fc002') ->> 'result', 'no', 'once');
select pg_temp.act('e'); select ok(pg_temp.has_note('Your game is a Crew Match now'), 'and everyone knows before it counts');

-- Hunter Pro only, once that's on -----------------------------------------------------------------------
reset role;
update public.settings set value = 'true' where key = 'crew.pro_only';
set local role authenticated;
select is(public.start_match('mat_f', array['mat_g', 'mat_h']) ->> 'result', 'pro', 'the switch closes it to Free players');

select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Six players: a to f. a is friends with b, c, d and e. f is a stranger.
create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000c00' || who || '0')::uuid;
$$;
insert into auth.users (id, email) select pg_temp.id(x), 'crew-' || x || '@test.local' from unnest(array['a','b','c','d','e','f']) x;
update public.profiles set handle = 'crew_' || substr(id::text, 35, 1), is_public = true where id in
  (select pg_temp.id(x) from unnest(array['a','b','c','d','e','f']) x);
insert into public.friendships (requester, addressee, status, accepted_at)
  select pg_temp.id('a'), pg_temp.id(x), 'accepted', now() from unnest(array['b','c','d','e']) x;
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
$$;
create temp table ids as select row_number() over (order by tour_ref) as n, id, slug from public.clubs where tour_ref in ('C001','C002','C003','C004','C005');
grant select on ids to anon, authenticated;
create function pg_temp.club(k int) returns bigint language sql as $$ select id from ids where n = k $$;
create function pg_temp.slug(k int) returns text language sql as $$ select slug from ids where n = k $$;
create function pg_temp.scan(who text, k int, at timestamptz default now()) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values (pg_temp.id(who), pg_temp.club(k), 'location', at, (at at time zone 'Europe/London')::date);
$$;

update public.clubs set partner_status = 'active', partner_since = now() - interval '1 year' where id in (select id from ids where n <= 4);
update public.quests set published = false;
insert into public.quests (slug, title, rule, target, tier_targets, xp, published, only_scans_in_window, starts_at, ends_at) values
  ('fc-two', 'Two clubs', '{"count":"clubs"}', 2, null, 200, true, false, null, null),
  ('fc-steps', 'Steps', '{"count":"clubs"}', 6, '{2,4,6}', 600, true, false, null, null),
  ('fc-other', 'Another club', '{"count":"clubs","club":{"quest_list":true}}', 1, null, 100, true, false, null, null),
  ('fc-ended', 'Ends soon', '{"count":"clubs"}', 2, null, 100, true, false, now() - interval '9 days', now() + interval '1 day');
insert into public.quests (slug, title, audience, rule, target, xp, published) values
  ('fc-crew', 'Crew two', 'crew', '{"count":"clubs"}', 2, 300, true);
insert into public.crews (name, captain) values ('Test Crew', pg_temp.id('a'));
insert into public.crew_members (crew_id, user_id, joined_at)
  select (select max(id) from public.crews), pg_temp.id(x), now() - interval '10 days' from unnest(array['a','b','c']) x;
select pg_temp.scan('a', 1, now() - interval '2 days');
create function pg_temp.q(f jsonb, s text) returns jsonb language sql as $$ select j from jsonb_array_elements(f -> 'quests') j where j ->> 'slug' = s $$;
create temp table before as select (select count(*) from public.scans) as scans, (select count(*) from public.xp_events) as xp,
  (select count(*) from public.player_notifications) as notes, (select sum(progress) from public.quest_progress) as progress;

set local role authenticated;
select pg_temp.act('a');
create temp table f as select public.quest_forecast(pg_temp.slug(2), now() + interval '3 days') as f;
select is((select f ->> 'new_club' from f), 'true', 'a new club');
select is((select pg_temp.q(f, 'fc-two') ->> 'finishes' from f), 'true', 'it would finish a quest');
select is((select pg_temp.q(f, 'fc-two') ->> 'xp' from f), '200', 'and says the XP');
select is((select pg_temp.q(f, 'fc-steps') ->> 'step' from f), 'bronze', 'it would reach a new step');
select is((select pg_temp.q(f, 'fc-steps') ->> 'xp' from f), '200', 'worth a third');
select is((select pg_temp.q(f, 'fc-other') from f), null, 'quests it does not move are left out');
select is((select pg_temp.q(f, 'fc-ended') from f), null, 'so are quests that end before the game');
select is((select (pg_temp.q(f, 'fc-crew') ->> 'to') || (pg_temp.q(f, 'fc-crew') ->> 'finishes') from f), '2false', 'a crew quest moves, but one hunter cannot finish it');
select is((select f #>> '{quests,0,slug}' from f), 'fc-two', 'finished quests come first');
select is(public.quest_forecast(pg_temp.slug(1), now() + interval '3 days') -> 'quests', '[]'::jsonb, 'a repeat visit moves none of these');
select is(public.quest_forecast(pg_temp.slug(5)) ->> 'can_scan', 'false', 'a club that has not joined cannot be scanned');
select is((select count(*)::int from jsonb_object_keys(public.quest_forecasts(array[pg_temp.slug(1), pg_temp.slug(2), pg_temp.slug(5)]))), 2, 'a list of clubs gives a forecast for each partner club');
select is(public.quest_forecasts(array[pg_temp.slug(2)]) -> pg_temp.slug(2), public.quest_forecast(pg_temp.slug(2)), 'and it is the same forecast');
reset role;
select is((select count(*) from public.scans), (select scans from before), 'the forecast leaves no scan behind');
select is((select count(*) from public.xp_events), (select xp from before), 'pays nothing');
select is((select count(*) from public.player_notifications), (select notes from before), 'tells nobody');
select is((select sum(progress) from public.quest_progress), (select progress from before), 'and moves no progress');

-- It agrees with the real scan.
select pg_temp.scan('a', 2);
select is((select tier::text from public.quest_progress qp join public.quests q on q.id = qp.quest_id where q.slug = 'fc-steps' and qp.user_id = pg_temp.id('a')),
          'bronze', 'the real scan does what the forecast said');
select is((select completed_at is not null from public.quest_progress qp join public.quests q on q.id = qp.quest_id where q.slug = 'fc-two' and qp.user_id = pg_temp.id('a')),
          true, 'for the finished quest too');

-- Crew club picks ----------------------------------------------------------------------
set local role authenticated;
select is((select x ->> 'need' from jsonb_array_elements(public.crew_club_picks(
            (select extensions.st_y(location::extensions.geometry) from public.clubs where id = pg_temp.club(1)),
            (select extensions.st_x(location::extensions.geometry) from public.clubs where id = pg_temp.club(1)), 200000, 100)) x
            where x ->> 'slug' = pg_temp.slug(1)), '2', 'two of the three crew still need this club');
select is((select array_agg(x ->> 'slug' order by x ->> 'slug') from jsonb_array_elements(public.crew_club_picks(49.9, -6.4, 1000, 100, true)) x),
          (select array_agg(x order by x) from unnest(array[pg_temp.slug(1), pg_temp.slug(2)]) x), 'every club the crew has, however far away');
select pg_temp.act('f');
select is(public.crew_club_picks(53, -1), '[]'::jsonb, 'no crew, no picks');

-- Home -------------------------------------------------------------------------------------
select is(public.home_feed() -> 'next_game', 'null'::jsonb, 'nothing booked is fine');
select is(public.home_feed() -> 'crew', 'null'::jsonb, 'so is no crew');
select pg_temp.act('a');
select is(public.plan_game(pg_temp.slug(3), now() + interval '2 days', 4, array['crew_b']) ->> 'result', 'planned', 'a plans a game');
select is(public.home_feed() #>> '{next_game,club,slug}', pg_temp.slug(3), 'Home shows it');
select ok(public.home_feed() #> '{next_game,forecast,quests}' is not null, 'with its forecast');
select is(public.home_feed() #>> '{next_quest,slug}', 'fc-steps', 'the closest quest');
select is((public.home_feed() #>> '{next_quest,goal}')::int, 4, 'and its next step');
select is(jsonb_array_length(public.home_feed() #> '{crew,members}'), 3, 'and the crew');
select pg_temp.act('b');
select is((public.home_feed() ->> 'game_invites')::int, 1, 'an invited friend sees it is waiting for an answer');
select is(public.home_feed() #>> '{latest,0,handle}', 'crew_a', 'and what their friend did');
reset role;
set local role anon;
select throws_ok('select public.home_feed()', '42501', null, 'signed-out players get nothing');
select throws_ok($$select public.quest_forecast('x')$$, '42501', null, 'and no forecast');
select throws_ok($$select public.quest_forecasts(array['x'])$$, '42501', null, 'nor a list of them');
select throws_ok($$select public.friend_picks()$$, '42501', null, 'nor anyone''s friends');
reset role;
select * from finish();
rollback;

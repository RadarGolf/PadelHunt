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

-- A crew of a, b, c and d, who all joined ten days ago. e joins later.
insert into public.crews (name, captain) values ('Test Crew', pg_temp.id('a'));
insert into public.crew_members (crew_id, user_id, joined_at)
  select (select max(id) from public.crews), pg_temp.id(x), now() - interval '10 days' from unnest(array['a','b','c','d']) x;
create function pg_temp.crew() returns bigint language sql as $$ select id from public.crews where name = 'Test Crew' $$;
insert into public.badges (slug, name) values ('crew-three', 'Crew Three');
insert into public.quests (slug, title, audience, coin_style, rule, target, xp, coins, published, badge_id) values
  ('crew-three', 'Three between you', 'crew', 'glass', '{"count":"clubs"}', 3, 400, 40, true, (select id from public.badges where slug = 'crew-three')),
  ('crew-together', 'All in one place', 'crew', 'trophy', '{"count":"together"}', 3, 500, 0, true, null);
create function pg_temp.has(who text, quest text) returns boolean language sql as $$
  select exists (select 1 from public.quest_progress qp join public.quests q on q.id = qp.quest_id
                 where q.slug = quest and qp.user_id = pg_temp.id(who) and qp.completed_at is not null) $$;
create function pg_temp.at(quest text) returns integer language sql as $$
  select coalesce((select cp.progress from public.crew_quest_progress cp join public.quests q on q.id = cp.quest_id
                   where q.slug = quest and cp.crew_id = pg_temp.crew()), 0) $$;

select throws_ok($$insert into public.quests (slug, title, audience, rule, target) values ('bad', 'Bad one', 'crew', '{"count":"clubs","club":{"home":"club"}}', 1)$$,
                 '23514', null, 'a crew has no home club');
select throws_ok($$insert into public.quests (slug, title, audience, rule, target) values ('bad', 'Bad one', 'crew', '{"count":"swaps"}', 1)$$,
                 '23514', null, 'or swaps');
select throws_ok($$insert into public.quests (slug, title, rule, target) values ('bad', 'Bad one', '{"count":"together"}', 1)$$,
                 '23514', null, 'together is for crews only');

-- Before joining doesn't count ------------------------------------------------------
select pg_temp.scan('a', 1, now() - interval '20 days');
select is(pg_temp.at('crew-three'), 0, 'scans from before joining the crew do not count');
select pg_temp.scan('a', 1, now() - interval '5 days');
select is(pg_temp.at('crew-three'), 1, 'scans since joining do');
select pg_temp.scan('a', 2, now() - interval '4 days');
select pg_temp.scan('a', 3, now() - interval '3 days');
select is(pg_temp.at('crew-three'), 3, 'one hunter can bring in every club');
select ok(not pg_temp.has('a', 'crew-three'), 'but a crew quest needs two hunters');

-- A second hunter finishes it ----------------------------------------------------------
select pg_temp.scan('b', 1, now() - interval '2 days');
select ok(pg_temp.has('a', 'crew-three') and pg_temp.has('b', 'crew-three'), 'both hunters who scanned get the coin');
select ok(not pg_temp.has('c', 'crew-three') and not pg_temp.has('d', 'crew-three'), 'crew mates who never scanned do not');
select is((select count(*)::int from public.user_badges ub join public.badges b on b.id = ub.badge_id where b.slug = 'crew-three'), 2, 'the badge goes with it');
select is((select sum(amount)::int from public.xp_events e join public.quests q on q.id = e.quest_id where q.slug = 'crew-three' and e.user_id = pg_temp.id('b')), 400, 'and the XP');
select is((select sum(amount)::int from public.coin_events e join public.quests q on q.id = e.quest_id where q.slug = 'crew-three' and e.user_id = pg_temp.id('a')), 40, 'and the coins');
select is((select count(*)::int from public.player_notifications where kind = 'crew_quest_done' and user_id = pg_temp.id('a')), 1, 'the crew mate who was not scanning gets a note');
select pg_temp.scan('c', 1, now() - interval '1 day');
select ok(not pg_temp.has('c', 'crew-three'), 'turning up after it is finished is too late');

select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('c'))::text, true);
select is((select j #>> '{hunters,0,added}' from jsonb_array_elements(public.my_crew_quests()) j where j ->> 'slug' = 'crew-three'), '3', 'the page can say who brought in the most');

-- Together, one per person per day -------------------------------------------------------
select is(pg_temp.at('crew-together'), 1, 'nobody has been at a club on the same day yet');
select pg_temp.scan('a', 4); select pg_temp.scan('b', 4);
select is(pg_temp.at('crew-together'), 2, 'two at one club on one day');
select pg_temp.scan('f', 4);
select is(pg_temp.at('crew-together'), 2, 'a stranger there does not count');
select pg_temp.scan('d', 5);
select is(pg_temp.at('crew-together'), 2, 'nor does a crew mate at another club');

-- What the app sees -----------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('c');
select is((select j ->> 'joined_in' from jsonb_array_elements(public.my_crew_quests()) j where j ->> 'slug' = 'crew-together'), 'true', 'c has joined in');
select is((select (j -> 'have_coin')::text || (j ->> 'coin_style') from jsonb_array_elements(public.my_crew_quests()) j where j ->> 'slug' = 'crew-three'), 'falseglass', 'c does not have the glass coin');
select is((select count(*)::int from public.my_quests where slug like 'crew-%'), 0, 'the ordinary quest list leaves crew quests out');
select pg_temp.act('a');
select is((select coin_style from public.my_quests where slug = 'crew-three'), 'glass', 'until the coin is won');
reset role;
select is(jsonb_array_length(public.crew_scan_result(pg_temp.id('a'), pg_temp.club(4)) -> 'together'), 1, 'a scan shows who else is here');

-- Leaving --------------------------------------------------------------------------------------
update public.crew_members set left_at = now() where user_id = pg_temp.id('b');
select public.refresh_crew_quests(pg_temp.crew());
select is(pg_temp.at('crew-together'), 2, 'progress never goes down when someone leaves');
insert into public.crew_members (crew_id, user_id) values (pg_temp.crew(), pg_temp.id('b')) on conflict do nothing;
select pg_temp.scan('c', 4);
select ok(pg_temp.has('a', 'crew-together') and pg_temp.has('c', 'crew-together'), 'three together finishes it');

-- A real scan through the app's function ----------------------------------------------------------
select has_function('public', 'record_scan', 'the app still calls record_scan');
set local role anon;
select throws_ok('select public.my_crew_quests()', '42501', null, 'signed-out players see nothing');
select throws_ok('select * from public.crew_quest_progress', '42501', null, 'and read nothing');
reset role;
set local role authenticated;
select pg_temp.act('f');
select is((select count(*)::int from public.crew_quest_progress), 0, 'other players cannot read a crew''s progress');
select throws_ok('update public.crew_quest_progress set progress = 99', '42501', null, 'and nobody can write it');
select throws_ok($$select public.record_scan_rewards('x', 'y')$$, '42501', null, 'the inner scan function is closed');
select throws_ok($$select public.refresh_quest_progress(auth.uid())$$, '42501', null, 'so is working quests out');
select throws_ok($$select public.refresh_crew_quests(1)$$, '42501', null, 'for crews too');
reset role;
select ok(public.quest_needs_friends('{"count":"meetups"}') and public.quest_needs_friends('{"club":{"friend_scanned":"any"}}')
          and public.quest_needs_friends('{"club":{"home":"friend_home_club"}}') and not public.quest_needs_friends('{"count":"clubs"}'),
          'a friend''s scan reworks only the quests that depend on friends');
select * from finish();
rollback;

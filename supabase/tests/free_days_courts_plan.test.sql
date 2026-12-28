begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Players a to f. a is friends with b, c, d and e; b, c and d are not friends with each other. f is a stranger. g runs a club.
create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000d00' || who || '0')::uuid;
$$;
insert into auth.users (id, email) select pg_temp.id(x), 'free-' || x || '@test.local' from unnest(array['a','b','c','d','e','f','1']) x;
update public.profiles set handle = 'free_' || substr(id::text, 35, 1), is_public = true
 where id in (select pg_temp.id(x) from unnest(array['a','b','c','d','e','f','1']) x);
insert into public.friendships (requester, addressee, status, accepted_at)
  select pg_temp.id('a'), pg_temp.id(x), 'accepted', now() from unnest(array['b','c','d','e']) x;
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Europe/London')::date $$;
create function pg_temp.slots(variadic d text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('day', pg_temp.today() + split_part(x, ':', 1)::int, 'part', split_part(x, ':', 2))) from unnest(d) x;
$$;
-- Three clubs in a row, a mile or so apart, far from every real one.
insert into public.clubs (slug, name, status, partner_status, partner_since, location, town, booking_url, source, indoor_courts) values
  ('free-one', 'Free One', 'claimed', 'active', now() - interval '1 year', extensions.st_makepoint(-20, 40)::extensions.geography, 'Testville', 'https://example.com/one', 'manual', 4),
  ('free-two', 'Free Two', 'claimed', 'active', now() - interval '1 year', extensions.st_makepoint(-20.02, 40)::extensions.geography, 'Testville', null, 'manual', 2),
  ('free-three', 'Free Three', 'claimed', 'active', now() - interval '1 year', extensions.st_makepoint(-20.06, 40)::extensions.geography, 'Elsewhere', null, 'manual', 2),
  ('free-four', 'Free Four', 'claimed', 'active', now() - interval '1 year', extensions.st_makepoint(-20.1, 40)::extensions.geography, 'Elsewhere', null, 'manual', 2);
insert into public.club_subscriptions (club_id, tier, billing, status) select id, 'basic', 'month', 'active' from public.clubs where slug = 'free-one';
insert into public.club_members (club_id, user_id, role) select id, pg_temp.id('1'), 'owner' from public.clubs where slug in ('free-one', 'free-two');

-- Days ------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('a');
select is(public.save_free_days(pg_temp.slots('2:evening', '4:morning', '4:afternoon', '40:evening', '3:lunch')), 2, 'days out of range and made-up times are left out');
select is(jsonb_array_length(public.my_free_days() -> 'slots'), 3, 'three slots are saved');
select is(public.my_free_days() -> 'match', 'null'::jsonb, 'nobody else is free yet');
select pg_temp.act('b'); select public.save_free_days(pg_temp.slots('2:evening', '4:morning'));
select is((select count(*)::int from public.free_slots), 2, 'you can only read your own days');
select pg_temp.act('c'); select public.save_free_days(pg_temp.slots('2:evening'));
select pg_temp.act('d'); select public.save_free_days(pg_temp.slots('2:evening'));
select is(public.my_free_days() -> 'match', 'null'::jsonb, 'd only knows a, so it is not a match for d');
select pg_temp.act('a');
select is(public.my_free_days() #>> '{match,day}', (pg_temp.today() + 2)::text, 'a, b, c and d can all play');
select is(jsonb_array_length(public.my_free_days() #> '{match,people}'), 4, 'all four are named');
select is(public.my_free_days() #>> '{match,people,0,me}', 'true', 'with you first');
select ok((select count(*) from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = 'It''s a match') = 1, 'a is told, once');
select pg_temp.act('d'); select public.save_free_days(pg_temp.slots('2:evening', '5:evening'));
select pg_temp.act('a');
select is((select count(*)::int from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = 'It''s a match'), 1, 'and not again for the same evening');
select lives_ok($$select public.plan_game('free-one', public.part_start(pg_temp.today() + 2, 'evening'), 4)$$, 'a plans a game that evening');
select is(public.my_free_days() -> 'match', 'null'::jsonb, 'so a is no longer free then');
select is(jsonb_array_length(public.my_free_days() -> 'games'), 1, 'the game shows instead');
select is(public.save_free_days(pg_temp.slots('0:evening', '1:evening', '9:evening'), true), 3, 'the same every week');
select is(jsonb_array_length(public.my_free_days() -> 'slots'), 8, 'fills four weeks from the first seven days');
select throws_ok($$select public.save_free_days('"x"')$$, '22023', null, 'nonsense is refused');
select throws_ok($$insert into public.free_slots values (pg_temp.id('b'), current_date, 'evening')$$, '42501', null, 'nobody writes to the table');
set local role anon;
select throws_ok($$select * from public.free_slots$$, '42501', null, 'signed out, there is nothing to see');
select throws_ok($$select * from public.court_alerts$$, '42501', null, 'or who has alerts on');
select throws_ok($$select public.my_free_days()$$, '42501', null, 'and nothing to call');

-- Courts -----------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('a');
select is(public.my_court_alerts(), null, 'alerts are off until you ask');
select is(public.set_court_alerts(10, false, false), 'no_place', 'we need to know where to look');
select is(public.set_court_alerts(10, true, false, 40.001, -20.001), 'on', 'a wants courts within ten miles, only when free');
select pg_temp.act('b'); select public.set_court_alerts(10, false, true, 40, -20);
select pg_temp.act('c'); select public.set_court_alerts(5, false, false, 41, -20);
select pg_temp.act('d'); select public.set_court_alerts(25, false, false, 40, -20);
create temp table court as select public.part_start(pg_temp.today() + 1, 'evening') as at;
select throws_ok($$select public.post_free_court('free-one', now(), 60, 2800, null)$$, '42501', null, 'only the club''s team can post');
select throws_ok($$select public.court_reach('free-one', now())$$, '42501', null, 'or see how many would be told');
select pg_temp.act('1');
select is(public.court_reach('free-one', (select at from court)), 3, 'a (free tomorrow evening), b (never been) and d; c is too far away');
select is(public.post_free_court('free-two', (select at from court), 60, 2800, 'https://example.com/x') ->> 'result', 'no_plan', 'the club needs a plan');
select is(public.post_free_court('free-one', now() - interval '1 hour', 60, 2800, null) ->> 'result', 'past', 'not in the past');
select is(public.post_free_court('free-one', now() + interval '3 days', 60, 2800, null) ->> 'result', 'too_far', 'today or tomorrow only');
select is(public.post_free_court('free-one', (select at from court), 60, 2800, 'javascript:alert(1)') ->> 'result', 'booking_url', 'https links only');
select is(public.post_free_court('free-one', (select at from court), 60, 2800, null) ->> 'told', '3', 'posted with the club''s own booking link');
create temp table post as select (public.courts_near(40, -20) #>> '{courts,0,id}')::bigint as id;
select is(public.courts_near(40, -20) #>> '{courts,0,booking_url}', 'https://example.com/one', 'and it is on the list');
select throws_ok($$select * from public.court_posts$$, '42501', null, 'the table itself is closed');
select pg_temp.act('b');
select is(public.notification_inbox() -> 0 ->> 'body', 'Free One, tomorrow at 7pm, £28.', 'b hears about it');
select pg_temp.act('c');
select is((select count(*)::int from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = 'A court''s come free'), 0, 'c does not');
select pg_temp.act('1');
select public.post_free_court('free-one', (select at from court) + interval '1 hour', 60, 2800, null);
select is(public.court_reach('free-one', (select at from court)), 0, 'nobody gets more than two alerts a week');

select pg_temp.act('b'); select public.save_free_days(pg_temp.slots('1:evening'));
select pg_temp.act('a');
select is(public.court_detail((select id from post)) #>> '{friends,0,handle}', 'free_b', 'a sees that b is free then');
select is(public.court_detail((select id from post)) ->> 'bagged', 'false', 'and that it is a new club');
select is(public.ask_about_court((select id from post), array['free_b', 'free_c', 'free_f']), 2, 'only friends and crew can be asked');
select is(public.ask_about_court((select id from post), array['free_b']), 0, 'once each');
select pg_temp.act('b');
select is(public.court_detail((select id from post)) #>> '{asked_me,handle}', 'free_a', 'b sees who asked');
select ok(public.answer_court_ask((select id from post), true), 'and says yes');
select pg_temp.act('a');
select is(public.court_detail((select id from post)) #>> '{asked,0,answer}', 'yes', 'a sees the yes');
select ok(exists (select 1 from jsonb_array_elements(public.notification_inbox()) x where x ->> 'title' = '@free_b said yes'), 'and gets a note');
select throws_ok($$select public.court_gone((select id from post))$$, '42501', null, 'a player can''t take it down');
select pg_temp.act('1');
select ok(public.court_gone((select id from post)), 'the club can');
select is(jsonb_array_length(public.courts_near(40, -20) -> 'courts'), 1, 'and it is off the list');
select pg_temp.act('a'); select public.stop_court_alerts();
select is(public.my_court_alerts(), null, 'alerts can be turned off');

-- Plan a quest -------------------------------------------------------------------------
reset role;
insert into public.quests (slug, title, rule, target, tier_targets, xp, published) values
  ('free-plan', 'Test the plan', '{"count":"clubs","club":{"tags_any":["indoor"]}}', 4, array[1, 3, 4], 500, true);
insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  select pg_temp.id('a'), id, 'location', now() - interval '3 days', pg_temp.today() - 3 from public.clubs where slug = 'free-one';
set local role authenticated;
select pg_temp.act('e');
select is(public.quest_plan('free-plan', 40, -20) ->> 'result', 'no_days', 'with no free days there is nothing to plan on');
select is(public.quest_plan('free-plan') ->> 'result', 'no_place', 'or without knowing where from');
select is(public.quest_plan('nope', 40, -20) ->> 'result', 'not_found', 'or for a quest that is not there');
select pg_temp.act('a');
create temp table p as select public.quest_plan('free-plan', 40, -20) as j;
select is(j ->> 'result', 'ok', 'a gets a plan') from p;
select is(j ->> 'step', 'silver', 'for the next step') from p;
select is((j ->> 'to')::int, 3, 'that reaches it') from p;
select is(jsonb_array_length(j -> 'visits'), 2, 'with two more clubs') from p;
select ok((j -> 'visits')::text like '%free-two%' and (j -> 'visits')::text like '%free-three%', 'the nearest two I haven''t been to') from p;
select ok(j ->> 'finish' is not null and (j ->> 'finish')::date = (j #>> '{visits,1,day}')::date, 'and the day it finishes') from p;
select is(j #>> '{clubs,0,slug}', 'free-four', 'and others to swap to') from p;
select is((select count(*)::int from public.scans where user_id = pg_temp.id('a')), 1, 'no scans were really made');
select public.plan_game('free-four', public.part_start(pg_temp.today() + 6, 'evening'), 4);
select ok(exists (select 1 from jsonb_array_elements(public.quest_plan('free-plan', 40, -20) -> 'visits') v
                   where v #>> '{club,slug}' = 'free-four' and v ->> 'game_id' is not null), 'a game already in the calendar is used first');

-- Leaving takes everything along -------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', true);
select lives_ok($$delete from auth.users where id = pg_temp.id('a')$$, 'an account can still be deleted');
select is((select count(*)::int from public.free_weekly where user_id = pg_temp.id('a')), 0, 'with its days');
select lives_ok($$update public.clubs set merged_into = (select id from public.clubs where slug = 'free-two') where slug = 'free-one'$$, 'clubs can be merged');
select is((select count(*)::int from public.court_posts p join public.clubs c on c.id = p.club_id where c.slug = 'free-two'), 2, 'and the courts follow');
select * from finish();
rollback;

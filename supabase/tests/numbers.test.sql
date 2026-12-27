begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000d00' || who || '0')::uuid;
$$;
insert into auth.users (id, email) select pg_temp.id(x), 'num-' || x || '@test.local' from unnest(array['a','b','c','d','e']) x;
update public.profiles set handle = 'num_' || substr(id::text, 35, 1) where id in (select pg_temp.id(x) from unnest(array['a','b','c','d','e']) x);
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated', 'aal', 'aal2')::text, true);
$$;
create temp table ids as select row_number() over (order by tour_ref) as n, id, slug from public.clubs where tour_ref in ('C001','C002','C003');
grant select on ids to anon, authenticated;
create function pg_temp.club(k int) returns bigint language sql as $$ select id from ids where n = k $$;
create function pg_temp.slug(k int) returns text language sql as $$ select slug from ids where n = k $$;
create function pg_temp.scan(who text, k int, ago int) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values (pg_temp.id(who), pg_temp.club(k), 'location', now() - make_interval(days => ago), (now() at time zone 'Europe/London')::date - ago);
$$;
-- c looks after club 1. d is staff. a, b and e play.
insert into public.club_members (club_id, user_id, role) values (pg_temp.club(1), pg_temp.id('c'), 'owner');
insert into public.staff_roles (user_id, role) values (pg_temp.id('d'), 'admin');
insert into public.club_subscriptions (club_id, tier, billing, status) values (pg_temp.club(1), 'basic', 'year', 'active')
  on conflict (club_id) do update set tier = 'basic', status = 'active';

-- Home club ---------------------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('a');
select lives_ok($$update public.profiles set home_club_id = pg_temp.club(1) where id = auth.uid()$$, 'a player picks a home club');
select lives_ok($$update public.profiles set home_club_id = pg_temp.club(2) where id = auth.uid()$$, 'and can put a slip right');
reset role;
select set_config('padelhunt.trusted', 'on', true);
update public.profiles set home_club_set_at = now() - interval '2 days' where id = pg_temp.id('a');
select set_config('padelhunt.trusted', 'off', true);
set local role authenticated;
select throws_like($$update public.profiles set home_club_id = pg_temp.club(1) where id = auth.uid()$$, '%once every 30 days%', 'but not hop about');
select throws_ok($$update public.profiles set home_club_set_at = null where id = auth.uid()$$, '42501', null, 'or reset the clock');
select throws_ok($$select home_club_set_at from public.profiles$$, '42501', null, 'which nobody can read');
reset role;
select set_config('padelhunt.trusted', 'on', true);
update public.profiles set home_club_set_at = now() - interval '31 days' where id = pg_temp.id('a');
select set_config('padelhunt.trusted', 'off', true);
set local role authenticated;
select lives_ok($$update public.profiles set home_club_id = pg_temp.club(1) where id = auth.uid()$$, 'after 30 days they can move');

-- Daily totals ----------------------------------------------------------------------------------------------
select public.count_use('club_view', pg_temp.slug(1)), public.count_use('club_view', pg_temp.slug(1)), public.count_use('club_book', pg_temp.slug(1)),
       public.count_use('nonsense', pg_temp.slug(1)), public.count_use('club_view', 'no-such-club'), public.count_use('scan_wrong_code');
select is((select count(*)::int from public.usage_counts), 0, 'players cannot read the totals');
select throws_ok($$insert into public.usage_counts (kind) values ('club_view')$$, '42501', null, 'or write them');
select throws_ok($$select public.add_use('club_view', 1)$$, '42501', null, 'or skip the checks');
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select public.count_use('club_view', pg_temp.slug(1)), public.count_use('join_welcome');
select throws_ok('select * from public.usage_counts', '42501', null, 'signed-out people cannot read them');
select throws_ok('select * from public.suggested_opens', '42501', null, 'or who opened what');
select throws_ok('select * from public.usage_choices', '42501', null, 'or who said yes');
reset role;
select is((select n from public.usage_counts where kind = 'club_view'), 2, 'views add up, and only from people signed in');
select is((select string_agg(kind, ',' order by kind) from public.usage_counts), 'club_book,club_view,join_welcome,scan_wrong_code', 'unknown kinds and clubs are ignored');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'usage_counts' and column_name ~ 'user|player|device'), 0,
          'nothing in the totals says who');

-- Shared links.
insert into public.games (host, club_id, starts_at) values (pg_temp.id('a'), pg_temp.club(1), now() + interval '1 day');
create temp table code as select link_code from public.games where host = pg_temp.id('a');
grant select on code to anon;
set local role anon;
select public.count_game_link((select link_code from code)), public.count_game_link((select link_code from code), true), public.count_game_link('wrong');
reset role;
select is((select string_agg(kind || n, ',' order by kind) from public.usage_counts where kind like 'link%'), 'link_book1,link_open1', 'a shared link counts opens and booking taps');

-- Suggestions, only with a yes ------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act('b');
select public.note_suggested_club(pg_temp.slug(1), 'home');
select is((select count(*)::int from public.suggested_opens), 0, 'nothing is kept before they say yes');
select public.set_usage_choice(true);
select public.note_suggested_club(pg_temp.slug(1), 'home'), public.note_suggested_club(pg_temp.slug(1), 'quest'), public.note_suggested_club(pg_temp.slug(2), 'elsewhere');
select is((select count(*)::int from public.suggested_opens), 1, 'then one a day for each club');
select pg_temp.act('a');
select is((select count(*)::int from public.suggested_opens) + (select count(*)::int from public.usage_choices), 0, 'nobody else can see it');
select pg_temp.act('b');
select public.set_usage_choice(false);
select is((select count(*)::int from public.suggested_opens), 0, 'saying no deletes it');
select public.set_usage_choice(true);
select public.note_suggested_club(pg_temp.slug(1), 'home');

-- What the club sees ----------------------------------------------------------------------------------------
reset role;
select pg_temp.scan('a', 1, 40), pg_temp.scan('a', 1, 3), pg_temp.scan('b', 1, 0), pg_temp.scan('e', 1, 50), pg_temp.scan('e', 2, 1);
set local role authenticated;
select pg_temp.act('a');
select throws_ok($$select public.club_numbers(pg_temp.slug(1))$$, '42501', null, 'players cannot see a club''s numbers');
select throws_ok($$select public.admin_health()$$, '42501', null, 'or the Health page');
select pg_temp.act('c');
select throws_ok($$select public.club_numbers(pg_temp.slug(2))$$, '42501', null, 'a club cannot see another club''s');
select throws_ok($$select public.admin_health()$$, '42501', null, 'or the Health page');
select is(public.club_numbers(pg_temp.slug(1)) -> 'scans', '[2, 2]'::jsonb, 'scans in the last 30 days, and the 30 before');
select is(public.club_numbers(pg_temp.slug(1)) -> 'new_collectors', '[1, 2]'::jsonb, 'new collectors');
select is(public.club_numbers(pg_temp.slug(1)) -> 'booking_taps', '[2, 0]'::jsonb, 'booking taps, from the club page and shared games');
select ok(not public.club_numbers(pg_temp.slug(1)) ?| array['repeat_visitors', 'busy', 'taps'], 'the rest is for Gold');
reset role;
update public.club_subscriptions set tier = 'gold' where club_id = pg_temp.club(1);
set local role authenticated;
select pg_temp.act('c');
select is((public.club_numbers(pg_temp.slug(1)) ->> 'repeat_visitors')::int, 1, 'Gold sees who came back');
select is((public.club_numbers(pg_temp.slug(1)) ->> 'visitors')::int, 2, 'out of everyone who came');
select is((public.club_numbers(pg_temp.slug(1)) #>> '{taps,club_view}')::int, 2, 'and page views');
select is(jsonb_array_length(public.club_numbers(pg_temp.slug(1)) -> 'busy'), 7, 'and busy times for all seven days');
select is((select sum(x::int)::int from jsonb_array_elements(public.club_numbers(pg_temp.slug(1)) -> 'busy') d, jsonb_array_elements_text(d) x), 4, 'which add up');
select is(jsonb_array_length(public.club_numbers(pg_temp.slug(1)) -> 'weeks'), 12, 'over twelve weeks');
select ok(public.club_numbers(pg_temp.slug(1))::text not like '%num_%', 'and never a name');

-- Health ---------------------------------------------------------------------------------------------------------
select pg_temp.act('d');
select is(jsonb_array_length(public.admin_health() -> 'weeks'), 12, 'staff see twelve weeks');
select is((public.admin_health() #>> '{suggested,visited}')::int, 1, 'a suggestion that became a visit');
select is((public.admin_health() #>> '{suggested,new_club}')::int, 1, 'to a new club');
select ok((public.admin_health() #>> '{counts,join_welcome}')::int = 1, 'and the sign-up steps');
select ok(jsonb_array_length(public.admin_health() -> 'clubs') >= 2, 'and the busiest clubs');
reset role;
select pg_temp.scan('e', 1, 150), pg_temp.scan('e', 2, 118), pg_temp.scan('e', 3, 60);
select ok((public.players_kept(28, 55) ->> 'n')::int >= 1, 'someone who scanned again in weeks 4 to 8 counts as kept');
update public.suggested_opens set day = current_date - 200;
select public.usage_jobs();
select is((select count(*)::int from public.suggested_opens), 0, 'suggestions are forgotten after 120 days');
select * from finish();
rollback;

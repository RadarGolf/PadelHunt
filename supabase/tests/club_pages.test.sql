begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

-- c1 = club team member (club A, Gold), c2..c5 = players, c6 = moderator. Club B is Basic.
insert into auth.users (id, email, created_at) values
  ('00000000-0000-0000-0000-0000000000c1', 'team@pages.test', now() - interval '60 days'),
  ('00000000-0000-0000-0000-0000000000c2', 'p2@pages.test', now() - interval '60 days'),
  ('00000000-0000-0000-0000-0000000000c3', 'p3@pages.test', now() - interval '60 days'),
  ('00000000-0000-0000-0000-0000000000c4', 'p4@pages.test', now() - interval '60 days'),
  ('00000000-0000-0000-0000-0000000000c5', 'p5@pages.test', now() - interval '60 days'),
  ('00000000-0000-0000-0000-0000000000c6', 'mod@pages.test', now() - interval '60 days');
update public.profiles set created_at = now() - interval '60 days', handle = 'pages_' || right(id::text, 2)
 where id::text like '00000000-0000-0000-0000-0000000000c%';
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000c6', 'moderator');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select slug from public.clubs where tour_ref = 'C001') as a_slug,
                                (select id from public.clubs where tour_ref = 'C002') as b,
                                (select slug from public.clubs where tour_ref = 'C002') as b_slug;
grant select on ids to authenticated, anon;
insert into public.club_members (club_id, user_id) values ((select a from ids), '00000000-0000-0000-0000-0000000000c1');
delete from public.club_subscriptions where club_id in ((select a from ids), (select b from ids));
insert into public.club_subscriptions (club_id, tier, billing, status)
values ((select a from ids), 'gold', 'year', 'active'), ((select b from ids), 'basic', 'year', 'active');

create function pg_temp.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
-- A scan on a given day (dates are counted from the start of this or last UK month, so the test works any day).
create function pg_temp.scan(who text, club bigint, day date) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values (('00000000-0000-0000-0000-0000000000' || who)::uuid, club, 'location',
          (day::timestamp + interval '12 hours') at time zone 'Europe/London', day);
$$;
create temp table m as select public.uk_month() as this_m, (public.uk_month() - interval '1 month')::date as last_m;
grant select on m to authenticated, anon;

-- ---------- Settings and club facts ----------
select is((select value::int from public.settings where key = 'crowns.min_visits'), 4, 'the Crown needs 4 scans');
select lives_ok($$ update public.clubs set price_from_pence = 3200, public_phone = '+44 114 496 0000' where id = (select a from ids) $$,
                'price and public phone can be saved');
select throws_ok($$ update public.clubs set public_phone = 'call us' where id = (select a from ids) $$, '23514', null,
                 'a public phone must look like a number');

-- ---------- Last month: c2 wins with 5, c3 has 5 too but reached it later, c4 has 3 ----------
select pg_temp.scan('c2', (select a from ids), (select last_m from m) + d) from generate_series(0, 4) d;
select pg_temp.scan('c3', (select a from ids), (select last_m from m) + d) from generate_series(1, 5) d;
select pg_temp.scan('c4', (select a from ids), (select last_m from m) + d) from generate_series(0, 2) d;
select is((select visits from public.club_month_ranks((select last_m from m)) where club_id = (select a from ids)
           and user_id = '00000000-0000-0000-0000-0000000000c4'), 3, 'visits are counted by day');
select is((select user_id from public.club_month_ranks((select last_m from m)) where club_id = (select a from ids) and rnk = 1),
          '00000000-0000-0000-0000-0000000000c2'::uuid, 'a tie goes to whoever reached the score first');

-- Prize set last month (as if the club had set it then).
insert into public.club_crown_prizes (club_id, month, active, kind, title, details)
values ((select a from ids), (select last_m from m), true, 'wallet_credit', '£10 court credit', 'Added to your Playtomic wallet');
select is(public.crown_prize_for((select a from ids), (select this_m from m)) ->> 'title', '£10 court credit',
          'a prize carries on to the next month');

select is(public.award_crowns(), 1, 'last month''s crown is awarded once');
select is(public.award_crowns(), 0, 'running it again awards nothing new');
select is((select user_id from public.crown_winners where club_id = (select a from ids)),
          '00000000-0000-0000-0000-0000000000c2'::uuid, 'the leader wins');
select is((select prize ->> 'title' from public.crown_winners where club_id = (select a from ids)), '£10 court credit',
          'the prize is kept with the win');
select is((select count(*)::int from public.player_notifications where kind = 'crown_won'
           and user_id = '00000000-0000-0000-0000-0000000000c2'), 1, 'the winner is told');
select ok((select public.push_message(id) ->> 'title' from public.player_notifications where kind = 'crown_won'
           and user_id = '00000000-0000-0000-0000-0000000000c2') like 'You took the%', 'the push says they took the Crown');

-- Basic club: no crown awarded, even with scans.
select pg_temp.scan('c5', (select b from ids), (select last_m from m) + d) from generate_series(0, 5) d;
select is((select count(*)::int from public.crown_winners where club_id = (select b from ids)), 0, 'Basic clubs have no Crown');

-- ---------- Winner's view ----------
select pg_temp.as_user('c2');
select ok(public.unseen_crown_win() is not null, 'the win waits to be seen');
select is((public.crown_win(public.unseen_crown_win()) ->> 'wins_here')::int, 1, 'the win screen loads');
select ok(public.unseen_crown_win() is null, 'and is then marked seen');
select is(jsonb_array_length(public.my_passes() -> 'ready'), 1, 'the prize pass is ready in Rewards');
select is(public.my_passes() -> 'ready' -> 0 ->> 'kind', 'crown', 'it is a Crown pass');
select is(jsonb_array_length(public.my_crown_coins()), 1, 'one Crown coin');
reset role;

select pg_temp.as_user('c3');
select is(public.crown_win((select id from public.crown_winners where club_id = (select a from ids))), null,
          'nobody else can open the win');
select is((select count(*)::int from public.crown_winners), 0, 'or read the winners table');
reset role;

-- ---------- This month's board ----------
select pg_temp.scan('c3', (select a from ids), (select this_m from m));
select pg_temp.scan('c3', (select a from ids), (select this_m from m) + 1);
select pg_temp.scan('c4', (select a from ids), (select this_m from m));
select pg_temp.as_user('c4');
select is(public.club_crown_board((select a_slug from ids)) -> 'rows' -> 0 ->> 'handle', 'pages_c3', 'this month starts fresh');
select is((public.club_crown_board((select a_slug from ids)) ->> 'total')::int, 2, 'two hunters on the board');
select is(public.club_crown_board((select a_slug from ids)) -> 'history' -> 0 ->> 'handle', 'pages_c2', 'past holders show');
select is(public.club_crown_board((select a_slug from ids)) -> 'prize' ->> 'title', '£10 court credit', 'the prize shows');
select is((public.club_crown_board((select a_slug from ids)) -> 'me' ->> 'to_crown')::int, 3,
          'scans to the crown counts up to the 4 minimum');
reset role;

-- ---------- Setting a prize ----------
select pg_temp.as_user('c4');
select throws_ok($$ select public.set_crown_prize((select a_slug from ids), true, 'free_hour', 'A free hour') $$, '42501', null,
                 'a player cannot set a prize');
reset role;
select pg_temp.as_user('c1');
select is(public.set_crown_prize((select a_slug from ids), true, 'free_hour', 'A free court hour') ->> 'starts',
          ((select this_m from m) + interval '1 month')::date::text, 'a change waits for next month when a prize is running');
select is(public.club_crown_admin((select a_slug from ids)) -> 'now' ->> 'title', '£10 court credit', 'this month stays as promised');
select throws_ok($$ select public.set_crown_prize((select b_slug from ids), true, 'custom', 'Shirt') $$, '42501', null,
                 'the team cannot set another club''s prize');
select lives_ok($$ select public.mark_crown_prize_given((select id from public.crown_winners where club_id = (select a from ids))) $$,
                'the club marks the prize given');
reset role;
select pg_temp.as_user('c2');
select is(jsonb_array_length(public.my_passes() -> 'ready'), 0, 'a given prize leaves Rewards');
reset role;

-- ---------- Crown pushes ----------
select is(public.crown_nudges(((select this_m from m)::timestamp + interval '3 hours') at time zone 'Europe/London'), 0,
          'nothing goes out at night');
select is(public.crown_nudges(((select this_m from m)::timestamp + interval '10 hours') at time zone 'Europe/London'), 2,
          'players breaking into the top 10 are told once');
select is(public.crown_nudges(((select this_m from m)::timestamp + interval '11 hours') at time zone 'Europe/London'), 0,
          'and not again');
select is(public.crown_nudges((((select this_m from m) + 14)::timestamp + interval '18 hours') at time zone 'Europe/London'), 2,
          'a mid-month nudge goes to each top-10 player');
select ok((select public.push_message(id) ->> 'body' from public.player_notifications
           where kind = 'crown_nudge' and user_id = '00000000-0000-0000-0000-0000000000c4') like '%behind 1st%',
          'the nudge says how far behind they are');

-- ---------- Reports ----------
select pg_temp.as_user('c4');
select ok(public.report_club((select a_slug from ids), 'wrong_info', 'Sunday hours are wrong') > 0, 'a player reports a problem');
select throws_ok($$ select public.handle_club_report((select max(id) from public.club_reports), 'fixed') $$, '42501', null,
                 'players cannot handle reports');
reset role;
select pg_temp.as_user('c6');
select lives_ok($$ select public.handle_club_report((select max(id) from public.club_reports), 'sent_to_club', 'Check your Sunday hours') $$,
                'a moderator passes it to the club');
reset role;
select pg_temp.as_user('c1');
select is(jsonb_array_length(public.club_report_todos((select a_slug from ids))), 1, 'the club sees the to-do');
select ok(public.club_report_todos((select a_slug from ids)) -> 0 -> 'user_id' is null, 'without who sent it');
select lives_ok($$ select public.club_fixed_report((public.club_report_todos((select a_slug from ids)) -> 0 ->> 'id')::bigint) $$, 'the club marks it fixed');
reset role;
select is((select count(*)::int from public.player_notifications where kind = 'report_fixed'
           and user_id = '00000000-0000-0000-0000-0000000000c4'), 1, 'the player is told it was fixed');

-- ---------- anon ----------
set local role anon;
select throws_ok($$ select count(*) from public.club_reports $$, '42501', null, 'anon cannot read reports');

select * from finish();
rollback;

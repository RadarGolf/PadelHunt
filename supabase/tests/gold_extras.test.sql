begin;
create extension if not exists pgtap with schema extensions;
-- These tests cover the rolling crown window (the live default is monthly since migration 38).
update public.settings set value = 'false' where key = 'crowns.monthly';
update public.settings set value = '2' where key = 'crowns.min_visits';
select plan(19);

-- g1 = club team member, g2 = a player, g3 = editor. Club A is Gold, club B is Basic.
insert into auth.users (id, email, created_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'team@gold.test', now() - interval '10 days'),
  ('00000000-0000-0000-0000-0000000000a2', 'player@gold.test', now() - interval '10 days'),
  ('00000000-0000-0000-0000-0000000000a3', 'editor@gold.test', now() - interval '10 days');
update public.profiles set created_at = now() - interval '10 days'
 where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2');
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000a3', 'editor');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select slug from public.clubs where tour_ref = 'C001') as a_slug,
                                (select id from public.clubs where tour_ref = 'C002') as b,
                                (select slug from public.clubs where tour_ref = 'C002') as b_slug;
grant select on ids to authenticated, anon;
insert into public.club_members (club_id, user_id) values ((select a from ids), '00000000-0000-0000-0000-0000000000a1');
delete from public.club_subscriptions where club_id in ((select a from ids), (select b from ids));
insert into public.club_subscriptions (club_id, tier, billing, status)
values ((select a from ids), 'gold', 'year', 'active'), ((select b from ids), 'basic', 'year', 'active');

create function pg_temp.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.scan(who text, club bigint, days_ago integer) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values (('00000000-0000-0000-0000-0000000000' || who)::uuid, club, 'location',
          now() - make_interval(days => days_ago), ((now() at time zone 'Europe/London')::date - days_ago));
$$;

-- ---------- Settings ----------
select is((select value::int from public.settings where key = 'scan.max_distance_m'), 100, 'scans count within 100 m');

-- ---------- Reviews and crowns: Gold only ----------
select ok(public.club_takes_reviews((select a from ids)), 'a Gold club takes reviews');
select ok(not public.club_takes_reviews((select b from ids)), 'a Basic club does not');
select ok(public.club_has_crown((select a from ids)), 'a Gold club has a crown');
select ok(not public.club_has_crown((select b from ids)), 'a Basic club does not');

select pg_temp.scan('a2', (select a from ids), 3);
select pg_temp.scan('a2', (select a from ids), 2);
select pg_temp.scan('a2', (select b from ids), 3);
select pg_temp.scan('a2', (select b from ids), 2);

select pg_temp.as_user('a2');
select lives_ok($$ select public.submit_review((select a_slug from ids), 5) $$, 'a player can rate a Gold club');
select throws_ok($$ select public.submit_review((select b_slug from ids), 5) $$, 'P0001', 'Only Gold clubs can be rated',
                 'but not a Basic club');
select ok(public.club_crown_board((select a_slug from ids)) is not null, 'the Gold club shows a crown board');
select ok(public.club_crown_board((select b_slug from ids)) is null, 'the Basic club shows none');
select is((select count(*)::int from public.my_crowns()), 1, 'only the Gold crown counts in My crowns');
reset role;

-- ---------- Double XP weeks ----------
select pg_temp.as_user('a2');
select throws_ok($$ select public.start_double_xp((select a_slug from ids)) $$, '42501', null,
                 'a player cannot start Double XP');
reset role;

select pg_temp.as_user('a1');
select is((public.club_boost_status((select a_slug from ids)) ->> 'left')::int, 3, 'a Gold club has 3 tokens');
select lives_ok($$ select public.start_double_xp((select a_slug from ids)) $$, 'the club team starts a week today');
select throws_ok($$ select public.start_double_xp((select a_slug from ids), ((now() at time zone 'Europe/London')::date + 3)) $$,
                 'P0001', 'That overlaps a Double XP week you already have', 'weeks cannot overlap');
select lives_ok($$ select public.start_double_xp((select a_slug from ids), ((now() at time zone 'Europe/London')::date + 20)) $$,
                'a later week can be booked');
select is((public.club_boost_status((select a_slug from ids)) ->> 'left')::int, 1, 'two tokens used');
reset role;

select is((select count(*)::int from public.live_boosts() where club_id = (select a from ids)), 1,
          'the running week shows on the map (the later one is over 14 days away)');

-- A scan during the boost earns double XP.
select pg_temp.scan('a2', (select a from ids), 0);
select is((select multiplier from public.xp_events e join public.scans s on s.id = e.scan_id
           where s.user_id = '00000000-0000-0000-0000-0000000000a2' and s.club_id = (select a from ids)
             and s.scan_day = (now() at time zone 'Europe/London')::date)::int, 2, 'a scan in a Double XP week pays 2x');
select is((select multiplier from public.xp_events e join public.scans s on s.id = e.scan_id
           where s.user_id = '00000000-0000-0000-0000-0000000000a2' and s.club_id = (select a from ids)
           order by s.scanned_at limit 1)::int, 1, 'earlier scans stay 1x');

select * from finish();
rollback;

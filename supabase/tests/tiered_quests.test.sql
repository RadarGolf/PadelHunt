begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'tiered@test.local');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b,
                                (select id from public.clubs where tour_ref = 'C003') as c;
insert into public.badges (slug, name, tier) values ('tier-test', 'Tier Test', 'bronze');
insert into public.quests (slug, title, target, tier_targets, rule, xp, coins, published, badge_id)
values ('tier-test', 'Tier test', 3, '{1,2,3}', '{"count":"clubs"}', 301, 100, true,
        (select id from public.badges where slug = 'tier-test'));

create function pg_temp.scan(club bigint, uk_time text) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values ('00000000-0000-0000-0000-0000000000a7', club, 'location',
          (uk_time::timestamp at time zone 'Europe/London'), uk_time::date);
$$;
create function pg_temp.paid(what text) returns integer language sql as $$
  select case what
    when 'xp' then (select coalesce(sum(amount), 0)::int from public.xp_events e join public.quests q on q.id = e.quest_id
                    where q.slug = 'tier-test' and e.user_id = '00000000-0000-0000-0000-0000000000a7')
    else (select coalesce(sum(amount), 0)::int from public.coin_events e join public.quests q on q.id = e.quest_id
          where q.slug = 'tier-test' and e.user_id = '00000000-0000-0000-0000-0000000000a7') end;
$$;
create function pg_temp.pin() returns text language sql as $$
  select ub.tier::text from public.user_badges ub join public.badges b on b.id = ub.badge_id
  where b.slug = 'tier-test' and ub.user_id = '00000000-0000-0000-0000-0000000000a7';
$$;

select throws_ok($$ insert into public.quests (slug, title, target, tier_targets, rule)
                    values ('bad-tiers', 'Bad tiers', 10, '{5,3,10}', '{"count":"clubs"}') $$,
                 '23514', null, 'steps must go up');
select throws_ok($$ insert into public.quests (slug, title, target, tier_targets, rule)
                    values ('bad-tiers', 'Bad tiers', 10, '{1,5,8}', '{"count":"clubs"}') $$,
                 '23514', null, 'the Gold step is the quest target');
select is(public.quest_step_share(301, 1) + public.quest_step_share(301, 2) + public.quest_step_share(301, 3), 301,
          'step shares add up to the whole');

select pg_temp.scan((select a from ids), '2026-11-02 12:00');
select is((select tier::text from public.quest_progress qp join public.quests q on q.id = qp.quest_id
           where q.slug = 'tier-test'), 'bronze', 'the first step reaches Bronze');
select is(pg_temp.pin(), 'bronze', 'and gives the pin in bronze');
select is(pg_temp.paid('xp'), 100, 'Bronze pays a third of the XP');
select is(pg_temp.paid('coins'), 33, 'and a third of the coins');

select pg_temp.scan((select b from ids), '2026-11-03 12:00');
select is(pg_temp.pin(), 'silver', 'the pin upgrades to silver');
select is(pg_temp.paid('xp'), 200, 'Silver pays the next share');

select pg_temp.scan((select c from ids), '2026-11-04 12:00');
select is(pg_temp.pin(), 'gold', 'then gold');
select is(pg_temp.paid('xp'), 301, 'the whole quest pays its full XP once');
select is(pg_temp.paid('coins'), 100, 'and its full coins');
select ok((select completed_at is not null from public.quest_progress qp join public.quests q on q.id = qp.quest_id
           where q.slug = 'tier-test'), 'Gold completes the quest');

-- Running the sync again never pays twice.
select public.refresh_quest_progress('00000000-0000-0000-0000-0000000000a7');
select is(pg_temp.paid('xp'), 301, 'payouts happen once');

select * from finish();
rollback;

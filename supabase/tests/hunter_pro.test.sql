begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

-- p1 = free player who goes Pro, p2 = free player whose prize runs out, p3 = admin.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'p1@pro.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'p2@pro.test'),
  ('00000000-0000-0000-0000-0000000000b3', 'admin@pro.test');
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000b3', 'admin');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b,
                                (select id from public.clubs where tour_ref = 'C003') as c;
grant select on ids to authenticated, anon, service_role;

-- A level 2 prize from a partner shop, with two codes.
insert into public.retailers (name) values ('Pro Test Padel');
insert into public.rewards (retailer_id, title, value_pence, code_days)
values ((select id from public.retailers where name = 'Pro Test Padel'), 'Free overgrips', 600, 90);
insert into public.reward_codes (reward_id, code)
select (select id from public.rewards where title = 'Free overgrips'), c from unnest(array['GRIP-1', 'GRIP-2']) c;
insert into public.level_rewards (level, reward_id) values (2, (select id from public.rewards where title = 'Free overgrips'));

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

-- ---------- Locked down ----------
select ok((select bool_and(relrowsecurity) from pg_class
           where oid in ('public.pro_memberships'::regclass, 'public.pro_events'::regclass,
                         'public.held_rewards'::regclass, 'public.level_rewards'::regclass)),
          'the new tables have row level security');
set local role anon;
select throws_ok($$ select * from public.pro_memberships $$, '42501', null, 'anon cannot read memberships');
select throws_ok($$ select * from public.held_rewards $$, '42501', null, 'anon cannot read held prizes');
reset role;

-- ---------- A free player's level prize is held ----------
select pg_temp.scan('b1', (select a from ids), 5);
select is((select level from public.player_progress where user_id = '00000000-0000-0000-0000-0000000000b1'), 2,
          'p1 reaches level 2');
select ok(not public.is_pro('00000000-0000-0000-0000-0000000000b1'), 'p1 is not Pro');
select is((select count(*)::int from public.held_rewards where user_id = '00000000-0000-0000-0000-0000000000b1'), 1,
          'the level 2 prize is held for p1');
select ok((select hold_until between now() + interval '29 days' and now() + interval '31 days'
           from public.held_rewards where user_id = '00000000-0000-0000-0000-0000000000b1'), 'for 30 days');
select is((select count(*)::int from public.reward_codes where assigned_to = '00000000-0000-0000-0000-0000000000b1'), 0,
          'and no code is handed out yet');
select is((select xp_events.pro from public.xp_events where user_id = '00000000-0000-0000-0000-0000000000b1' limit 1), false,
          'free XP is not marked Pro');

select pg_temp.as_user('b1');
select is((select count(*)::int from public.my_held_rewards), 1, 'p1 sees the held prize');
select is((select (x ->> 'kind') from jsonb_array_elements(public.my_notifications()) x limit 1), 'prize_held',
          'and a note telling them');
select is((select x #>> '{prize,state}' from jsonb_array_elements(public.level_road()) x where (x ->> 'level')::int = 2),
          'held', 'the level road shows the prize held');
select is((public.my_pro() ->> 'pro')::boolean, false, 'my_pro says not Pro');
select is(public.claim_held_rewards(), 0, 'claiming without Pro gives nothing');
select throws_ok($$ select public.apply_pro_event('{"id":"x","type":"INITIAL_PURCHASE"}'::jsonb) $$, '42501', null,
                 'a player cannot fake a store event');
reset role;

-- ---------- Reminders ----------
update public.held_rewards set hold_until = now() + interval '5 days' where user_id = '00000000-0000-0000-0000-0000000000b1';
select is((public.process_held_rewards() ->> 'reminded')::int, 1, 'a week before, a reminder goes out');
select is((public.process_held_rewards() ->> 'reminded')::int, 0, 'only once');
update public.held_rewards set hold_until = now() + interval '20 hours' where user_id = '00000000-0000-0000-0000-0000000000b1';
select is((public.process_held_rewards() ->> 'reminded')::int, 1, 'a day before, another');
update public.held_rewards set hold_until = now() + interval '90 minutes' where user_id = '00000000-0000-0000-0000-0000000000b1';
select is((public.process_held_rewards() ->> 'reminded')::int, 1, '2 hours before, the last');
select is((select array_agg(stage order by stage)::text from public.player_notifications
           where user_id = '00000000-0000-0000-0000-0000000000b1' and kind = 'prize_expiring'), '{1d,2h,7d}',
          'three reminders in all');

-- ---------- Going Pro releases the prize ----------
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is(public.apply_pro_event(jsonb_build_object(
  'id', 'evt-1', 'type', 'INITIAL_PURCHASE', 'app_user_id', '00000000-0000-0000-0000-0000000000b1',
  'store', 'APP_STORE', 'period_type', 'TRIAL', 'product_id', 'padelhunt_pro_monthly',
  'expiration_at_ms', (extract(epoch from now() + interval '30 days') * 1000)::bigint,
  'subscriber_attributes', jsonb_build_object('referral_code', jsonb_build_object('value', 'EWAN')))) ->> 'status',
  'trial', 'a free-month purchase makes a trial membership');
select is(public.apply_pro_event(jsonb_build_object('id', 'evt-1', 'type', 'INITIAL_PURCHASE',
  'app_user_id', '00000000-0000-0000-0000-0000000000b1')) ->> 'result', 'duplicate', 'a repeated event is ignored');
reset role;

select ok(public.is_pro('00000000-0000-0000-0000-0000000000b1'), 'p1 is Pro in the free month');
select is((select referral_code from public.pro_memberships where user_id = '00000000-0000-0000-0000-0000000000b1'), 'EWAN',
          'the referral code is kept');
select is((select code from public.reward_codes where assigned_to = '00000000-0000-0000-0000-0000000000b1'), 'GRIP-1',
          'the held prize is released as a code');
select ok((select released_at is not null from public.held_rewards where user_id = '00000000-0000-0000-0000-0000000000b1'),
          'and marked released');

-- ---------- Pro XP ----------
select pg_temp.scan('b1', (select b from ids), 1);
select is((select amount from public.xp_events e join public.scans s on s.id = e.scan_id
           where s.user_id = '00000000-0000-0000-0000-0000000000b1' and s.club_id = (select b from ids)),
          150, 'a new club pays 1.5x XP while Pro');

-- ---------- Wallet ----------
select pg_temp.as_user('b1');
select is((select state from public.my_rewards), 'ready', 'the code is ready to use');
select lives_ok($$ select public.mark_reward_used((select id from public.my_rewards limit 1)) $$, 'the player marks it used');
select is((select state from public.my_rewards), 'used', 'it shows as used');
select is((public.my_pro() ->> 'saved_pence')::int, 600, 'Pro has saved them £6');
reset role;

-- ---------- A prize that runs out ----------
select pg_temp.scan('b2', (select c from ids), 5);
update public.held_rewards set hold_until = now() - interval '1 minute' where user_id = '00000000-0000-0000-0000-0000000000b2';
select is((public.process_held_rewards() ->> 'ended')::int, 1, 'a prize past its 30 days ends');
select pg_temp.as_user('b2');
select is((select x #>> '{prize,state}' from jsonb_array_elements(public.level_road()) x where (x ->> 'level')::int = 2),
          'missed', 'and shows as missed');
reset role;

-- ---------- Staff grants ----------
select pg_temp.as_user('b2');
select throws_ok($$ select public.staff_set_pro('00000000-0000-0000-0000-0000000000b2', now() + interval '1 year') $$,
                 '42501', null, 'a player cannot give themselves Pro');
reset role;
select pg_temp.as_user('b3');
select is((public.staff_set_pro('00000000-0000-0000-0000-0000000000b2', now() + interval '1 year') ->> 'pro')::boolean, true,
          'an admin can give Pro');
reset role;

select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- f = free player, p = Pro player. Both hit level 2 on their first scan, which has a prize.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'free@prize.test'),
  ('00000000-0000-0000-0000-0000000000d2', 'pro@prize.test');
insert into public.pro_memberships (user_id, source, period, status, expires_at)
values ('00000000-0000-0000-0000-0000000000d2', 'staff', 'month', 'active', now() + interval '20 days');
update public.levels set xp_required = 1 where level = 2;
insert into public.retailers (name) values ('Prize Test Padel');
insert into public.rewards (retailer_id, title, value_pence)
values ((select id from public.retailers where name = 'Prize Test Padel'), 'Free wristband', 300);
insert into public.reward_codes (reward_id, code)
select (select id from public.rewards where title = 'Free wristband'), c from unnest(array['WB-1', 'WB-2']) c;
insert into public.level_rewards (level, reward_id) values (2, (select id from public.rewards where title = 'Free wristband'));

create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a;
grant select on ids to authenticated;
update public.clubs set partner_status = 'active', location_precision = 'exact',
  location = extensions.st_makepoint(-1.5, 53.8)::extensions.geography where id = (select a from ids);
insert into public.club_scan_codes (club_id, code) values ((select a from ids), 'PRIZECODE1234567');

create function pg_temp.scan_as(who text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  r := public.record_scan((select slug from public.clubs where id = (select a from ids)), 'PRIZECODE1234567', 53.8, -1.5, 10);
  execute 'reset role';
  return r;
end $$;

create temp table out_free as select pg_temp.scan_as('d1') as r;
select is((select r ->> 'result' from out_free), 'collected', 'the free player bags the club');
select is((select (r ->> 'pro')::boolean from out_free), false, 'the result says they are not Pro');
select is((select r #>> '{prizes,0,state}' from out_free), 'held', 'their level prize comes back held');
select ok((select r #>> '{prizes,0,code}' from out_free) is null, 'with no code in it');
select is((select r #>> '{prizes,0,retailer}' from out_free), 'Prize Test Padel', 'naming the shop');

create temp table out_pro as select pg_temp.scan_as('d2') as r;
select is((select r #>> '{prizes,0,state}' from out_pro), 'code', 'the Pro player gets the code straight away');
select is((select r #>> '{prizes,0,code}' from out_pro), 'WB-1', 'and sees it in the result');

select * from finish();
rollback;

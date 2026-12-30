begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- f1 = admin, f2 = editor, f3 = club owner (invite address), f4 = another player.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'admin@test.local'),
  ('00000000-0000-0000-0000-0000000000f2', 'editor@test.local'),
  ('00000000-0000-0000-0000-0000000000f3', 'boss@bigclub.test'),
  ('00000000-0000-0000-0000-0000000000f4', 'player@test.local');
insert into public.staff_roles (user_id, role) values
  ('00000000-0000-0000-0000-0000000000f1', 'admin'),
  ('00000000-0000-0000-0000-0000000000f2', 'editor');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a;
create temp table tok (who text primary key, token text);
grant select on ids to authenticated, anon, service_role;
grant select, insert on tok to authenticated, anon;
update public.clubs set partner_status = 'none', status = 'unclaimed', merged_into = null where id = (select a from ids);

create function pg_temp.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;

-- ---------- who can give it ----------
select pg_temp.as_user('f2');
select throws_ok(format('select public.create_club_invite(%s, %L, null, %L)', (select a from ids), 'boss@bigclub.test', 'flagship'),
                 '42501', null, 'editors cannot give the flagship offer');
insert into tok values ('plain', public.create_club_invite((select a from ids), 'someone@bigclub.test'));
select throws_ok(format('select public.create_club_invite(%s, %L, null, %L)', (select a from ids), 'boss@bigclub.test', 'half-price'),
                 'P0001', null, 'unknown offers are refused');
reset role;

select pg_temp.as_user('f1');
insert into tok values ('flag', public.create_club_invite((select a from ids), 'boss@bigclub.test', 'Alex', 'flagship'));
select is(char_length((select token from tok where who = 'flag')), 24, 'admins can make a flagship link');
reset role;

-- ---------- who can see it ----------
set local role anon;
select is((public.invite_preview((select token from tok where who = 'flag')))->>'flagship', 'true', 'the flagship link shows the offer');
select is((public.invite_preview((select token from tok where who = 'plain')))->>'flagship', 'false', 'a normal link does not');
select throws_ok('select offer from public.club_invites', '42501', null, 'anon cannot read offers');
reset role;

select pg_temp.as_user('f4');
select is((select count(*)::int from public.club_invites where offer is not null), 0, 'players cannot see offers');
select throws_ok(format('select public.choose_flagship_plan(%L)', (select token from tok where who = 'flag')), '42501', null,
                 'someone outside the club cannot take the offer');
reset role;

-- ---------- the club takes it ----------
select pg_temp.as_user('f3');
select is((public.accept_club_invite((select token from tok where who = 'flag'), 'Alex Boss', 'Owner'))->>'result', 'joined',
          'the invited owner joins');
select throws_ok(format('select public.choose_flagship_plan(%L)', (select token from tok where who = 'plain')), 'P0001', null,
                 'a normal link cannot take the flagship plan');
select is((public.choose_flagship_plan((select token from tok where who = 'flag')))->>'flagship', 'true', 'the flagship link can');
select is((select tier || '/' || billing || '/' || flagship::text from public.club_subscriptions where club_id = (select a from ids)),
          'gold/year/true', 'it is Gold, yearly, marked flagship');
select is((select status from public.club_subscriptions where club_id = (select a from ids)), 'pending', 'waiting for the card');
reset role;

select pg_temp.as_user('f4');
select is((select count(*)::int from public.club_subscriptions where flagship), 0, 'other players cannot see the flagship mark');
reset role;

-- ---------- staff tools ----------
select pg_temp.as_user('f2');
select throws_ok(format('select public.staff_set_flagship(%s, false)', (select a from ids)), '42501', null,
                 'editors cannot change the flagship mark');
select is((select count(*)::int from public.club_invite_report(10) where flagship or offer is not null), 0, 'editors do not see it in the report');
reset role;
select pg_temp.as_user('f1');
select is((select count(*)::int from public.club_invite_report(10) where offer = 'flagship'), 1, 'admins do');
reset role;

select pg_temp.as_user('f3');
select public.choose_club_plan((select a from ids), 'basic', 'year', true);
select is((select flagship from public.club_subscriptions where club_id = (select a from ids)), false,
          'picking a normal plan clears the mark');
reset role;

select * from finish();
rollback;

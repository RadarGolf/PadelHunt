begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'cc-team@test.local'), ('00000000-0000-0000-0000-0000000000d2', 'cc-player@test.local'),
  ('00000000-0000-0000-0000-0000000000d3', 'cc-staff@test.local');
insert into public.clubs (slug, name, location, status) values
  ('cc-one', 'One Padel', 'POINT(-1 53)', 'unclaimed'), ('cc-two', 'Two Padel', 'POINT(-1 53)', 'unclaimed'), ('cc-off', 'Off Padel', 'POINT(-1 53)', 'hidden');
create temp table cs as select slug, id from public.clubs where slug like 'cc-%';
grant select on cs to anon, authenticated, service_role;
insert into public.club_members (club_id, user_id) select id, '00000000-0000-0000-0000-0000000000d1' from cs where slug = 'cc-one';
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000d3', 'editor');
insert into public.club_media (club_id, kind, path, mime, bytes) select id, 'logo', id || '/logo/a.png', 'image/png', 10 from cs;
insert into public.club_media (club_id, kind, path, mime, bytes) select id, 'photo', id || '/photo/a.png', 'image/png', 10 from cs;

create function pg_temp.due(club text) returns setof text language sql as $$
  select coalesce(d.logo_path, 'gone') from public.club_coins_due(1) d join cs on cs.id = d.club_id where cs.slug = club $$;

select is(pg_temp.due('cc-one'), (select id || '/logo/a.png' from cs where slug = 'cc-one'), 'a new logo is due');
insert into public.club_coins (club_id, logo_path, folder, notes) select id, id || '/logo/a.png', id || '/abcdef12', '{"small file (90 px)"}' from cs;
select is_empty($$select pg_temp.due('cc-one')$$, 'nothing is due once its coins are made');
select is((select count(*)::int from public.club_coins_due(2) d join cs on cs.id = d.club_id), 3, 'a new coin design makes every coin again');

set local role anon;
select results_eq($$select slug from public.club_coin_pictures() where slug like 'cc-%' order by 1$$, $$values ('cc-one'), ('cc-two')$$, 'players see the coins, without hidden clubs');
select throws_ok('select * from public.club_coins', '42501', null, 'signed-out players cannot read the notes');
select throws_ok('select * from public.club_coins_due(1)', '42501', null, 'only the Action can ask what is due');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select results_eq('select club_id from public.club_coins', $$select id from cs where slug = 'cc-one'$$, 'a club team sees only its own');
select throws_ok('update public.club_coins set folder = null', '42501', null, 'and cannot change them');
select throws_ok('select * from public.club_coins_due(1)', '42501', null, 'nor ask what is due');
select throws_ok($$select public.remake_club_coins(1)$$, '42501', null, 'nor have them made again');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}';
select is_empty('select * from public.club_coins', 'a player sees none of it');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.club_coins k join cs on cs.id = k.club_id), 3, 'staff see all');
select lives_ok($$select public.remake_club_coins((select id from cs where slug = 'cc-two'))$$, 'staff can have coins made again');
reset role;
select isnt_empty($$select pg_temp.due('cc-two')$$, 'and then they are due');

-- A new logo.
delete from public.club_media where kind = 'logo' and club_id = (select id from cs where slug = 'cc-one');
select is(pg_temp.due('cc-one'), 'gone', 'a logo taken down leaves its coins to clear away');
select is_empty($$select 1 from public.club_coin_pictures() where slug = 'cc-one'$$, 'and the app goes back to initials straight away');
insert into public.club_media (club_id, kind, path, mime, bytes) select id, 'logo', id || '/logo/b.png', 'image/png', 10 from cs where slug = 'cc-one';
select is(pg_temp.due('cc-one'), (select id || '/logo/b.png' from cs where slug = 'cc-one'), 'a replaced logo is due');

select * from finish();
rollback;

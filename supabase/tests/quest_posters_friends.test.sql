begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'qp1@test.local'),
  ('00000000-0000-0000-0000-0000000000f2', 'qp2@test.local'),
  ('00000000-0000-0000-0000-0000000000f3', 'qp3@test.local'),
  ('00000000-0000-0000-0000-0000000000f4', 'qp4@test.local');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b;
grant select on ids to anon, authenticated;
update public.profiles set is_public = true where id in
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f4');
update public.profiles set is_public = false where id = '00000000-0000-0000-0000-0000000000f3';

-- f1's friends: f2 (public) and f3 (private). f4 has only asked.
insert into public.friendships (requester, addressee, status, accepted_at) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2', 'accepted', now()),
  ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000f1', 'accepted', now());
insert into public.friendships (requester, addressee) values
  ('00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000f1');
insert into public.scans (user_id, club_id, method, scan_day) values
  ('00000000-0000-0000-0000-0000000000f2', (select a from ids), 'location', current_date),
  ('00000000-0000-0000-0000-0000000000f2', (select a from ids), 'location', current_date - 1),
  ('00000000-0000-0000-0000-0000000000f3', (select a from ids), 'location', current_date),
  ('00000000-0000-0000-0000-0000000000f4', (select a from ids), 'location', current_date);
insert into public.scans (user_id, club_id, method, flagged) values
  ('00000000-0000-0000-0000-0000000000f2', (select b from ids), 'location', true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select is((select friends from public.friends_bagged() where club_id = (select a from ids)), 1,
          'a friend counts once; private friends and people who only asked are left out');
select is((select count(*)::int from public.friends_bagged() where club_id = (select b from ids)), 0, 'flagged scans do not count');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f4","role":"authenticated"}';
select is((select count(*)::int from public.friends_bagged()), 0, 'a player with no friends sees nothing');
reset role;
set local role anon;
select throws_ok('select * from public.friends_bagged()', '42501', null, 'signed-out players cannot call it');
reset role;

select lives_ok($$insert into public.quests (slug, title, rule, target, published, featured_by, featured_colour)
  values ('poster-test', 'Poster test', '{"count":"clubs"}', 5, true, 'Test Brand', '#167B77')$$, 'a quest can be featured');
select throws_ok($$update public.quests set featured_colour = 'teal' where slug = 'poster-test'$$, '23514', null, 'the colour must be a hex colour');
select throws_ok($$update public.quests set featured_by = ' ' where slug = 'poster-test'$$, '23514', null, 'the name cannot be blank');
set local role authenticated;
select is((select featured_by || ' ' || featured_colour from public.my_quests where slug = 'poster-test'), 'Test Brand #167B77',
          'players see who features a quest and in what colour');
update public.quests set featured_by = 'Someone else' where slug = 'poster-test';
reset role;
select is((select featured_by from public.quests where slug = 'poster-test'), 'Test Brand', 'players cannot change it');

select * from finish();
rollback;

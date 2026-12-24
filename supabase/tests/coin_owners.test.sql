begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000c' || n)::uuid, 'co' || n || '@test.local' from generate_series(1, 5) n;
update public.profiles set is_public = false where id = '00000000-0000-0000-0000-0000000000c2';
update public.profiles set held_at = now() where id = '00000000-0000-0000-0000-0000000000c5';

insert into public.quests (slug, title, rule, target, tier_targets, published) values
  ('co-plain', 'Plain', '{"count":"clubs"}', 5, null, true),
  ('co-steps', 'Steps', '{"count":"clubs"}', 9, '{3,6,9}', true),
  ('co-none', 'Nobody', '{"count":"clubs"}', 5, null, true),
  ('co-hidden', 'Hidden', '{"count":"clubs"}', 5, null, false);
create temp table qs as select slug, id from public.quests where slug like 'co-%';
grant select on qs to authenticated;

insert into public.quest_progress (user_id, quest_id, progress, goal, completed_at, tier)
select ('00000000-0000-0000-0000-0000000000c' || v.n)::uuid, qs.id, v.p, v.g, case when v.done then now() end, v.tier::public.badge_tier
from (values (1, 'co-plain', 5, 5, true, null), (2, 'co-plain', 5, 5, true, null), (3, 'co-plain', 4, 5, false, null),
             (5, 'co-plain', 5, 5, true, null), (1, 'co-hidden', 5, 5, true, null),
             (1, 'co-steps', 9, 9, true, 'gold'), (2, 'co-steps', 6, 9, false, 'silver'),
             (3, 'co-steps', 3, 9, false, 'bronze'), (4, 'co-steps', 1, 9, false, null)) v(n, slug, p, g, done, tier)
join qs on qs.slug = v.slug;
insert into public.scans (user_id, club_id, method, flagged)
select ('00000000-0000-0000-0000-0000000000c' || n)::uuid, (select id from public.clubs where tour_ref = 'C001'), 'location', n = 4
from generate_series(1, 5) n;

create temp table expected as
select count(distinct s.user_id)::int as n from public.scans s join public.profiles p on p.id = s.user_id
where not s.flagged and p.held_at is null;
grant select on expected to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
create temp table got as select qs.slug, o.metal, o.owners, o.hunters from public.coin_owners() o join qs on qs.id = o.quest_id;
select is((select owners from got where slug = 'co-plain'), 2, 'finished players count, private ones too; unfinished and held ones do not');
select is((select owners from got where slug = 'co-steps' and metal = 'bronze'), 3, 'everyone past the first step owns Bronze');
select is((select owners from got where slug = 'co-steps' and metal = 'silver'), 2, 'Gold counts for Silver too');
select is((select owners from got where slug = 'co-steps' and metal = 'gold'), 1, 'only finishers own Gold');
select is((select count(*)::int from got where slug = 'co-none'), 0, 'a coin nobody owns has no row');
select is((select count(*)::int from got where slug = 'co-hidden'), 0, 'hidden quests are left out');
select is((select max(hunters) from got), (select n from expected), 'hunters are players with a good scan, without held accounts');
reset role;
set local role anon;
select throws_ok('select * from public.coin_owners()', '42501', null, 'signed-out players cannot call it');
reset role;

select * from finish();
rollback;

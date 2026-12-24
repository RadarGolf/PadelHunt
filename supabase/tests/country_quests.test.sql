begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select is(public.place_quest_steps(74), array[3, 13, 25], 'cities and counties still stop at 25');
select is(public.place_quest_steps(734, 50), array[3, 25, 50], 'a nation stops at 50 clubs');

-- A test nation with 6 listed clubs, 5 of them partners.
insert into public.areas (kind, name, slug) values ('country', 'Testland', 'testland');
create temp table six as
  select id from public.clubs where public.club_is_listed(status) order by id limit 6;
update public.clubs set partner_status = 'none' where id in (select id from six);
update public.clubs set partner_status = 'active' where id in (select id from six order by id limit 5);
insert into public.club_areas (club_id, area_id)
  select s.id, a.id from six s, public.areas a where a.slug = 'testland';

select public.sync_place_quests();
select is((select title from public.quests where slug = 'hunt-testland'), 'Conquer Testland', 'the nation gets a quest');
select is((select published from public.quests where slug = 'hunt-testland'), true, 'five partners put it live');
select is((select tier_targets from public.quests where slug = 'hunt-testland'), array[3, 4, 5], 'steps follow its partner clubs');
select is((select xp || '/' || coins from public.quests where slug = 'hunt-testland'), '1500/150', 'a nation pays more than a county');

update public.quests set published = false where slug = 'hunt-testland';
set local role anon;
select is((select count(*)::int from public.quests where slug = 'hunt-testland'), 0,
          'players never see a hidden nation quest');
reset role;

select * from finish();
rollback;

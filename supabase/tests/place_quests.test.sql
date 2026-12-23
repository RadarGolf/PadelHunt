begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

select is(public.place_quest_steps(0), array[3, 4, 5], 'a place with no partners still has valid steps');
select is(public.place_quest_steps(10), array[3, 5, 10], 'Silver is half, Gold is every club');
select is(public.place_quest_steps(74), array[3, 13, 25], 'Gold stops at 25 clubs');

-- A test city with 6 listed clubs, none of them partners yet.
insert into public.areas (kind, name, slug) values ('city', 'Testford', 'city-testford');
create temp table six as
  select id from public.clubs where public.club_is_listed(status) order by id limit 6;
update public.clubs set partner_status = 'none' where id in (select id from six);
insert into public.club_areas (club_id, area_id)
  select s.id, a.id from six s, public.areas a where a.slug = 'city-testford';

select public.sync_place_quests();
select is((select tier_targets from public.quests where slug = 'hunt-city-testford'), array[3, 4, 5],
          'the quest is made with steps');
select is((select published from public.quests where slug = 'hunt-city-testford'), false,
          'it stays hidden while the city has no partner clubs');
select is((select rule #>> '{club,area_id}' from public.quests where slug = 'hunt-city-testford'),
          (select id::text from public.areas where slug = 'city-testford'), 'it counts clubs in the city');

-- Five of them become partners: the quest goes live.
update public.clubs set partner_status = 'active' where id in (select id from six order by id limit 5);
select public.sync_place_quests();
select is((select published from public.quests where slug = 'hunt-city-testford'), true, 'five partners put it live');
select is((select target from public.quests where slug = 'hunt-city-testford'), 5, 'Gold is every partner club');

-- An admin renames it and changes the XP; the sixth club joins.
update public.quests set title = 'Testford Takeover', xp = 1234 where slug = 'hunt-city-testford';
update public.clubs set partner_status = 'active' where id in (select id from six);
select public.sync_place_quests();
select is((select tier_targets from public.quests where slug = 'hunt-city-testford'), array[3, 4, 6], 'the steps grow');
select is((select title || ' ' || xp from public.quests where slug = 'hunt-city-testford'), 'Testford Takeover 1234',
          'admin edits are kept');

set local role anon;
select throws_ok($$ select public.sync_place_quests() $$, '42501', null, 'only the database itself runs the sync');
reset role;

select * from finish();
rollback;

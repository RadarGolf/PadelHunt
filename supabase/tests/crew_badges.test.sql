begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000f' || n)::uuid, 'cb' || n || '@test.local' from generate_series(1, 3) n;
insert into public.crews (name, captain) values ('Da Boyz', '00000000-0000-0000-0000-0000000000f1'), ('Rebels', '00000000-0000-0000-0000-0000000000f3');
create temp table cw as select id, name from public.crews where name in ('Da Boyz', 'Rebels');
grant select on cw to authenticated;
insert into public.crew_members (crew_id, user_id) select id, '00000000-0000-0000-0000-0000000000f1'::uuid from cw where name = 'Da Boyz'
  union all select id, '00000000-0000-0000-0000-0000000000f2' from cw where name = 'Da Boyz' union all select id, '00000000-0000-0000-0000-0000000000f3' from cw where name = 'Rebels';
create function pg_temp.made(n text) returns text language sql as $$ select public.crew_initials(row(null, n, null, now(), now(), null, null)::public.crews) $$;

select is((select count(*)::int from public.crew_levels), 30, '30 Levels');
select is((select max(xp) from public.crew_levels where level <= 8), 2000, 'the first banner colour comes no later than before');
select is((select count(*)::int from public.crew_levels a join public.crew_levels b on b.level = a.level + 1 where b.xp <= a.xp), 0, 'each needs more than the last');
select is((select count(*)::int from public.crew_levels where unlock ~ 'Crew badge$' and unlock !~ 'star'), 9, 'a new badge every 3 Levels after the first');

select is((select public.crew_initials(c) from public.crews c join cw using (id) where cw.name = 'Da Boyz'), 'DB', 'it starts with the first letters of the name');
select is((select public.crew_initials(c) from public.crews c join cw using (id) where cw.name = 'Rebels'), 'RE', 'or the first two of a single word');
select is((select public.initials_problem('KKK')), 'blocked', 'the rude word list applies');
select is((select public.initials_problem('A55')), 'blocked', 'numbers for letters too');
select is((select public.initials_problem('FUK')), 'blocked', 'and short versions');
select is((select public.initials_problem('007')), null, 'numbers alone are fine');
update public.crews set name = 'All Stars South' where name = 'Rebels';
select is((select public.crew_initials(c) from public.crews c where c.name = 'All Stars South'), 'A', 'a clean name with rude first letters keeps just the first');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}';
select is(public.set_crew_initials('ZZ'), 'not_captain', 'only the captain can pick');
select is(public.my_crew_level() ->> 'initials', 'DB', 'everyone in the Crew sees them');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select is(public.set_crew_initials('d4b'), 'saved', 'the captain picks three');
select is(public.my_crew_level() ->> 'initials', 'D4B', 'in capitals');
select is(public.set_crew_initials('TOOL'), 'characters', 'four is too many');
select is(public.set_crew_initials(''), 'characters', 'none is too few');
select is(public.set_crew_initials('TIT'), 'blocked', 'and nothing rude');
reset role;
select is((select public.crew_card(id, null) ->> 'initials' from cw where name = 'Da Boyz'), 'D4B', 'other Crews see them');
update public.crews set name = null where id = (select id from cw where name = 'Da Boyz');
select is((select initials from public.crews where id = (select id from cw where name = 'Da Boyz')), null, 'taking a rude name off takes the initials too');
set local role anon;
select throws_ok($$select public.set_crew_initials('AB')$$, '42501', null, 'signed-out players cannot');
reset role;

select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'f1@example.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'f2@example.test');
select set_config('padelhunt.trusted', 'on', true);
update public.profiles set handle = 'show_off', is_public = true where id = '00000000-0000-0000-0000-0000000000f1';
select set_config('padelhunt.trusted', 'off', true);
insert into public.badges (slug, name, tier) values
  ('sc-one', 'Show One', 'bronze'), ('sc-two', 'Show Two', 'gold'), ('sc-three', 'Show Three', 'silver');
insert into public.user_badges (user_id, badge_id)
select '00000000-0000-0000-0000-0000000000f1', id from public.badges where slug in ('sc-one', 'sc-two');

-- Before picking, the best tier shows first.
select is((public.public_profile('show_off') -> 'showcase' -> 0 ->> 'slug'), 'sc-two',
          'with no picks the showcase leads with the best tier');

set local role anon;
select throws_ok($$ select * from public.profile_showcase $$, '42501', null, 'visitors cannot read the showcase table');
select throws_ok($$ select public.set_showcase('{1}') $$, '42501', null, 'visitors cannot set a showcase');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated","aal":"aal1"}';
select is(public.set_showcase(array[(select id from public.badges where slug = 'sc-one'),
                                    (select id from public.badges where slug = 'sc-three'),
                                    (select id from public.badges where slug = 'sc-one'),
                                    (select id from public.badges where slug = 'sc-two')]), 2,
          'only earned badges are kept, each once');
select is((select array_agg(b.slug order by s.slot) from public.profile_showcase s join public.badges b on b.id = s.badge_id),
          array['sc-one', 'sc-two'], 'picks keep their order');
select is((public.my_showcase() -> 0 ->> 'slug'), 'sc-one', 'the player sees their own picks');
select throws_ok($$ insert into public.profile_showcase (user_id, slot, badge_id)
                    values (auth.uid(), 3, (select id from public.badges where slug = 'sc-three')) $$,
                 '42501', null, 'players cannot write the table directly');
select throws_ok($$ select public.showcase_for('00000000-0000-0000-0000-0000000000f2') $$, '42501', null,
                 'players cannot read another player''s showcase by id');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated","aal":"aal1"}';
select is((select count(*) from public.profile_showcase), 0::bigint, 'other players cannot read someone''s picks');

reset role;
select is((public.public_profile('show_off') -> 'showcase' -> 1 ->> 'slug'), 'sc-two',
          'the public profile shows the picks in order');

select * from finish();
rollback;

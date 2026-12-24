begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

-- a1 = admin, a2 = editor, a3 = the influencer, a4 = another player.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@ex.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'editor@ex.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'star@ex.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'fan@ex.test');
insert into public.staff_roles (user_id, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin'), ('00000000-0000-0000-0000-0000000000a2', 'editor');
update public.profiles set handle = 'thestar', is_public = true where id = '00000000-0000-0000-0000-0000000000a3';
insert into public.pro_memberships (user_id, source, period, status, expires_at)
values ('00000000-0000-0000-0000-0000000000a4', 'staff', 'month', 'active', now() + interval '20 days');

create function pg_temp.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.item(s text) returns bigint language sql security definer as $$ select id from public.items where slug = s $$;
create function pg_temp.bundle(c text) returns bigint language sql security definer as $$ select id from public.item_bundles where code = c $$;
create function pg_temp.look(body text, hair text, top text default 'top-classic-tee') returns jsonb language sql as $$
  select public.save_look(jsonb_build_object('body', pg_temp.item(body), 'skin', 'brown', 'hair_colour', 'black', 'eye_colour', 'blue',
    'worn', jsonb_build_object('hair', pg_temp.item(hair), 'top', pg_temp.item(top), 'bottoms', pg_temp.item('bottoms-court-shorts'))));
$$;

-- Editors make bundles and their items
select pg_temp.as_user('a2');
select lives_ok($$ insert into public.item_bundles (code, name) values ('STAR-01', 'The Star') $$, 'an editor makes a bundle with a code');
select lives_ok($$ insert into public.item_bundles (name) values ('No Code') $$, 'or without one');
select matches((select code from public.item_bundles where name = 'No Code'), '^EX-[0-9A-F]{5}$', 'which gets a code of its own');
select throws_ok($$ insert into public.item_bundles (code, name) values ('STAR-01', 'Copy') $$, '23505', null, 'codes are unique');
select throws_ok($$ insert into public.item_bundles (code, name) values ('star 2', 'Bad') $$, '23514', null, 'and tidy');
select throws_ok($$ update public.item_bundles set owner_id = auth.uid() $$, '42501', null, 'an editor can''t set the owner directly');
insert into public.items (slug, name, slot, head, gender, source, bundle_id, active) values
  ('head-star', 'Star Head', 'body', 'star', 'male', 'exclusive', pg_temp.bundle('STAR-01'), true),
  ('hair-star', 'Star Hair', 'hair', null, 'male', 'exclusive', pg_temp.bundle('STAR-01'), true),
  ('top-star', 'Star Top', 'top', null, null, 'prize', pg_temp.bundle('STAR-01'), true);
insert into public.item_art (item_id, layer, path) values (pg_temp.item('head-star'), 'body', 'head-star/body-1');
select throws_ok($$ insert into public.items (slug, name, slot, source) values ('top-loose', 'Loose', 'top', 'exclusive') $$,
  '23514', null, 'an exclusive item needs a bundle');
select throws_ok($$ insert into public.items (slug, name, slot, source, bundle_id) values ('top-free', 'Free', 'top', 'starter', pg_temp.bundle('STAR-01')) $$,
  '23514', null, 'a starter item can''t be in one');
select throws_ok($$ select public.staff_give_bundle(pg_temp.bundle('STAR-01'), '00000000-0000-0000-0000-0000000000a3') $$,
  '42501', null, 'an editor can''t give a bundle');
reset role;

-- Nobody else sees them
set local role anon;
select set_config('request.jwt.claims', '', true);
select is((select count(*)::int from public.items where source = 'exclusive'), 0, 'visitors can''t see exclusive items');
select ok((select count(*) from public.items) > 50, 'but still see the rest');
select ok(not public.character_art()::text like '%head-star%', 'or their art');
select throws_ok($$ select * from public.item_bundles $$, '42501', null, 'or the bundles');
reset role;
select pg_temp.as_user('a4');
select is((select count(*)::int from public.items where source = 'exclusive'), 0, 'nor can other players');
select ok(not public.character_art()::text like '%head-star%', 'or the art');
select is((select count(*)::int from public.item_bundles), 0, 'or the bundles');
select ok(not public.shop_state()::text like '%Star%', 'the Shop doesn''t list them');
select is(public.buy_item(pg_temp.item('hair-star')) ->> 'result', 'unavailable', 'they can''t be bought');
select throws_ok($$ select pg_temp.look('head-star', 'hair-middle-part') $$, '22023', 'Pick a head', 'or worn by guessing the number');
select throws_ok($$ select public.staff_give_bundle(pg_temp.bundle('STAR-01'), auth.uid()) $$, '42501', null, 'players can''t give themselves a bundle');
select throws_ok($$ select public.staff_take_bundle(pg_temp.bundle('STAR-01')) $$, '42501', null, 'or take one away');
reset role;

-- Giving
select pg_temp.as_user('a1');
select throws_ok(format('select public.staff_give_bundle(%s, %L)', (select id from public.item_bundles where name = 'No Code'), '00000000-0000-0000-0000-0000000000a3'),
  'P0001', 'Add an item to this bundle first', 'an empty bundle can''t be given');
select is(public.staff_give_bundle(pg_temp.bundle('STAR-01'), '00000000-0000-0000-0000-0000000000a3'), 3, 'an admin gives all three items');
select throws_ok($$ select public.staff_give_bundle(pg_temp.bundle('STAR-01'), '00000000-0000-0000-0000-0000000000a4') $$,
  'P0001', 'This bundle already belongs to @thestar. Take it back first.', 'a bundle has one owner');
insert into public.items (slug, name, slot, source, bundle_id, active) values ('glasses-star', 'Star Shades', 'glasses', 'exclusive', pg_temp.bundle('STAR-01'), true);
reset role;
select pg_temp.as_user('a3');
select is((select count(*)::int from public.items where source = 'exclusive'), 3, 'the owner sees them, and one added later');
select ok(public.character_art()::text like '%head-star%', 'and the art');
select lives_ok($$ select pg_temp.look('head-star', 'hair-star', 'top-star') $$, 'and wears them');
select lives_ok($$ select public.set_look_pictures('00000000-0000-0000-0000-0000000000a3/full.png', '00000000-0000-0000-0000-0000000000a3/head.png') $$, 'with pictures');
reset role;
select pg_temp.as_user('a4');
select is((select count(*)::int from public.items where source = 'exclusive'), 0, 'other players still don''t see them');
reset role;

-- Prizes: signature kit can be won, exclusive items never
update public.quests set prize_item_id = pg_temp.item('top-star') where id = (select min(id) from public.quests);
update public.quests set prize_item_id = pg_temp.item('hair-star') where id = (select max(id) from public.quests);
insert into public.quest_progress (user_id, quest_id, progress, completed_at)
select '00000000-0000-0000-0000-0000000000a4', q, 1, now() from (select min(id) from public.quests union select max(id) from public.quests) x (q)
on conflict (user_id, quest_id) do update set completed_at = now();
select public.grant_prize_items('00000000-0000-0000-0000-0000000000a4');
select ok(exists (select 1 from public.player_items where user_id = '00000000-0000-0000-0000-0000000000a4' and item_id = pg_temp.item('top-star')), 'a fan wins the signature top');
select ok(not exists (select 1 from public.player_items where user_id = '00000000-0000-0000-0000-0000000000a4' and item_id = pg_temp.item('hair-star')), 'but never an exclusive item');

-- Taking back
select pg_temp.as_user('a1');
select lives_ok($$ select public.staff_take_bundle(pg_temp.bundle('STAR-01')) $$, 'an admin takes the bundle back');
reset role;
select is((select count(*)::int from public.player_items where user_id = '00000000-0000-0000-0000-0000000000a3'), 0, 'the player has none of it');
select ok(exists (select 1 from public.player_items where user_id = '00000000-0000-0000-0000-0000000000a4' and item_id = pg_temp.item('top-star')), 'the fan keeps the top they won');
select is((select b.source || ' ' || b.gender from public.player_looks l join public.items b on b.id = l.body_item_id
           where l.user_id = '00000000-0000-0000-0000-0000000000a3'), 'starter male', 'their hunter goes back to a starter head');
select ok((select bool_and(i.source = 'starter') and count(*) filter (where i.slot in ('hair', 'top', 'bottoms')) = 3
           from public.player_looks l, jsonb_each_text(l.worn) w join public.items i on i.id = w.value::bigint
           where l.user_id = '00000000-0000-0000-0000-0000000000a3'), 'and starter clothes');
select is((select avatar_path from public.profiles where id = '00000000-0000-0000-0000-0000000000a3'), null, 'and the old picture is gone');
select is((select owner_id from public.item_bundles where code = 'STAR-01'), null, 'the bundle is free to give again');
select ok(exists (select 1 from public.audit_log where table_name = 'item_bundles' and new_data ->> 'owner_id' = '00000000-0000-0000-0000-0000000000a3'),
  'and the history shows who had it');
select * from finish();
rollback;

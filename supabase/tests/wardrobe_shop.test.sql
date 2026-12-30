begin;
create extension if not exists pgtap with schema extensions;
select plan(63);

-- e1 = free player, e2 = Pro player, e3 = another free player, a stranger to both.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'free@shop.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'pro@shop.test'),
  ('00000000-0000-0000-0000-0000000000e3', 'other@shop.test');
update public.profiles set handle = 'shopfree', is_public = false where id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set handle = 'shoppro', is_public = true where id = '00000000-0000-0000-0000-0000000000e2';
insert into public.pro_memberships (user_id, source, period, status, expires_at)
values ('00000000-0000-0000-0000-0000000000e2', 'staff', 'month', 'active', now() + interval '20 days');
-- Both start with 400 coins.
insert into public.coin_events (user_id, amount, reason)
select u, 400, 'adjustment' from unnest(array['00000000-0000-0000-0000-0000000000e1',
                                              '00000000-0000-0000-0000-0000000000e2']::uuid[]) u;
select public.sync_player_progress('00000000-0000-0000-0000-0000000000e1');
select public.sync_player_progress('00000000-0000-0000-0000-0000000000e2');

create function pg_temp.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.item(s text) returns bigint language sql as $$ select id from public.items where slug = s $$;

-- Catalogue and private data
set local role anon;
select ok((select count(*) from public.items where source = 'starter') >= 20, 'anyone can read the starter kit');
select ok((select count(*) from public.character_colours where kind = 'skin') = 4, 'and the four skins');
select throws_ok($$ select * from public.player_items $$, '42501', null, 'anon cannot read who owns what');
select throws_ok($$ select * from public.player_looks $$, '42501', null, 'or anyone''s look');
select throws_ok($$ select * from public.wishlist $$, '42501', null, 'or wishlists');
reset role;

-- The Shop is open to every player
select pg_temp.as_user('e3');
select is((public.shop_state() ->> 'can_shop')::boolean, true, 'any player can shop');
select is(public.buy_item(pg_temp.item('glasses-sport-shades')) ->> 'result', 'not_enough_coins', 'but only with enough coins');
reset role;
insert into public.coin_events (user_id, amount, reason) values ('00000000-0000-0000-0000-0000000000e3', 400, 'adjustment');
select public.sync_player_progress('00000000-0000-0000-0000-0000000000e3');
select pg_temp.as_user('e3');
select is(public.buy_item(pg_temp.item('glasses-sport-shades')) ->> 'result', 'bought', 'a free player buys with coins');
select is((select coins from public.player_progress), 100, 'and the coins come off');
select lives_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('head-average-male'), 'skin', 'brown', 'hair_colour', 'black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('glasses', pg_temp.item('glasses-sport-shades'), 'top', pg_temp.item('top-classic-tee'),
  'bottoms', pg_temp.item('bottoms-court-shorts')))) $$, 'and a free player can wear it');
reset role;

-- With the setting on, it is Pro only again
update public.settings set value = 'true' where key = 'shop.pro_only';
select pg_temp.as_user('e1');
select is((public.shop_state() ->> 'can_shop')::boolean, false, 'a free player cannot shop');
select ok(jsonb_array_length(public.shop_state() -> 'items') >= 4, 'but can see what is for sale');
select ok(jsonb_array_length(public.shop_state() -> 'products') = 8, 'and the coin products');
select is(public.buy_item(pg_temp.item('glasses-sport-shades')) ->> 'result', 'not_pro', 'buying needs Hunter Pro');
select throws_ok($$ insert into public.player_items (user_id, item_id, how)
  values ('00000000-0000-0000-0000-0000000000e1', 1, 'bought') $$, '42501', null, 'players cannot give themselves items');
reset role;

select pg_temp.as_user('e2');
select is((public.shop_state() ->> 'can_shop')::boolean, true, 'a Pro player can shop');
select is(public.buy_item(pg_temp.item('glasses-sport-shades')) ->> 'result', 'bought', 'and buys the shades');
select is((select coins from public.player_progress), 100, '300 coins come off');
select is(public.buy_item(pg_temp.item('glasses-sport-shades')) ->> 'result', 'already_owned', 'buying twice is refused');
select is(public.buy_item(pg_temp.item('top-night-jersey')) ->> 'result', 'not_enough_coins', 'too few coins is refused');
select is(public.buy_item(pg_temp.item('top-classic-tee')) ->> 'result', 'unavailable', 'starter items are not for sale');
select is((select count(*)::int from public.coin_events where reason = 'spend'), 1, 'the spend is in their coin history');

-- Looks
select lives_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('head-average-male'), 'skin', 'brown', 'hair_colour', 'black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('glasses', pg_temp.item('glasses-sport-shades'), 'top', pg_temp.item('top-classic-tee'),
  'bottoms', pg_temp.item('bottoms-court-shorts')))) $$,
  'a look with owned items saves');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('head-average-male'), 'skin', 'brown', 'hair_colour', 'black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('top', pg_temp.item('top-classic-tee')))) $$, '22023', 'Pick a top and bottoms',
  'a look always has a top and bottoms on');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('head-average-female'), 'skin', 'brown', 'hair_colour', 'black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('top', pg_temp.item('top-classic-tee'), 'bottoms', pg_temp.item('bottoms-court-shorts'),
  'beard', pg_temp.item('beard-short')))) $$, '22023', 'That item doesn''t fit this body',
  'male-only items come off a female body');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('head-average-male'), 'skin', 'brown', 'hair_colour', 'black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('top', pg_temp.item('top-night-jersey')))) $$, '42501', null, 'items you don''t own are refused');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('head-average-male'), 'skin', 'brown', 'hair_colour', 'black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('glasses', pg_temp.item('top-classic-tee')))) $$, '22023', null, 'items in the wrong slot are refused');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('head-average-male'), 'skin', 'green', 'hair_colour', 'black', 'eye_colour', 'blue')) $$,
  '22023', null, 'colours not on the list are refused');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('head-average-male'), 'skin', 'brown', 'hair_colour', 'black', 'eye_colour', 'light-blue')) $$,
  '22023', 'Pick a colour from the list', 'light blue eyes are retired');
select results_eq($$ select code from public.character_colours where kind = 'eye' and active order by sort $$,
  $$ values ('dark-brown'), ('green'), ('blue') $$, 'eyes come in brown, green and blue');
select throws_ok($$ select public.set_look_pictures('00000000-0000-0000-0000-0000000000e1/a.png', '00000000-0000-0000-0000-0000000000e1/b.png') $$,
  '42501', null, 'pictures must be in your own folder');
select lives_ok($$ select public.set_look_pictures('00000000-0000-0000-0000-0000000000e2/full.png', '00000000-0000-0000-0000-0000000000e2/head.png') $$,
  'your own pictures save');
select lives_ok($$ insert into public.wishlist (user_id, item_id) values ('00000000-0000-0000-0000-0000000000e2', pg_temp.item('top-night-jersey')) $$,
  'you can wishlist an item');
select throws_ok($$ insert into public.wishlist (user_id, item_id) values ('00000000-0000-0000-0000-0000000000e1', pg_temp.item('top-night-jersey')) $$,
  '42501', null, 'but not for someone else');
reset role;

-- Heads are shown for public players, not private ones
select pg_temp.as_user('e3');
select is((select count(*)::int from public.player_heads(array['shoppro', 'shopfree'])), 1, 'a stranger sees the public player''s head only');
reset role;

-- Coin packs from the store (the webhook runs with no player signed in)
select set_config('request.jwt.claims', '', true);
select is(public.apply_pro_event(jsonb_build_object('id', 'ev-coins-1', 'type', 'NON_RENEWING_PURCHASE',
  'product_id', 'ph_coins_1000', 'app_user_id', '00000000-0000-0000-0000-0000000000e1')) ->> 'result', 'coins_added',
  'a coin pack adds coins');
select is(public.apply_pro_event(jsonb_build_object('id', 'ev-coins-1', 'type', 'NON_RENEWING_PURCHASE',
  'product_id', 'ph_coins_1000', 'app_user_id', '00000000-0000-0000-0000-0000000000e1')) ->> 'result', 'duplicate',
  'the same store event only counts once');
select is((select coins from public.player_progress where user_id = '00000000-0000-0000-0000-0000000000e1'), 1400,
  'the free player now has 1,400 coins saved');
select is(public.apply_pro_event(jsonb_build_object('id', 'ev-coins-2', 'type', 'CANCELLATION',
  'product_id', 'ph_coins_1000', 'app_user_id', '00000000-0000-0000-0000-0000000000e2')) ->> 'result', 'logged',
  'a coin refund is logged for staff, not treated as a Pro cancellation');

-- Item prizes: Pro players get them, free players don't, even with the Shop open to all
update public.settings set value = 'false' where key = 'shop.pro_only';
update public.quests set prize_item_id = pg_temp.item('top-night-jersey') where id = (select min(id) from public.quests);
insert into public.quest_progress (user_id, quest_id, progress, completed_at)
select u, (select min(id) from public.quests), 1, now()
from unnest(array['00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2']::uuid[]) u
on conflict (user_id, quest_id) do update set completed_at = now();
select public.sync_player_progress('00000000-0000-0000-0000-0000000000e1');
select public.sync_player_progress('00000000-0000-0000-0000-0000000000e2');
select ok(not exists (select 1 from public.player_items where user_id = '00000000-0000-0000-0000-0000000000e1' and how = 'prize'),
  'a free player does not get the quest''s item prize');
select ok(exists (select 1 from public.player_items where user_id = '00000000-0000-0000-0000-0000000000e2'
  and item_id = pg_temp.item('top-night-jersey') and how = 'prize'), 'a Pro player does');

-- Gender from account set-up is private
select pg_temp.as_user('e1');
insert into public.player_details (user_id, gender) values ('00000000-0000-0000-0000-0000000000e1', 'female');
select pg_temp.as_user('e2');
select is((select count(*)::int from public.player_details), 0, 'other players can''t see your gender');
reset role;
set local role anon;
select throws_ok($$ select * from public.player_details $$, '42501', null, 'anon can''t read gender');
reset role;

-- The new characters (23 Dec)
select pg_temp.as_user('e2');
create function pg_temp.look(body text, worn jsonb, face text default 'sad') returns jsonb language sql as $$
  select public.save_look(jsonb_build_object('body', pg_temp.item(body), 'skin', 'brown', 'hair_colour', 'black', 'eye_colour', 'blue',
    'expression', face, 'worn', jsonb_build_object('top', pg_temp.item('top-classic-tee'), 'bottoms', pg_temp.item('bottoms-court-shorts')) || worn));
$$;
select is((pg_temp.look('head-oval-male', '{}') -> 'worn' ->> 'racket')::bigint, pg_temp.item('racket-starter'),
  'a look without a racket gets the starter, because the hand is drawn holding one');
select is((select expression from public.player_looks), 'sad', 'a face on the list is kept');
select is(pg_temp.look('head-oval-female', jsonb_build_object('hair', pg_temp.item('hair-sports-hijab-black'),
  'headwear', pg_temp.item('headwear-beanie-black'))) -> 'worn' -> 'headwear', null, 'no hat goes over a hijab');
select isnt(pg_temp.look('head-oval-female', jsonb_build_object('hair', pg_temp.item('hair-pixie'),
  'headwear', pg_temp.item('headwear-beanie-black')), 'celebrating') -> 'worn' -> 'headwear', null, 'but it does over other hair');
select is((select expression from public.player_looks), 'neutral', 'a face that no longer exists turns neutral');
select throws_ok($$ select pg_temp.look('head-round-male', jsonb_build_object('bottoms', pg_temp.item('bottoms-tennis-skirt-white'))) $$,
  '22023', 'That item doesn''t fit this body', 'women''s clothes don''t go on men');
select throws_ok($$ select pg_temp.look('head-round-male', jsonb_build_object('top', pg_temp.item('top-long-sleeve-black'))) $$,
  '22023', 'That item doesn''t fit this body', 'and nor does the women''s long-sleeved top');
reset role;
set local role anon;
select is(jsonb_array_length(public.character_art()), 904, 'anyone can load all the art in one go');
select throws_ok($$ select * from public.character_backup_looks $$, '42501', null, 'the old looks are private');
select throws_ok($$ insert into public.item_art (layer, path) values ('top', 'x/y') $$, '42501', null, 'players can''t add art');
reset role;
select pg_temp.as_user('e2');
select throws_ok($$ select * from public.character_backup_items $$, '42501', null, 'to signed-in players too');
reset role;
select ok((select bool_and(relrowsecurity) from pg_class where relname like 'character\_backup\_%' and relkind = 'r'), 'every backup table has row level security');
select is((select count(*)::int from public.items i where i.active and not exists (select 1 from public.item_art a where a.item_id = i.id)), 0,
  'every live item has art');
select is((select count(*)::int from public.items i cross join (values ('female'), ('male')) as g (gender)
           where i.active and (i.gender is null or i.gender = g.gender)
             and not exists (select 1 from public.item_art a where a.item_id = i.id and a.gender in ('any', g.gender))), 0,
  'for each gender it fits');
select is((select count(*)::int from public.items where slot = 'body' and active), 10, 'there are five heads for each gender');
select is((select count(*)::int from public.items where slot = 'body' and active and name !~ '^Head [1-5] \((female|male)\)$')
        + (select count(*)::int from public.character_colours where kind = 'skin' and active and name !~ '^Skin [1-4]$'), 0,
  'no head or skin is described');
select is((select count(*)::int from public.starter_looks l where exists (
             select 1 from jsonb_each_text(l.look -> 'worn') w join public.items i on i.id = w.value::bigint
             where not i.active or i.source <> 'starter')), 0, 'starter looks use only free, live items');
select is((select array_agg(distinct i.hat_type order by i.hat_type) from public.items i where i.slot = 'headwear' and i.active),
  array['beanie', 'brim', 'cap'], 'every hat says which hair goes under it');
select is((select count(*)::int from public.level_items where level = 9), 2, 'level 9 gives the whole shell suit');
select is((select count(*)::int from public.level_items where level = 11), 0, 'level 11 is left empty for now');
select * from finish();
rollback;

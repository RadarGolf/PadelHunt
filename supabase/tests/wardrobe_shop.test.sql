begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

-- e1 = free player, e2 = Pro player, e3 = a stranger.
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
select ok((select count(*) from public.character_colours where kind = 'skin') = 10, 'and the ten skin tones');
select throws_ok($$ select * from public.player_items $$, '42501', null, 'anon cannot read who owns what');
select throws_ok($$ select * from public.player_looks $$, '42501', null, 'or anyone''s look');
select throws_ok($$ select * from public.wishlist $$, '42501', null, 'or wishlists');
reset role;

-- Shop is Pro only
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
  'body', pg_temp.item('body-athletic-male'), 'skin', 'caramel', 'hair_colour', 'jet-black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('glasses', pg_temp.item('glasses-sport-shades'), 'top', pg_temp.item('top-classic-tee'),
  'bottoms', pg_temp.item('bottoms-court-shorts')))) $$,
  'a look with owned items saves');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('body-athletic-male'), 'skin', 'caramel', 'hair_colour', 'jet-black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('top', pg_temp.item('top-classic-tee')))) $$, '22023', 'Pick a top and bottoms',
  'a look always has a top and bottoms on');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('body-athletic-female'), 'skin', 'caramel', 'hair_colour', 'jet-black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('top', pg_temp.item('top-classic-tee'), 'bottoms', pg_temp.item('bottoms-court-shorts'),
  'beard', pg_temp.item('beard-stubble')))) $$, '22023', 'That item doesn''t fit this body',
  'male-only items come off a female body');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('body-athletic-male'), 'skin', 'caramel', 'hair_colour', 'jet-black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('top', pg_temp.item('top-night-jersey')))) $$, '42501', null, 'items you don''t own are refused');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('body-athletic-male'), 'skin', 'caramel', 'hair_colour', 'jet-black', 'eye_colour', 'blue',
  'worn', jsonb_build_object('glasses', pg_temp.item('top-classic-tee')))) $$, '22023', null, 'items in the wrong slot are refused');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('body-athletic-male'), 'skin', 'green', 'hair_colour', 'jet-black', 'eye_colour', 'blue')) $$,
  '22023', null, 'colours not on the list are refused');
select throws_ok($$ select public.save_look(jsonb_build_object(
  'body', pg_temp.item('body-athletic-male'), 'skin', 'caramel', 'hair_colour', 'jet-black', 'eye_colour', 'light-blue')) $$,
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

-- Item prizes: Pro players get them, free players don't (yet)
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

-- The Flora kit (19 Dec): art for every body an item fits, 5 o'clock = stubble at 40%, levels can give several items
select is((select count(*)::int from public.items i
           cross join (values ('athletic', 'female'), ('broad', 'female'), ('athletic', 'male'), ('broad', 'male')) as b (build, gender)
           where i.active and i.slot <> 'body' and (i.gender is null or i.gender = b.gender)
             and not exists (select 1 from public.item_art a where a.item_id = i.id
                              and a.build in ('any', b.build) and a.gender in ('any', b.gender))), 0,
  'every live item has art for each body it fits');
select ok((select bool_and(abs(opacity - 0.4) < 0.001) from public.item_art where item_id = pg_temp.item('beard-5-oclock')),
  'the 5 o''clock shadow is drawn at 40%');
select is((select count(*)::int from public.item_art where item_id = pg_temp.item('top-classic-tee') and layer = 'top'), 4,
  'a unisex top has a file for each of the four bodies');
select is((select count(*)::int from public.level_items where level = 9), 2, 'level 9 gives the whole shell suit');
select is((select count(*)::int from public.level_items where level = 11), 0, 'level 11 is left empty for now');
select is((select count(*)::int from public.item_art where layer = 'nose' and part in ('fill', 'flat')), 0,
  'noses carry no skin of their own, so no edge shows on the face');

select * from finish();
rollback;

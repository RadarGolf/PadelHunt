begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b1', 'sb1@test.local');
insert into public.shop_brands (slug, name, headline, colour, active, sort) values
  ('volley-supply', 'Volley Supply', 'The Tidal drop', '#1f8f8a', true, 1),
  ('empty-shelf', 'Empty Shelf', null, '#335577', true, 2),
  ('not-yet', 'Not Yet', null, '#335577', false, 3);
update public.items set brand = ' volley supply ' where slug = 'headwear-black-cap';
update public.items set brand = 'Not Yet' where slug = 'wrist-sweatband';

select has_table('public', 'shop_brands', 'brand stores are data');
select ok((select relrowsecurity from pg_class where oid = 'public.shop_brands'::regclass), 'row level security is on');
select throws_ok($$insert into public.shop_brands (slug, name, colour) values ('bad', 'Bad', 'teal')$$, '23514', null, 'the colour must be a hex code');
select throws_ok($$insert into public.shop_brands (slug, name, colour) values ('volley-2', 'volley supply', '#112233')$$, '23505', null, 'one store per brand name');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(public.shop_state() -> 'brands' -> 0 ->> 'slug', 'volley-supply', 'a live brand with kit on sale has a store');
select is(jsonb_array_length(public.shop_state() -> 'brands'), 1, 'empty and switched-off brands have none');
select ok(jsonb_array_length(public.shop_state() -> 'items') > 0, 'the rest of the Shop is still there');
select is((select count(*)::int from public.shop_brands where slug = 'not-yet'), 0, 'players cannot read a brand before it goes live');
select throws_ok($$insert into public.shop_brands (slug, name, colour) values ('mine', 'Mine', '#112233')$$, '42501', null, 'players cannot add a store');
reset role;
set local role anon;
select throws_ok($$delete from public.shop_brands$$, '42501', null, 'signed-out visitors cannot change stores');

select * from finish();
rollback;

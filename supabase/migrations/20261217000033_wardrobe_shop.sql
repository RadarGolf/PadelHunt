-- Character system and coin Shop (Sam, 17 Dec 2026).
--
--   * Every player has a 2D layered character. Body, skin, face and hair are always free to change.
--   * Items (clothes and kit) come three ways: starter items everyone owns, Shop items bought with coins,
--     and prizes from quests and levels. Prizes are Hunter Pro only, like every other prize.
--   * The Shop is Hunter Pro only. Free players keep earning and saving coins; they spend them once Pro.
--   * Coins can be bought in packs through Apple and Google (RevenueCat). Packs show a discount against
--     the coin value; an item can also be bought on its own for money (a top-up of exactly its price).
--   * Featured carousel, Limited and brand items, and the wishlist are data, set in Admin.
--   * Item art lives in the "wardrobe" bucket, or ships in the app ("app:" paths) for the starter kit.
--     The art seeded here is the Flora stand-in set; the finished art replaces it in Admin.
-- Everything tunable is a setting or a table, never code.

insert into public.settings (key, value, description, is_public) values
  ('shop.enabled', 'true', 'Show the Shop in the app', true),
  ('shop.pro_only', 'true', 'Only Hunter Pro players can buy in the Shop (free players see it greyed out)', true),
  ('shop.pence_per_100_coins', '50', 'What 100 coins are worth in pence (50 = 300 coins for £1.50)', true),
  ('shop.pack_discount_pct', '10', 'Default discount on coin packs against the coin value', true)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Colours a player can pick (skin, hair, eyes). Tinted onto the white fill layers in the app.
-- ---------------------------------------------------------------------------
create table public.character_colours (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('skin', 'hair', 'eye')),
  code text not null check (code ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 2 and 40),
  hex text not null check (hex ~ '^#[0-9A-Fa-f]{6}$'),
  sort integer not null default 0,
  active boolean not null default true,
  unique (kind, code)
);
alter table public.character_colours enable row level security;
create policy character_colours_read on public.character_colours for select using (active or public.has_staff_role());
create policy character_colours_write on public.character_colours for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.character_colours from anon;

-- Sam's confirmed swatches (16 Dec 2026).
insert into public.character_colours (kind, code, name, hex, sort) values
  ('skin', 'porcelain', 'Porcelain', '#FBE3D3', 1), ('skin', 'ivory', 'Ivory', '#F3D0B4', 2),
  ('skin', 'sand', 'Sand', '#E8B992', 3), ('skin', 'honey', 'Honey', '#D9A06F', 4),
  ('skin', 'golden', 'Golden', '#C88A58', 5), ('skin', 'caramel', 'Caramel', '#B47447', 6),
  ('skin', 'bronze', 'Bronze', '#9A5D36', 7), ('skin', 'chestnut', 'Chestnut', '#7E4828', 8),
  ('skin', 'espresso', 'Espresso', '#5E331B', 9), ('skin', 'ebony', 'Ebony', '#432312', 10),
  ('hair', 'jet-black', 'Jet Black', '#1A1A1A', 1), ('hair', 'chestnut-brown', 'Chestnut Brown', '#6E4126', 2),
  ('hair', 'light-brown', 'Light Brown', '#93633E', 3), ('hair', 'dark-blonde', 'Dark Blonde', '#B98F55', 4),
  ('hair', 'platinum-blonde', 'Platinum Blonde', '#E8DFC8', 5), ('hair', 'ginger', 'Ginger', '#B9531E', 6),
  ('hair', 'auburn', 'Auburn', '#8A3324', 7), ('hair', 'silver-grey', 'Silver Grey', '#A7A7A7', 8),
  ('hair', 'electric-blue', 'Electric Blue', '#1F8BFF', 9), ('hair', 'pastel-pink', 'Pastel Pink', '#F7C6D9', 10),
  ('hair', 'electric-green', 'Electric Green', '#39E75F', 11), ('hair', 'bleached-white', 'Bleached White', '#FBFDFF', 12),
  ('eye', 'dark-brown', 'Dark Brown', '#4A2C1A', 1), ('eye', 'green', 'Green', '#4E7D45', 2),
  ('eye', 'blue', 'Blue', '#3F78B5', 3), ('eye', 'light-blue', 'Light Blue', '#8EC5EC', 4)
on conflict (kind, code) do nothing;

-- ---------------------------------------------------------------------------
-- Items
-- ---------------------------------------------------------------------------
create table public.items (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  name text not null check (char_length(name) between 2 and 60),
  description text check (description is null or char_length(description) <= 300),
  -- What the player picks. body carries the build; the others are layers drawn over it.
  slot text not null check (slot in ('body', 'eyes', 'brows', 'nose', 'mouth', 'mark', 'beard', 'hair',
                                     'top', 'bottoms', 'socks', 'shoes', 'headwear', 'glasses', 'wrist', 'racket')),
  build text check (build is null or build in ('athletic', 'broad')),
  -- starter: everyone owns it. shop: bought with coins. prize: from a quest or a level (Pro only).
  source text not null default 'shop' check (source in ('starter', 'shop', 'prize')),
  rarity text not null default 'common' check (rarity in ('common', 'rare', 'epic', 'legendary')),
  price_coins integer check (price_coins is null or price_coins between 1 and 1000000),
  brand text check (brand is null or char_length(brand) between 2 and 60),
  limited boolean not null default false,
  -- Only for items made for one gender: switching a hunter to the other gender takes these off (Sam, 17 Dec).
  -- Bodies always have one. Empty = fits everyone.
  gender text check (gender is null or gender in ('female', 'male')),
  stock integer check (stock is null or stock between 1 and 1000000),   -- limited: how many can be sold
  available_from timestamptz,
  available_until timestamptz,
  active boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((slot = 'body') = (build is not null)),
  check (slot <> 'body' or gender is not null),
  check (source <> 'shop' or price_coins is not null),
  check (available_until is null or available_from is null or available_until > available_from)
);
create index items_slot_idx on public.items (slot, sort);
alter table public.items enable row level security;
create policy items_read on public.items for select using (active or public.has_staff_role());
create policy items_write on public.items for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.items from anon;
create trigger audit_items after insert or update or delete on public.items
  for each row execute function public.write_audit();

/** Can this item be bought right now (in the Shop, in its dates)? Stock is checked when buying. */
create or replace function public.item_on_sale(i public.items)
returns boolean language sql stable set search_path = '' as $$
  select i.active and i.source = 'shop' and i.price_coins is not null
     and (i.available_from is null or i.available_from <= now())
     and (i.available_until is null or i.available_until > now());
$$;
grant execute on function public.item_on_sale(public.items) to anon, authenticated;

-- One art file per item, build, layer, variant and part.
--   layer: where it sits in the 18-layer stack (the app owns the order).
--   variant: an expression for face parts and beards (neutral, happy, ...), or under_hat for hair.
--   part: flat (drawn in colour), or fill (white, tinted in the app) + shade + line.
--   tone: a skin or hair colour code for stand-in art that was coloured ahead (no fill layer yet).
--   path: "app:<name>" ships in the app; anything else is a path in the wardrobe bucket.
create table public.item_art (
  id bigint generated always as identity primary key,
  item_id bigint not null references public.items (id) on delete cascade,
  build text not null default 'any' check (build in ('any', 'athletic', 'broad')),
  layer text not null check (layer in ('hairb', 'body', 'sock', 'shoe', 'btm', 'top', 'nose', 'mark', 'mouth',
                                       'eye', 'brow', 'beard', 'hairf', 'glas', 'head', 'wrist', 'rack', 'hand')),
  variant text not null default '' check (variant ~ '^[a-z_-]{0,30}$'),
  part text not null default 'flat' check (part in ('flat', 'fill', 'shade', 'line')),
  tone text not null default '' check (tone ~ '^[a-z0-9-]{0,40}$'),
  path text not null check (char_length(path) between 3 and 300),
  created_at timestamptz not null default now(),
  unique (item_id, build, layer, variant, part, tone)
);
alter table public.item_art enable row level security;
create policy item_art_read on public.item_art for select
  using (exists (select 1 from public.items i where i.id = item_id and (i.active or public.has_staff_role())));
create policy item_art_write on public.item_art for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.item_art from anon;

-- Bucket for finished art. Public to read (it is shown to everyone), editors upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe', 'wardrobe', true, 5242880, array['image/png', 'image/webp', 'image/svg+xml'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
create policy wardrobe_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'wardrobe' and public.has_staff_role(array['editor']::public.staff_role[]));
create policy wardrobe_update on storage.objects for update to authenticated
  using (bucket_id = 'wardrobe' and public.has_staff_role(array['editor']::public.staff_role[]));
create policy wardrobe_delete on storage.objects for delete to authenticated
  using (bucket_id = 'wardrobe' and public.has_staff_role(array['editor']::public.staff_role[]));

-- Saved character pictures (full body and head), shown on leaderboards, friends and the feed.
-- Players write only inside their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/webp', 'image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Ownership, looks, wishlist
-- ---------------------------------------------------------------------------
create table public.player_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id bigint not null references public.items (id) on delete cascade,
  how text not null check (how in ('bought', 'prize', 'staff')),
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
create index player_items_item_idx on public.player_items (item_id) where how = 'bought';
alter table public.player_items enable row level security;
create policy player_items_read on public.player_items for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
revoke all on public.player_items from anon;
revoke insert, update, delete on public.player_items from authenticated;

create table public.player_looks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  body_item_id bigint not null references public.items (id),
  skin text not null,
  hair_colour text not null,
  eye_colour text not null,
  worn jsonb not null default '{}'::jsonb,       -- { slot: item_id }
  expression text not null default 'neutral' check (expression ~ '^[a-z_-]{1,30}$'),
  avatar_path text,                               -- full body picture in the avatars bucket
  head_path text,                                 -- head picture in the avatars bucket
  updated_at timestamptz not null default now()
);
alter table public.player_looks enable row level security;
create policy player_looks_read on public.player_looks for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
revoke all on public.player_looks from anon;
revoke insert, update, delete on public.player_looks from authenticated;

-- Asked at account set-up (Sam, 17 Dec) so a new hunter starts on that gender's body. Private: owner and staff only.
create table public.player_details (
  user_id uuid primary key references auth.users (id) on delete cascade,
  gender text check (gender is null or gender in ('female', 'male', 'unsaid')),
  updated_at timestamptz not null default now()
);
alter table public.player_details enable row level security;
create policy player_details_read on public.player_details for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
create policy player_details_insert on public.player_details for insert
  with check (user_id = (select auth.uid()));
create policy player_details_update on public.player_details for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.player_details from anon;

create table public.wishlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id bigint not null references public.items (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table public.wishlist enable row level security;
create policy wishlist_read on public.wishlist for select using (user_id = (select auth.uid()));
create policy wishlist_insert on public.wishlist for insert to authenticated with check (user_id = (select auth.uid()));
create policy wishlist_delete on public.wishlist for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.wishlist from anon;

-- Starter looks offered on first run (each built only from starter items).
create table public.starter_looks (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 40),
  look jsonb not null,
  sort integer not null default 0,
  active boolean not null default true
);
alter table public.starter_looks enable row level security;
create policy starter_looks_read on public.starter_looks for select using (active or public.has_staff_role());
create policy starter_looks_write on public.starter_looks for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.starter_looks from anon;

-- ---------------------------------------------------------------------------
-- Shop: featured carousel, coin products, prizes
-- ---------------------------------------------------------------------------
create table public.shop_featured (
  id bigint generated always as identity primary key,
  item_id bigint not null references public.items (id) on delete cascade,
  headline text check (headline is null or char_length(headline) <= 60),
  sort integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
alter table public.shop_featured enable row level security;
create policy shop_featured_read on public.shop_featured for select using (true);
create policy shop_featured_write on public.shop_featured for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.shop_featured from anon;
create trigger audit_shop_featured after insert or update or delete on public.shop_featured
  for each row execute function public.write_audit();

-- Store products that give coins. pack: shown in Coin Packs. item: a top-up of exactly an item's price,
-- used to buy one item for money. The store sets the real price; the admin page shows the coin value.
create table public.coin_products (
  product_id text primary key check (product_id ~ '^[a-z0-9_.]{3,100}$'),
  kind text not null check (kind in ('pack', 'item')),
  coins integer not null check (coins between 1 and 1000000),
  discount_pct integer check (discount_pct is null or discount_pct between 0 and 90),
  label text check (label is null or char_length(label) <= 40),
  active boolean not null default true,
  sort integer not null default 0
);
alter table public.coin_products enable row level security;
create policy coin_products_read on public.coin_products for select using (active or public.has_staff_role());
create policy coin_products_write on public.coin_products for all
  using (public.has_staff_role(array['admin']::public.staff_role[]))
  with check (public.has_staff_role(array['admin']::public.staff_role[]));
revoke insert, update, delete on public.coin_products from anon;
create trigger audit_coin_products after insert or update or delete on public.coin_products
  for each row execute function public.write_audit();

insert into public.coin_products (product_id, kind, coins, discount_pct, label, sort) values
  ('ph_coins_1000', 'pack', 1000, 10, null, 1),
  ('ph_coins_2000', 'pack', 2000, 10, null, 2),
  ('ph_coins_5000', 'pack', 5000, 10, 'Popular', 3),
  ('ph_coins_10000', 'pack', 10000, 10, 'Best value', 4),
  ('ph_item_150', 'item', 150, null, null, 10),
  ('ph_item_300', 'item', 300, null, null, 11),
  ('ph_item_450', 'item', 450, null, null, 12),
  ('ph_item_600', 'item', 600, null, null, 13)
on conflict (product_id) do nothing;

alter table public.quests add column prize_item_id bigint references public.items (id) on delete set null;

-- Not tied to the levels table by key: saving the level table replaces its rows.
create table public.level_items (
  level integer primary key check (level between 2 and 1000),
  item_id bigint not null references public.items (id) on delete cascade
);
alter table public.level_items enable row level security;
create policy level_items_read on public.level_items for select using (true);
create policy level_items_write on public.level_items for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.level_items from anon;

-- Coin ledger: purchases, refunds noted by staff, and Shop spends name the item.
alter table public.coin_events add column item_id bigint references public.items (id) on delete set null;
alter table public.coin_events add column product_id text;
alter table public.coin_events add column store_event text;
create unique index coin_events_store_idx on public.coin_events (store_event) where store_event is not null;
alter table public.coin_events drop constraint coin_events_reason_check;
alter table public.coin_events add constraint coin_events_reason_check
  check (reason in ('level_up', 'quest', 'spend', 'purchase', 'adjustment'));

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

/** Does the player own this item (starter items belong to everyone)? */
create or replace function public.owns_item(player uuid, target_item bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.items i where i.id = target_item and i.source = 'starter' and i.active)
      or exists (select 1 from public.player_items p where p.user_id = player and p.item_id = target_item);
$$;
revoke execute on function public.owns_item(uuid, bigint) from public, anon, authenticated;

/** How many of a limited item are left (null when it has no stock limit). */
create or replace function public.item_stock_left(target_item bigint)
returns integer language sql stable security definer set search_path = '' as $$
  select case when i.stock is null then null
              else greatest(i.stock - (select count(*) from public.player_items p
                                        where p.item_id = i.id and p.how = 'bought'), 0)::int end
  from public.items i where i.id = target_item;
$$;
grant execute on function public.item_stock_left(bigint) to anon, authenticated;

/** Can the player use the Shop? */
create or replace function public.can_shop(player uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.setting_bool('shop.enabled', true)
     and (not public.setting_bool('shop.pro_only', true) or public.is_pro(player));
$$;
revoke execute on function public.can_shop(uuid) from public, anon, authenticated;

/** Buys one Shop item with coins. Returns result: bought, already_owned, not_pro, not_enough_coins, sold_out, unavailable. */
create or replace function public.buy_item(target_item bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it public.items;
  balance integer;
  left_now integer;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into it from public.items where id = target_item for update;
  if not found or not public.item_on_sale(it) then return jsonb_build_object('result', 'unavailable'); end if;
  if not public.can_shop(uid) then return jsonb_build_object('result', 'not_pro'); end if;
  if exists (select 1 from public.player_items where user_id = uid and item_id = it.id) then
    return jsonb_build_object('result', 'already_owned');
  end if;
  left_now := public.item_stock_left(it.id);
  if left_now is not null and left_now <= 0 then return jsonb_build_object('result', 'sold_out'); end if;
  perform public.sync_player_progress(uid);
  select coins into balance from public.player_progress where user_id = uid for update;
  if coalesce(balance, 0) < it.price_coins then
    return jsonb_build_object('result', 'not_enough_coins', 'coins', coalesce(balance, 0), 'price', it.price_coins);
  end if;
  insert into public.player_items (user_id, item_id, how) values (uid, it.id, 'bought');
  insert into public.coin_events (user_id, amount, reason, item_id) values (uid, -it.price_coins, 'spend', it.id);
  update public.player_progress set coins = coins - it.price_coins, updated_at = now() where user_id = uid;
  return jsonb_build_object('result', 'bought', 'coins', balance - it.price_coins);
end $$;
revoke execute on function public.buy_item(bigint) from public, anon;
grant execute on function public.buy_item(bigint) to authenticated;

/**
 * Saves the player's look. Checks every item is theirs and in the right slot, and every colour is offered.
 * look: { body, skin, hair_colour, eye_colour, worn: { slot: item_id }, expression }
 */
create or replace function public.save_look(look jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  body_id bigint;
  worn jsonb := coalesce(look -> 'worn', '{}'::jsonb);
  k text;
  v jsonb;
  clean jsonb := '{}'::jsonb;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  begin
    body_id := (look ->> 'body')::bigint;
  exception when others then
    raise exception 'Pick a body' using errcode = '22023';
  end;
  if not exists (select 1 from public.items where id = body_id and slot = 'body' and active)
     or not public.owns_item(uid, body_id) then
    raise exception 'Pick a body' using errcode = '22023';
  end if;
  if not exists (select 1 from public.character_colours where kind = 'skin' and code = look ->> 'skin' and active)
     or not exists (select 1 from public.character_colours where kind = 'hair' and code = look ->> 'hair_colour' and active)
     or not exists (select 1 from public.character_colours where kind = 'eye' and code = look ->> 'eye_colour' and active) then
    raise exception 'Pick a colour from the list' using errcode = '22023';
  end if;
  if jsonb_typeof(worn) <> 'object' then raise exception 'Bad outfit' using errcode = '22023'; end if;
  for k, v in select * from jsonb_each(worn) loop
    if v is null or jsonb_typeof(v) = 'null' then continue; end if;
    if jsonb_typeof(v) <> 'number' or not exists (
         select 1 from public.items i where i.id = (v #>> '{}')::bigint and i.slot = k and i.active and i.slot <> 'body') then
      raise exception 'That item doesn''t go there' using errcode = '22023';
    end if;
    if not public.owns_item(uid, (v #>> '{}')::bigint) then
      raise exception 'You don''t own that item yet' using errcode = '42501';
    end if;
    clean := clean || jsonb_build_object(k, v);
  end loop;
  -- A hunter is never left in underwear: a top (a sports bra counts) and bottoms are always on.
  if exists (select 1 from jsonb_each_text(clean) w join public.items i on i.id = w.value::bigint
             where i.gender is not null and i.gender <> (select b.gender from public.items b where b.id = body_id)) then
    raise exception 'That item doesn''t fit this body' using errcode = '22023';
  end if;
  if not (clean ? 'top' and clean ? 'bottoms') then
    raise exception 'Pick a top and bottoms' using errcode = '22023';
  end if;
  insert into public.player_looks as pl (user_id, body_item_id, skin, hair_colour, eye_colour, worn, expression, updated_at)
  values (uid, body_id, look ->> 'skin', look ->> 'hair_colour', look ->> 'eye_colour', clean,
          coalesce(nullif(look ->> 'expression', ''), 'neutral'), now())
  on conflict (user_id) do update set body_item_id = excluded.body_item_id, skin = excluded.skin,
    hair_colour = excluded.hair_colour, eye_colour = excluded.eye_colour, worn = excluded.worn,
    expression = excluded.expression, updated_at = now();
  return jsonb_build_object('saved', true, 'worn', clean);
end $$;
revoke execute on function public.save_look(jsonb) from public, anon;
grant execute on function public.save_look(jsonb) to authenticated;

/** After the app uploads the saved pictures into the player's own avatars folder. */
create or replace function public.set_look_pictures(full_path text, head text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if split_part(coalesce(full_path, ''), '/', 1) <> uid::text or split_part(coalesce(head, ''), '/', 1) <> uid::text then
    raise exception 'Pictures must be in your own folder' using errcode = '42501';
  end if;
  update public.player_looks set avatar_path = full_path, head_path = head, updated_at = now() where user_id = uid;
  update public.profiles set avatar_path = head, updated_at = now() where id = uid;
end $$;
revoke execute on function public.set_look_pictures(text, text) from public, anon;
grant execute on function public.set_look_pictures(text, text) to authenticated;

/** Head pictures for a list of handles: yourself, friends and public players only. */
create or replace function public.player_heads(handles text[])
returns table (handle text, head_path text)
language sql stable security definer set search_path = '' as $$
  select p.handle, l.head_path
  from public.profiles p join public.player_looks l on l.user_id = p.id
  where p.handle = any (handles[1:200]) and l.head_path is not null
    and (p.id = auth.uid() or p.is_public or p.id = any (public.friend_ids(auth.uid())));
$$;
revoke execute on function public.player_heads(text[]) from public, anon;
grant execute on function public.player_heads(text[]) to authenticated;

/** Hands a Pro player the item prizes for quests done and levels reached. Free players see them greyed out. */
create or replace function public.grant_prize_items(target_user uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; k integer;
begin
  if not public.is_pro(target_user) then return 0; end if;
  insert into public.player_items (user_id, item_id, how)
  select target_user, q.prize_item_id, 'prize'
    from public.quest_progress qp join public.quests q on q.id = qp.quest_id
   where qp.user_id = target_user and qp.completed_at is not null and q.prize_item_id is not null
  on conflict do nothing;
  get diagnostics k = row_count; n := n + k;
  insert into public.player_items (user_id, item_id, how)
  select target_user, li.item_id, 'prize'
    from public.level_items li join public.player_progress pp on pp.user_id = target_user and li.level <= pp.level
  on conflict do nothing;
  get diagnostics k = row_count; n := n + k;
  return n;
end $$;
revoke execute on function public.grant_prize_items(uuid) from public, anon, authenticated;

-- Every progress sync also hands out item prizes.
alter function public.sync_player_progress(uuid) rename to sync_player_progress_core;
revoke execute on function public.sync_player_progress_core(uuid) from public, anon, authenticated;
create or replace function public.sync_player_progress(target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.sync_player_progress_core(target_user);
  perform public.grant_prize_items(target_user);
end $$;
revoke execute on function public.sync_player_progress(uuid) from public, anon, authenticated;

/**
 * Coins bought in the store (RevenueCat NON_RENEWING_PURCHASE of a coin product). Store refunds are
 * logged for staff, never applied to memberships. Anything else goes to the Hunter Pro handler.
 */
alter function public.apply_pro_event(jsonb) rename to apply_membership_event;
revoke execute on function public.apply_membership_event(jsonb) from public, anon, authenticated;
grant execute on function public.apply_membership_event(jsonb) to service_role;

create or replace function public.apply_pro_event(event jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ev_id text := event ->> 'id';
  kind text := upper(coalesce(event ->> 'type', ''));
  product public.coin_products;
  uid uuid;
begin
  if not (coalesce(auth.role(), '') = 'service_role' or (session_user = 'postgres' and auth.uid() is null)) then
    raise exception 'Only the store webhook can change coins or Hunter Pro' using errcode = '42501';
  end if;
  select * into product from public.coin_products where product_id = event ->> 'product_id';
  if not found then return public.apply_membership_event(event); end if;
  if ev_id is null then raise exception 'Event has no id' using errcode = '22023'; end if;
  begin
    uid := (event ->> 'app_user_id')::uuid;
  exception when others then
    uid := null;
  end;
  if uid is not null and not exists (select 1 from auth.users where id = uid) then uid := null; end if;
  insert into public.pro_events (event_id, user_id, kind, payload) values (ev_id, uid, kind, event)
  on conflict (event_id) do nothing;
  if not found then return jsonb_build_object('result', 'duplicate'); end if;
  if uid is null then return jsonb_build_object('result', 'unknown_player'); end if;
  if kind <> 'NON_RENEWING_PURCHASE' then return jsonb_build_object('result', 'logged', 'type', kind); end if;
  insert into public.coin_events (user_id, amount, reason, product_id, store_event)
  values (uid, product.coins, 'purchase', product.product_id, ev_id)
  on conflict (store_event) where store_event is not null do nothing;
  perform public.sync_player_progress(uid);
  return jsonb_build_object('result', 'coins_added', 'coins', product.coins);
end $$;
revoke execute on function public.apply_pro_event(jsonb) from public, anon, authenticated;
grant execute on function public.apply_pro_event(jsonb) to service_role;

/** Admins add or take away coins by hand (support). */
create or replace function public.staff_adjust_coins(target_user uuid, amount integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare bal integer;
begin
  if not public.is_admin() then raise exception 'Only admins can change coins' using errcode = '42501'; end if;
  if amount = 0 or abs(amount) > 1000000 then raise exception 'Pick an amount' using errcode = '22023'; end if;
  perform public.sync_player_progress(target_user);
  select coins into bal from public.player_progress where user_id = target_user;
  if coalesce(bal, 0) + amount < 0 then raise exception 'That would leave them below 0 coins' using errcode = '22023'; end if;
  insert into public.coin_events (user_id, amount, reason) values (target_user, amount, 'adjustment');
  perform public.sync_player_progress(target_user);
  select coins into bal from public.player_progress where user_id = target_user;
  return bal;
end $$;
revoke execute on function public.staff_adjust_coins(uuid, integer) from public, anon;
grant execute on function public.staff_adjust_coins(uuid, integer) to authenticated;

/** The Shop as one call: live items with stock, the live carousel, coin products and whether you can buy. */
create or replace function public.shop_state()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'can_shop', coalesce(public.can_shop(auth.uid()), false),
    'enabled', public.setting_bool('shop.enabled', true),
    'pence_per_100', public.setting_int('shop.pence_per_100_coins', 50),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', i.id, 'slug', i.slug, 'name', i.name, 'description', i.description, 'slot', i.slot,
        'rarity', i.rarity, 'price', i.price_coins, 'brand', i.brand, 'limited', i.limited,
        'until', i.available_until, 'stock_left', public.item_stock_left(i.id)) order by i.sort, i.id)
      from public.items i where public.item_on_sale(i)), '[]'::jsonb),
    'featured', coalesce((select jsonb_agg(jsonb_build_object('item_id', f.item_id, 'headline', f.headline,
        'ends_at', coalesce(f.ends_at, i.available_until)) order by f.sort, f.id)
      from public.shop_featured f join public.items i on i.id = f.item_id
      where public.item_on_sale(i) and (f.starts_at is null or f.starts_at <= now())
        and (f.ends_at is null or f.ends_at > now())), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object('product_id', c.product_id, 'kind', c.kind,
        'coins', c.coins, 'discount_pct', coalesce(c.discount_pct, case when c.kind = 'pack'
           then public.setting_int('shop.pack_discount_pct', 10) end), 'label', c.label) order by c.sort)
      from public.coin_products c where c.active), '[]'::jsonb)
  );
$$;
grant execute on function public.shop_state() to authenticated;

-- ---------------------------------------------------------------------------
-- Stand-in starter kit and Shop items (Flora layer test, 16 Dec). Art ships in the app ("app:" paths).
-- Replace with the finished art in Admin > Wardrobe; nothing in the app changes.
-- ---------------------------------------------------------------------------
create or replace function public.seed_standin_wardrobe()
returns void language plpgsql security definer set search_path = '' as $$
declare
  tones text[] := array['porcelain', 'ivory', 'sand', 'honey', 'golden', 'caramel', 'bronze', 'chestnut', 'espresso', 'ebony'];
  t text;
  r record;
begin
  insert into public.items (slug, name, slot, build, gender, source, rarity, price_coins, description, active, sort) values
    ('body-athletic-female', 'Athletic Female', 'body', 'athletic', 'female', 'starter', 'common', null, null, true, 1),
    ('body-athletic-male', 'Athletic Male', 'body', 'athletic', 'male', 'starter', 'common', null, null, true, 2),
    ('body-broad-male', 'Broad Male', 'body', 'broad', 'male', 'starter', 'common', null, null, true, 3)
  on conflict (slug) do nothing;
  insert into public.items (slug, name, slot, build, source, rarity, price_coins, description, active, sort) values
    ('eyes-round', 'Round', 'eyes', null, 'starter', 'common', null, null, true, 1),
    ('eyes-almond', 'Almond', 'eyes', null, 'starter', 'common', null, null, true, 2),
    ('brows-soft', 'Soft', 'brows', null, 'starter', 'common', null, null, true, 1),
    ('brows-bold', 'Bold', 'brows', null, 'starter', 'common', null, null, true, 2),
    ('nose-button', 'Button', 'nose', null, 'starter', 'common', null, null, true, 1),
    ('nose-straight', 'Straight', 'nose', null, 'starter', 'common', null, null, true, 2),
    ('mouth-calm', 'Calm', 'mouth', null, 'starter', 'common', null, null, true, 1),
    ('mouth-grin', 'Grin', 'mouth', null, 'starter', 'common', null, null, true, 2),
    ('beard-stubble', 'Stubble', 'beard', null, 'starter', 'common', null, null, true, 1),
    ('beard-short', 'Short Beard', 'beard', null, 'starter', 'common', null, null, true, 2),
    ('hair-buzz-cut', 'Buzz Cut', 'hair', null, 'starter', 'common', null, null, true, 1),
    ('hair-short-crop', 'Short Crop', 'hair', null, 'starter', 'common', null, null, true, 2),
    ('hair-box-braids', 'Box Braids', 'hair', null, 'starter', 'common', null, null, true, 3),
    ('top-classic-tee', 'Classic Tee', 'top', null, 'starter', 'common', null, 'The PadelHunt original in off-white.', true, 1),
    ('bottoms-court-shorts', 'Court Shorts', 'bottoms', null, 'starter', 'common', null, null, true, 1),
    ('socks-crew', 'Crew Socks', 'socks', null, 'starter', 'common', null, null, true, 1),
    ('shoes-court', 'Court Shoes', 'shoes', null, 'starter', 'common', null, null, true, 1),
    ('racket-starter', 'Starter Racket', 'racket', null, 'starter', 'common', null, null, true, 1),
    ('top-night-jersey', 'Night Jersey', 'top', null, 'shop', 'rare', 300, 'Black match jersey with orange sleeve stripes.', true, 10),
    ('glasses-sport-shades', 'Sport Shades', 'glasses', null, 'shop', 'rare', 300, 'Wraparound lenses for low winter sun.', true, 11),
    ('headwear-black-cap', 'Black Cap', 'headwear', null, 'shop', 'common', 150, 'Six-panel cap with the PadelHunt icon.', true, 12),
    ('wrist-sweatband', 'Sweatband', 'wrist', null, 'shop', 'common', 150, 'Black towelling band with the PadelHunt icon.', true, 13)
  on conflict (slug) do nothing;
  -- Gender-only stand-ins; everything else fits every body.
  update public.items set gender = 'male' where slug in ('beard-stubble', 'beard-short') and gender is null;
  update public.items set gender = 'female' where slug = 'hair-box-braids' and gender is null;

  -- Bodies and hands: coloured ahead for each skin tone (no white fill layer yet).
  foreach t in array tones loop
    insert into public.item_art (item_id, build, layer, part, tone, path)
    select i.id, coalesce(i.build, 'any'), x.layer, 'flat', t, 'app:' || x.file || '__' || t
    from public.items i
    join (values ('body-athletic-female', 'body', 'body_female_athletic'), ('body-athletic-female', 'hand', 'hand_grip_athletic'),
                 ('body-athletic-male', 'body', 'body_male_athletic'), ('body-athletic-male', 'hand', 'hand_grip_athletic'),
                 ('body-broad-male', 'body', 'body_male_broad'), ('body-broad-male', 'hand', 'hand_grip_broad'),
                 ('nose-button', 'nose', 'nose_style-1'), ('nose-straight', 'nose', 'nose_style-2')) as x (slug, layer, file)
      on x.slug = i.slug
    on conflict do nothing;
  end loop;
  -- Stand-in clothes are drawn for the athletic build only; they're filed under any body until the broad versions are made.
  for r in select * from (values
      ('eyes-round', 'eye', 'eye_style-1_neutral', 'any'), ('eyes-almond', 'eye', 'eye_style-2_neutral', 'any'),
      ('brows-soft', 'brow', 'brow_style-1_neutral', 'any'), ('brows-bold', 'brow', 'brow_style-2_neutral', 'any'),
      ('mouth-calm', 'mouth', 'mouth_neutral', 'any'), ('mouth-grin', 'mouth', 'mouth_happy', 'any'),
      ('beard-stubble', 'beard', 'beard_stubble', 'any'), ('beard-short', 'beard', 'beard_short-beard', 'any'),
      ('hair-buzz-cut', 'hairf', 'hairf_buzz-cut', 'any'), ('hair-short-crop', 'hairf', 'hairf_short-crop', 'any'),
      ('hair-box-braids', 'hairf', 'hairf_box-braids', 'any'), ('hair-box-braids', 'hairb', 'hairb_box-braids_athletic', 'any'),
      ('top-classic-tee', 'top', 'top_classic-tee_off-white_athletic', 'any'),
      ('top-night-jersey', 'top', 'top_jersey_black_athletic', 'any'),
      ('bottoms-court-shorts', 'btm', 'btm_shorts_black_athletic', 'any'),
      ('socks-crew', 'sock', 'sock_crew_white_athletic', 'any'),
      ('shoes-court', 'shoe', 'shoe_court_white_athletic', 'any'),
      ('racket-starter', 'rack', 'rack_starter', 'any'),
      ('glasses-sport-shades', 'glas', 'glas_sport-shades_orange', 'any'),
      ('headwear-black-cap', 'head', 'head_cap_black', 'any'),
      ('wrist-sweatband', 'wrist', 'wrist_band_athletic', 'any')) as v (slug, layer, file, build) loop
    insert into public.item_art (item_id, build, layer, part, path)
    select i.id, r.build, r.layer, 'flat', 'app:' || r.file from public.items i where i.slug = r.slug
    on conflict do nothing;
  end loop;

  insert into public.starter_looks (name, look, sort)
  select x.name, jsonb_build_object(
           'body', (select id from public.items where slug = x.body), 'skin', x.skin, 'hair_colour', 'jet-black',
           'eye_colour', 'dark-brown',
           'worn', (select jsonb_object_agg(i.slot, i.id) from public.items i where i.slug = any (x.wear))), x.sort
  from (values
    ('Classic', 'body-athletic-female', 'caramel', array['eyes-round', 'brows-soft', 'nose-button', 'mouth-grin', 'hair-box-braids',
       'top-classic-tee', 'bottoms-court-shorts', 'socks-crew', 'shoes-court', 'racket-starter'], 1),
    ('Street', 'body-athletic-male', 'golden', array['eyes-round', 'brows-bold', 'nose-button', 'mouth-grin', 'beard-stubble',
       'hair-buzz-cut', 'top-classic-tee', 'bottoms-court-shorts', 'socks-crew', 'shoes-court', 'racket-starter'], 2),
    ('Club Regular', 'body-athletic-male', 'porcelain', array['eyes-almond', 'brows-soft', 'nose-straight', 'mouth-calm',
       'beard-short', 'hair-short-crop', 'top-classic-tee', 'bottoms-court-shorts', 'socks-crew', 'shoes-court', 'racket-starter'], 3),
    ('Competitor', 'body-athletic-female', 'chestnut', array['eyes-almond', 'brows-soft', 'nose-straight', 'mouth-calm',
       'hair-box-braids', 'top-classic-tee', 'bottoms-court-shorts', 'socks-crew', 'shoes-court', 'racket-starter'], 4)
  ) as x (name, body, skin, wear, sort)
  where not exists (select 1 from public.starter_looks);

  insert into public.shop_featured (item_id, headline, sort)
  select id, 'This Week''s Drop', 1 from public.items where slug = 'glasses-sport-shades'
    and not exists (select 1 from public.shop_featured);
  insert into public.shop_featured (item_id, headline, sort)
  select id, null, 2 from public.items where slug = 'top-night-jersey'
    and (select count(*) from public.shop_featured) < 2;
end $$;
revoke execute on function public.seed_standin_wardrobe() from public, anon, authenticated;
select public.seed_standin_wardrobe();

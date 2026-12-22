-- Design overhaul, part four (Sam, 21 Dec): brands that sell kit for your hunter get their own
-- window at the front of the Shop and their own store page, lit in their colour.
-- Items keep their brand as text; a store shows the items whose brand matches its name.

create table public.shop_brands (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  headline text check (headline is null or char_length(btrim(headline)) between 2 and 40),
  about text check (about is null or char_length(btrim(about)) between 2 and 160),
  colour text not null check (colour ~ '^#[0-9A-Fa-f]{6}$'),
  sort integer not null default 0,
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index shop_brands_name on public.shop_brands (lower(btrim(name)));
alter table public.shop_brands enable row level security;
create policy shop_brands_read on public.shop_brands for select using (active or public.has_staff_role());
create policy shop_brands_write on public.shop_brands for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke insert, update, delete on public.shop_brands from anon;

-- Same as before, plus 'brands': the live stores that have something on sale.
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
    'brands', coalesce((select jsonb_agg(jsonb_build_object('slug', b.slug, 'name', b.name,
        'headline', b.headline, 'about', b.about, 'colour', b.colour) order by b.sort, b.id)
      from public.shop_brands b
      where b.active and exists (select 1 from public.items i
        where lower(btrim(i.brand)) = lower(btrim(b.name)) and public.item_on_sale(i))), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object('product_id', c.product_id, 'kind', c.kind,
        'coins', c.coins, 'discount_pct', coalesce(c.discount_pct, case when c.kind = 'pack'
           then public.setting_int('shop.pack_discount_pct', 10) end), 'label', c.label) order by c.sort)
      from public.coin_products c where c.active), '[]'::jsonb)
  );
$$;

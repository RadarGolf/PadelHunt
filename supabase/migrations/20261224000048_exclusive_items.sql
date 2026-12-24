-- Exclusive items (Sam, 24 Dec 2026): a head, hair or kit made for one influencer.
--
--   * Exclusive items sit in a bundle. Each bundle has a unique code staff use to find it.
--   * An admin gives a whole bundle to one player. It belongs to one account at a time.
--   * Nobody else can see an exclusive item, in the Shop, the studio or through the API. Staff can.
--   * A bundle can also hold prize items (signature kit fans win from a quest), so the owner gets those too.
--   * Items added to a bundle later go to its owner on their own.

create table public.item_bundles (
  id bigint generated always as identity primary key,
  code text not null unique default 'EX-' || upper(substr(md5(gen_random_uuid()::text), 1, 5))
    check (code ~ '^[A-Z0-9][A-Z0-9-]{2,19}$'),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  owner_id uuid references auth.users (id) on delete set null,
  given_at timestamptz,
  created_at timestamptz not null default now()
);
create index item_bundles_owner_idx on public.item_bundles (owner_id);
alter table public.item_bundles enable row level security;
create policy item_bundles_read on public.item_bundles for select using (public.has_staff_role());
create policy item_bundles_insert on public.item_bundles for insert
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
create policy item_bundles_update on public.item_bundles for update
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
-- The owner only changes through the two admin functions below.
revoke all on public.item_bundles from anon, authenticated;
grant select on public.item_bundles to authenticated;
grant insert (code, name), update (code, name) on public.item_bundles to authenticated;
create trigger audit_item_bundles after insert or update or delete on public.item_bundles
  for each row execute function public.write_audit();

alter table public.items add column bundle_id bigint references public.item_bundles (id) on delete restrict;
create index items_bundle_idx on public.items (bundle_id) where bundle_id is not null;
alter table public.items drop constraint items_source_check;
alter table public.items add constraint items_source_check check (source in ('starter', 'shop', 'prize', 'exclusive'));
alter table public.items add constraint items_bundle_check check (
  (source <> 'exclusive' or bundle_id is not null) and (bundle_id is null or source in ('exclusive', 'prize')));
comment on column public.items.bundle_id is 'The bundle an exclusive item belongs to. Prize items can be in one too.';

/** Does the signed-in player have this item? (For the read rule: visitors can't read player_items at all.) */
create or replace function public.i_hold_item(target_item bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.player_items p where p.user_id = (select auth.uid()) and p.item_id = target_item);
$$;
revoke execute on function public.i_hold_item(bigint) from public;
grant execute on function public.i_hold_item(bigint) to anon, authenticated;

-- item_art follows: its rule only shows art for items the reader can see.
drop policy items_read on public.items;
create policy items_read on public.items for select using (
  case when source = 'exclusive' then (active and public.i_hold_item(id)) or public.has_staff_role()
       else active or public.has_staff_role() end);

/**
 * Takes anything a player no longer owns off their hunter, putting the starter look for that gender in its place.
 * Their saved pictures go too, because they show the old look. The app draws new ones on the next save.
 */
create or replace function public.take_off_unowned(player uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  l public.player_looks;
  base jsonb;
  new_body bigint;
  new_worn jsonb;
begin
  select * into l from public.player_looks where user_id = player for update;
  if not found then return; end if;
  select s.look into base
    from public.starter_looks s join public.items b on b.id = (s.look ->> 'body')::bigint
   where s.active and b.gender = (select gender from public.items where id = l.body_item_id)
   order by s.sort, s.id limit 1;
  new_body := case when public.owns_item(player, l.body_item_id) then l.body_item_id
                   else coalesce((base ->> 'body')::bigint, l.body_item_id) end;
  select coalesce(jsonb_object_agg(x.slot, x.item) filter (where x.item is not null), '{}'::jsonb) into new_worn
    from (select w.key as slot, case when public.owns_item(player, w.value::bigint) then w.value::bigint
                                     else (base -> 'worn' ->> w.key)::bigint end as item
            from jsonb_each_text(l.worn) w) x;
  if new_body = l.body_item_id and new_worn = l.worn then return; end if;
  update public.player_looks set body_item_id = new_body, worn = new_worn, avatar_path = null, head_path = null,
         updated_at = now() where user_id = player;
  update public.profiles set avatar_path = null, updated_at = now() where id = player and avatar_path = l.head_path;
end $$;
revoke execute on function public.take_off_unowned(uuid) from public, anon, authenticated;

/** Keeps the owner of a bundle in step when an item joins, leaves or moves bundle. */
create or replace function public.items_follow_bundle()
returns trigger language plpgsql security definer set search_path = '' as $$
declare was uuid; now_owner uuid;
begin
  if tg_op = 'UPDATE' then
    if new.bundle_id is not distinct from old.bundle_id then return null; end if;
    select owner_id into was from public.item_bundles where id = old.bundle_id;
  end if;
  select owner_id into now_owner from public.item_bundles where id = new.bundle_id;
  if was is not distinct from now_owner then return null; end if;
  if was is not null then
    delete from public.player_items where user_id = was and item_id = new.id and how = 'staff';
    perform public.take_off_unowned(was);
  end if;
  if now_owner is not null then
    insert into public.player_items (user_id, item_id, how) values (now_owner, new.id, 'staff') on conflict do nothing;
  end if;
  return null;
end $$;
revoke execute on function public.items_follow_bundle() from public, anon, authenticated;
create trigger items_follow_bundle after insert or update of bundle_id on public.items
  for each row execute function public.items_follow_bundle();

/** Admins: gives a bundle to one player. Returns how many items they now have from it. */
create or replace function public.staff_give_bundle(target_bundle bigint, target_user uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare b public.item_bundles; n integer;
begin
  if not public.is_admin() then raise exception 'Only admins can give exclusive items' using errcode = '42501'; end if;
  select * into b from public.item_bundles where id = target_bundle for update;
  if not found then raise exception 'That bundle doesn''t exist' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.profiles where id = target_user) then
    raise exception 'That player doesn''t exist' using errcode = 'P0002';
  end if;
  if b.owner_id is not null and b.owner_id <> target_user then
    raise exception 'This bundle already belongs to @%. Take it back first.',
      coalesce((select handle::text from public.profiles where id = b.owner_id), 'another player') using errcode = 'P0001';
  end if;
  select count(*) into n from public.items where bundle_id = b.id;
  if n = 0 then raise exception 'Add an item to this bundle first' using errcode = 'P0001'; end if;
  if b.owner_id is null then
    update public.item_bundles set owner_id = target_user, given_at = now() where id = b.id;
  end if;
  insert into public.player_items (user_id, item_id, how)
  select target_user, i.id, 'staff' from public.items i where i.bundle_id = b.id
  on conflict do nothing;
  return n;
end $$;
revoke execute on function public.staff_give_bundle(bigint, uuid) from public, anon;
grant execute on function public.staff_give_bundle(bigint, uuid) to authenticated;

/** Admins: takes a bundle back. Prizes the player won themselves stay theirs. */
create or replace function public.staff_take_bundle(target_bundle bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.item_bundles;
begin
  if not public.is_admin() then raise exception 'Only admins can take exclusive items back' using errcode = '42501'; end if;
  select * into b from public.item_bundles where id = target_bundle for update;
  if not found then raise exception 'That bundle doesn''t exist' using errcode = 'P0002'; end if;
  if b.owner_id is null then return; end if;
  update public.item_bundles set owner_id = null, given_at = null where id = b.id;
  delete from public.player_items p using public.items i
   where p.user_id = b.owner_id and p.item_id = i.id and i.bundle_id = b.id and p.how = 'staff';
  perform public.take_off_unowned(b.owner_id);
end $$;
revoke execute on function public.staff_take_bundle(bigint) from public, anon;
grant execute on function public.staff_take_bundle(bigint) to authenticated;

-- Same as before, but an exclusive item is never handed out as a prize, even if a quest or level still points at it.
create or replace function public.grant_prize_items(target_user uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; k integer;
begin
  if not public.is_pro(target_user) then return 0; end if;
  insert into public.player_items (user_id, item_id, how)
  select target_user, q.prize_item_id, 'prize'
    from public.quest_progress qp join public.quests q on q.id = qp.quest_id
    join public.items i on i.id = q.prize_item_id and i.source <> 'exclusive'
   where qp.user_id = target_user and qp.completed_at is not null
  on conflict do nothing;
  get diagnostics k = row_count; n := n + k;
  insert into public.player_items (user_id, item_id, how)
  select target_user, li.item_id, 'prize'
    from public.level_items li join public.player_progress pp on pp.user_id = target_user and li.level <= pp.level
    join public.items i on i.id = li.item_id and i.source <> 'exclusive'
  on conflict do nothing;
  get diagnostics k = row_count; n := n + k;
  return n;
end $$;
revoke execute on function public.grant_prize_items(uuid) from public, anon, authenticated;

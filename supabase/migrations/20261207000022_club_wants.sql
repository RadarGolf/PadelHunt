-- "I want to collect this club" (Sam, 7 Dec 2026).
-- On a club that isn't a partner yet, players tap a button to say they want it on PadelHunt.
-- One vote per player per club. The running total is public (it's the sales lever: clubs see how
-- many hunters they're missing out on); who voted is private to the player and staff.

create table public.club_wants (
  club_id bigint not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index club_wants_user_idx on public.club_wants (user_id);

alter table public.club_wants enable row level security;
-- Read: your own votes, or staff. No direct writes: everything goes through want_club().
create policy club_wants_read on public.club_wants for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
revoke insert, update, delete on public.club_wants from anon, authenticated;

/**
 * The public tally for a club page: how many hunters want it, whether the signed-in player is
 * one of them, and whether voting is open (listed and not an active partner).
 */
create or replace function public.club_wants_summary(club_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'count', (select count(*)::int from public.club_wants w where w.club_id = c.id),
    'mine', coalesce((select true from public.club_wants w
                      where w.club_id = c.id and w.user_id = (select auth.uid())), false),
    'open', c.partner_status is distinct from 'active')
  from public.clubs c
  where c.slug = club_slug and public.club_is_listed(c.status);
$$;
revoke execute on function public.club_wants_summary(text) from public;
grant execute on function public.club_wants_summary(text) to anon, authenticated;

/** Add (wanted = true) or take back (false) the signed-in player's vote. Returns the new summary. */
create or replace function public.want_club(club_slug text, wanted boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cid bigint;
  pstatus text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select id, partner_status::text into cid, pstatus from public.clubs
   where slug = club_slug and public.club_is_listed(status);
  if cid is null then raise exception 'Club not found' using errcode = 'P0002'; end if;
  if wanted then
    if pstatus = 'active' then
      raise exception 'This club is already on PadelHunt' using errcode = '22023';
    end if;
    insert into public.club_wants (club_id, user_id) values (cid, uid) on conflict do nothing;
  else
    delete from public.club_wants where club_id = cid and user_id = uid;
  end if;
  return public.club_wants_summary(club_slug);
end $$;
revoke execute on function public.want_club(text, boolean) from public, anon;
grant execute on function public.want_club(text, boolean) to authenticated;

/** Staff: tallies for a page of clubs (Admin > Clubs). */
create or replace function public.club_want_counts(club_ids bigint[])
returns table (club_id bigint, wants integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_staff_role() then raise exception 'Staff only' using errcode = '42501'; end if;
  return query
    select w.club_id, count(*)::int from public.club_wants w
    where w.club_id = any (club_ids) group by w.club_id;
end $$;
revoke execute on function public.club_want_counts(bigint[]) from public, anon;
grant execute on function public.club_want_counts(bigint[]) to authenticated;

/** Staff: the most-wanted clubs that aren't partners yet, for the sales push. */
create or replace function public.most_wanted_clubs(max_rows integer default 50)
returns table (club_id bigint, slug text, name text, town text, status public.club_status, wants integer, last_want timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_staff_role() then raise exception 'Staff only' using errcode = '42501'; end if;
  return query
    select c.id, c.slug, c.name, c.town, c.status, count(*)::int, max(w.created_at)
    from public.club_wants w join public.clubs c on c.id = w.club_id
    where c.partner_status is distinct from 'active' and public.club_is_listed(c.status)
    group by c.id
    order by count(*) desc, max(w.created_at) desc
    limit least(greatest(max_rows, 1), 500);
end $$;
revoke execute on function public.most_wanted_clubs(integer) from public, anon;
grant execute on function public.most_wanted_clubs(integer) to authenticated;

-- When staff merge a duplicate club, its votes move to the club that's kept.
create or replace function public.move_club_wants_on_merge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.club_wants (club_id, user_id, created_at)
  select new.merged_into, w.user_id, w.created_at from public.club_wants w where w.club_id = new.id
  on conflict do nothing;
  delete from public.club_wants where club_id = new.id;
  return new;
end $$;
revoke execute on function public.move_club_wants_on_merge() from public, anon, authenticated;
create trigger clubs_move_wants_on_merge after update of merged_into on public.clubs
  for each row when (new.merged_into is not null and new.merged_into is distinct from old.merged_into)
  execute function public.move_club_wants_on_merge();

-- ---------------------------------------------------------------------------
-- "You'll be first to know" (Sam, 7 Dec 2026): when a club becomes a partner, everyone who
-- wanted it gets a notification. Shown in the app now; push notifications can send the same
-- rows later (pushed_at stays null until a push sender delivers them).
-- ---------------------------------------------------------------------------
create table public.player_notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('club_joined')),
  club_id bigint references public.clubs (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz
);
-- One "club joined" note per player per club, so pausing and restarting a partner doesn't repeat it.
create unique index player_notifications_once on public.player_notifications (user_id, kind, club_id);
create index player_notifications_unread on public.player_notifications (user_id) where read_at is null;

alter table public.player_notifications enable row level security;
create policy player_notifications_read on public.player_notifications for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
revoke insert, update, delete on public.player_notifications from anon, authenticated;

/** Tell everyone on a club's want list that it has joined. */
create or replace function public.notify_club_wanters()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.player_notifications (user_id, kind, club_id)
  select w.user_id, 'club_joined', new.id from public.club_wants w where w.club_id = new.id
  on conflict do nothing;
  return new;
end $$;
revoke execute on function public.notify_club_wanters() from public, anon, authenticated;
create trigger clubs_notify_wanters after update of partner_status on public.clubs
  for each row when (new.partner_status = 'active' and old.partner_status is distinct from 'active')
  execute function public.notify_club_wanters();

/** The signed-in player's unread notifications, newest first, with the club's name and slug. */
create or replace function public.my_notifications(max_rows integer default 20)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
    select n.id, n.kind, n.created_at, c.slug as club_slug, c.name as club_name, c.town as club_town
    from public.player_notifications n
    left join public.clubs c on c.id = n.club_id
    where n.user_id = (select auth.uid()) and n.read_at is null
    order by n.created_at desc
    limit least(greatest(max_rows, 1), 100)
  ) x;
$$;
revoke execute on function public.my_notifications(integer) from public, anon;
grant execute on function public.my_notifications(integer) to authenticated;

/** Mark notifications read (all of the player's when ids is null). */
create or replace function public.mark_notifications_read(ids bigint[] default null)
returns void language sql security definer set search_path = '' as $$
  update public.player_notifications set read_at = now()
  where user_id = (select auth.uid()) and read_at is null and (ids is null or id = any (ids));
$$;
revoke execute on function public.mark_notifications_read(bigint[]) from public, anon;
grant execute on function public.mark_notifications_read(bigint[]) to authenticated;

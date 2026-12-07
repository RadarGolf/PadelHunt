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

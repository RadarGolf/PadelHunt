-- Every club's own coins (Sam, 30 Dec 2026): made by code from the logo the club uploads.
-- The "Club coins" GitHub Action asks club_coins_due() what needs making, renders each logo in Blender
-- (scripts/club-coins), saves the pictures in the public "club-coins" bucket and lists them here.
-- The app reads club_coin_pictures(). A club with no logo keeps its initials.
--
--   Path:  <club id>/<version>/<locked|bronze|silver|gold>-<256|384|768>.webp
--          Every new logo gets a new version, so a phone can keep each picture for good.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-coins', 'club-coins', true, 1048576, array['image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- No storage policies on purpose: only the Action's service key can write here.

create table public.club_coins (
  club_id bigint primary key references public.clubs (id) on delete cascade,
  /** The logo these were made from. When the club's logo has another path, new coins are due. */
  logo_path text not null,
  /** Which version of the coin design made them. Raising it in the script makes every coin again. */
  design integer not null default 1,
  /** Folder of the pictures, or null when this logo couldn't be made into a coin. */
  folder text check (folder ~ '^[0-9]{1,18}/[a-z0-9]{6,40}$'),
  /** What a person should look at, such as a very small file. */
  notes text[] not null default '{}',
  made_at timestamptz not null default now()
);
comment on table public.club_coins is 'Coins made from each club''s uploaded logo. Written only by the Club coins Action.';

alter table public.club_coins enable row level security;
create policy club_coins_team_read on public.club_coins for select to authenticated
  using (public.can_edit_club_media(club_id) or public.has_staff_role());
revoke all on public.club_coins from anon, authenticated;
grant select on public.club_coins to authenticated;

/** For the Action: logos with no coins yet, and coins whose club took its logo down (logo_path is null). */
create or replace function public.club_coins_due(current_design integer default 1)
returns table (club_id bigint, logo_path text, old_folder text)
language sql stable security definer set search_path = '' as $$
  select coalesce(m.club_id, k.club_id), m.path, k.folder
    from (select x.club_id, x.path from public.club_media x where x.kind = 'logo') m
    full join public.club_coins k on k.club_id = m.club_id
   where m.path is null or k.club_id is null or k.logo_path <> m.path or k.design < current_design
   order by m.path is null, k.design is not null, 1;
$$;
revoke execute on function public.club_coins_due(integer) from public, anon, authenticated;
grant execute on function public.club_coins_due(integer) to service_role;

/** For the app: every club that has its own coins, and where their pictures are. While a new logo waits, the old coins stay. */
create or replace function public.club_coin_pictures()
returns table (slug text, folder text)
language sql stable security definer set search_path = '' as $$
  select c.slug, k.folder from public.club_coins k join public.clubs c on c.id = k.club_id
   where k.folder is not null and c.status not in ('hidden', 'rejected', 'closed')
     and exists (select 1 from public.club_media m where m.club_id = k.club_id and m.kind = 'logo');
$$;
revoke execute on function public.club_coin_pictures() from public;
grant execute on function public.club_coin_pictures() to anon, authenticated;

/** Staff: forget a club's coins, so the next run makes them again from the same logo. The old ones show until then. */
create or replace function public.remake_club_coins(target_club bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Staff only.' using errcode = '42501';
  end if;
  update public.club_coins set design = 0 where club_id = target_club;
end $$;
revoke execute on function public.remake_club_coins(bigint) from public, anon;
grant execute on function public.remake_club_coins(bigint) to authenticated;

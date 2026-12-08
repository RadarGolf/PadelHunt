-- Club photos, video and logo (Sam, 8 Dec 2026).
-- Club teams upload straight from the browser to the public "club-media" storage bucket, into a
-- folder named after their club id. The bucket refuses anything that is not an allowed image or
-- video type, or is over the bucket cap. add_club_media() then checks the real stored file against
-- the per-kind size limit and the club's plan allowance before it is listed on the club page.
--
--   Path:     <club id>/<photo|video|logo>/<random>.<ext>
--   Limits:   admin-tunable settings below. Free clubs: logo only. Basic: 6 photos. Gold: 15
--             photos + 1 video. Over-allowance media (after a downgrade) is kept but not shown.

insert into public.settings (key, value, description, is_public) values
  ('media.photo_max_mb', '5', 'Club uploads: largest photo in MB (photos are shrunk in the browser first)', true),
  ('media.logo_max_mb', '2', 'Club uploads: largest logo in MB', true),
  ('media.video_max_mb', '50', 'Club uploads: largest video in MB (Supabase free plan caps uploads at 50 MB)', true),
  ('media.video_max_seconds', '60', 'Club uploads: longest video in seconds (checked in the browser)', true),
  ('media.photos.basic', '6', 'Club uploads: photos shown for a Basic club', true),
  ('media.photos.gold', '15', 'Club uploads: photos shown for a Gold club', true),
  ('media.videos.basic', '0', 'Club uploads: videos shown for a Basic club', true),
  ('media.videos.gold', '1', 'Club uploads: videos shown for a Gold club', true)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Bucket
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-media', 'club-media', true, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

/** Club id from a club-media object name, or null when the folder is not a number. */
create or replace function public.club_media_folder_club(object_name text)
returns bigint language sql immutable set search_path = '' as $$
  select case when split_part(object_name, '/', 1) ~ '^[0-9]{1,18}$'
              then split_part(object_name, '/', 1)::bigint end;
$$;

/** True when the signed-in user may change this club's media (team member or editor staff). */
create or replace function public.can_edit_club_media(target_club bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select target_club is not null
     and (public.is_club_member(target_club)
          or public.has_staff_role(array['editor']::public.staff_role[]));
$$;
grant execute on function public.can_edit_club_media(bigint) to authenticated;

-- Uploads: only into your own club's folder, a known kind sub-folder, and at most 60 files per club
-- so a team cannot fill the bucket with files it never lists.
create policy club_media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'club-media'
    and split_part(name, '/', 2) in ('photo', 'video', 'logo')
    and public.can_edit_club_media(public.club_media_folder_club(name))
    and (select count(*) from storage.objects o
          where o.bucket_id = 'club-media'
            and split_part(o.name, '/', 1) = split_part(objects.name, '/', 1)) < 60
  );
create policy club_media_select on storage.objects for select to authenticated
  using (bucket_id = 'club-media' and public.can_edit_club_media(public.club_media_folder_club(name)));
create policy club_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'club-media' and public.can_edit_club_media(public.club_media_folder_club(name)));

-- ---------------------------------------------------------------------------
-- Listed media
-- ---------------------------------------------------------------------------
create table public.club_media (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs (id) on delete cascade,
  kind text not null check (kind in ('photo', 'video', 'logo')),
  path text not null unique check (char_length(path) <= 200),
  mime text not null,
  bytes bigint not null check (bytes > 0),
  width integer check (width between 1 and 20000),
  height integer check (height between 1 and 20000),
  seconds numeric(6, 1) check (seconds >= 0),
  sort integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index club_media_club_idx on public.club_media (club_id, kind, sort, id);
create unique index club_media_one_logo on public.club_media (club_id) where kind = 'logo';

alter table public.club_media enable row level security;
-- The public reads media through club_media_public(), which applies the plan allowance.
create policy club_media_team_read on public.club_media for select to authenticated
  using (public.can_edit_club_media(club_id));
revoke all on public.club_media from anon;
revoke insert, update, delete on public.club_media from authenticated;

create trigger audit_club_media after insert or delete on public.club_media
  for each row execute function public.write_audit();

/** How many photos or videos this club's plan shows. Logos: always 1. */
create or replace function public.club_media_allowance(target_club bigint, media_kind text)
returns integer language sql stable security definer set search_path = '' as $$
  select case
    when media_kind = 'logo' then 1
    when public.club_tier(target_club) = 'inactive' then 0
    else public.setting_int('media.' || media_kind || 's.' || public.club_tier(target_club), 0)
  end;
$$;
grant execute on function public.club_media_allowance(bigint, text) to anon, authenticated;

/**
 * Lists a file the team has just uploaded. Checks the stored file (type, real size), the per-kind
 * size limit and the plan allowance. A new logo replaces the old one: the old path is returned in
 * replaced_path so the caller can delete that file. On any refusal nothing is listed and the caller
 * deletes the upload.
 */
create or replace function public.add_club_media(
  target_club bigint, object_path text,
  media_width integer default null, media_height integer default null, media_seconds numeric default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  media_kind text := split_part(object_path, '/', 2);
  obj record;
  file_mime text;
  file_bytes bigint;
  max_mb integer;
  used integer;
  old_logo text;
  new_id bigint;
begin
  if not public.can_edit_club_media(target_club) then
    raise exception 'You can only add media to your own club.' using errcode = '42501';
  end if;
  if public.club_media_folder_club(object_path) is distinct from target_club
     or media_kind not in ('photo', 'video', 'logo') then
    raise exception 'That upload is not in this club''s folder.' using errcode = '22023';
  end if;

  select o.metadata into obj from storage.objects o
   where o.bucket_id = 'club-media' and o.name = object_path;
  if not found then
    raise exception 'Upload not found. Try again.' using errcode = 'P0002';
  end if;
  file_mime := obj.metadata ->> 'mimetype';
  file_bytes := coalesce((obj.metadata ->> 'size')::bigint, 0);

  if media_kind in ('photo', 'logo') and file_mime not in ('image/jpeg', 'image/png', 'image/webp') then
    raise exception 'Photos and logos must be JPG, PNG or WebP.' using errcode = '22023';
  end if;
  if media_kind = 'video' and file_mime not in ('video/mp4', 'video/quicktime', 'video/webm') then
    raise exception 'Videos must be MP4, MOV or WebM.' using errcode = '22023';
  end if;

  max_mb := public.setting_int('media.' || media_kind || '_max_mb',
                               case media_kind when 'video' then 50 when 'logo' then 2 else 5 end);
  if file_bytes <= 0 or file_bytes > max_mb::bigint * 1024 * 1024 then
    raise exception 'That file is too big. The limit is % MB.', max_mb using errcode = '22023';
  end if;
  if media_kind = 'video' and media_seconds is not null
     and media_seconds > public.setting_int('media.video_max_seconds', 60) then
    raise exception 'Videos can be up to % seconds long.', public.setting_int('media.video_max_seconds', 60)
      using errcode = '22023';
  end if;

  if media_kind = 'logo' then
    delete from public.club_media m where m.club_id = target_club and m.kind = 'logo'
      returning m.path into old_logo;
  else
    select count(*) into used from public.club_media m
     where m.club_id = target_club and m.kind = media_kind;
    if used >= public.club_media_allowance(target_club, media_kind) then
      raise exception '%', case
        when public.club_media_allowance(target_club, media_kind) = 0 and media_kind = 'video'
          then 'Video is a Gold plan feature.'
        when public.club_media_allowance(target_club, media_kind) = 0
          then 'Photos come with a Basic or Gold plan.'
        else format('Your plan includes %s %s%s. Remove one to add another.',
                    public.club_media_allowance(target_club, media_kind), media_kind,
                    case when public.club_media_allowance(target_club, media_kind) = 1 then '' else 's' end)
        end using errcode = '22023';
    end if;
  end if;

  insert into public.club_media (club_id, kind, path, mime, bytes, width, height, seconds, sort, created_by)
  values (target_club, media_kind, object_path, file_mime, file_bytes, media_width, media_height, media_seconds,
          coalesce((select max(m.sort) + 1 from public.club_media m
                     where m.club_id = target_club and m.kind = media_kind), 0),
          (select auth.uid()))
  returning id into new_id;

  return jsonb_build_object('id', new_id, 'kind', media_kind, 'replaced_path', old_logo);
end;
$$;
revoke execute on function public.add_club_media(bigint, text, integer, integer, numeric) from public, anon;
grant execute on function public.add_club_media(bigint, text, integer, integer, numeric) to authenticated;

/** Unlists a file and returns its path so the caller can delete it from storage. */
create or replace function public.remove_club_media(media_id bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare
  m record;
begin
  select * into m from public.club_media where id = media_id;
  if not found or not public.can_edit_club_media(m.club_id) then
    raise exception 'Not found.' using errcode = 'P0002';
  end if;
  delete from public.club_media where id = media_id;
  return m.path;
end;
$$;
revoke execute on function public.remove_club_media(bigint) from public, anon;
grant execute on function public.remove_club_media(bigint) to authenticated;

/** Moves a photo one place earlier (-1) or later (+1). The first photo is the cover. */
create or replace function public.move_club_media(media_id bigint, step integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m record;
  ids bigint[];
  pos integer;
  other integer;
begin
  select * into m from public.club_media where id = media_id;
  if not found or not public.can_edit_club_media(m.club_id) then
    raise exception 'Not found.' using errcode = 'P0002';
  end if;
  select array_agg(x.id order by x.sort, x.id) into ids from public.club_media x
   where x.club_id = m.club_id and x.kind = m.kind;
  pos := array_position(ids, media_id);
  other := pos + sign(step)::integer;
  if other < 1 or other > array_length(ids, 1) then
    return;
  end if;
  ids[pos] := ids[other];
  ids[other] := media_id;
  update public.club_media x set sort = array_position(ids, x.id) - 1
   where x.club_id = m.club_id and x.kind = m.kind;
end;
$$;
revoke execute on function public.move_club_media(bigint, integer) from public, anon;
grant execute on function public.move_club_media(bigint, integer) to authenticated;

/**
 * What players see: the logo (any club), plus photos and video up to the club's plan allowance,
 * cover first. Empty for clubs that are not live, apart from the logo.
 */
create or replace function public.club_media_public(club_slug text)
returns table (kind text, path text, width integer, height integer, seconds numeric)
language sql stable security definer set search_path = '' as $$
  with c as (select id from public.clubs where slug = club_slug and status not in ('hidden', 'rejected', 'closed')),
  ranked as (
    select m.kind, m.path, m.width, m.height, m.seconds, m.sort, m.id,
           row_number() over (partition by m.kind order by m.sort, m.id) as n
      from public.club_media m join c on c.id = m.club_id
  )
  select r.kind, r.path, r.width, r.height, r.seconds from ranked r
   where r.n <= public.club_media_allowance((select id from c), r.kind)
   order by case r.kind when 'logo' then 0 when 'photo' then 1 else 2 end, r.sort, r.id;
$$;
grant execute on function public.club_media_public(text) to anon, authenticated;

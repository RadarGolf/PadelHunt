begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

-- m1 = club team member, m2 = a player, m3 = editor.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'team@club.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'player@test.local'),
  ('00000000-0000-0000-0000-0000000000f3', 'editor@test.local');
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000f3', 'editor');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select slug from public.clubs where tour_ref = 'C001') as a_slug,
                                (select id from public.clubs where tour_ref = 'C002') as b;
grant select on ids to authenticated, anon;
insert into public.club_members (club_id, user_id) values ((select a from ids), '00000000-0000-0000-0000-0000000000f1');
delete from public.club_subscriptions where club_id = (select a from ids);

create function pg_temp.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;

-- Fake "uploaded" files, as the storage API would write them.
create function pg_temp.put(path text, mime text, bytes bigint) returns void language sql as $$
  insert into storage.objects (bucket_id, name, metadata)
  values ('club-media', path, jsonb_build_object('mimetype', mime, 'size', bytes));
$$;
select pg_temp.put((select a from ids) || '/logo/l1.png', 'image/png', 50000);
select pg_temp.put((select a from ids) || '/logo/l2.png', 'image/png', 60000);
select pg_temp.put((select a from ids) || '/logo/huge.png', 'image/png', 3 * 1024 * 1024);
select pg_temp.put((select a from ids) || '/photo/p' || g || '.webp', 'image/webp', 400000) from generate_series(1, 16) g;
select pg_temp.put((select a from ids) || '/photo/big.jpg', 'image/jpeg', 6 * 1024 * 1024);
select pg_temp.put((select a from ids) || '/photo/fake.jpg', 'video/mp4', 1000);
select pg_temp.put((select a from ids) || '/video/v1.mp4', 'video/mp4', 20 * 1024 * 1024);
select pg_temp.put((select a from ids) || '/video/v2.mp4', 'video/mp4', 20 * 1024 * 1024);
select pg_temp.put((select b from ids) || '/photo/other.webp', 'image/webp', 1000);

select ok((select relrowsecurity from pg_class where oid = 'public.club_media'::regclass), 'club_media has row level security');
select is((select public from storage.buckets where id = 'club-media'), true, 'the club-media bucket is public to read');
select is((select file_size_limit from storage.buckets where id = 'club-media'), 52428800::bigint, 'the bucket refuses files over 50 MB');

-- ---------- who can add ----------
select pg_temp.as_user('f2');
select throws_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select a from ids) || '/logo/l1.png'),
                 '42501', null, 'players cannot add club media');
reset role;

select pg_temp.as_user('f1');
select throws_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select b from ids) || '/photo/other.webp'),
                 '22023', null, 'a team cannot list another club''s file');

-- ---------- free club: logo only ----------
select lives_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select a from ids) || '/logo/l1.png'),
                'a free club can add its logo');
select is((public.add_club_media((select a from ids), (select a from ids) || '/logo/l2.png'))->>'replaced_path',
          (select a from ids) || '/logo/l1.png', 'a new logo replaces the old one and hands back its path');
select is((select count(*)::int from public.club_media where club_id = (select a from ids) and kind = 'logo'), 1, 'one logo per club');
select throws_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select a from ids) || '/logo/huge.png'),
                 '22023', 'That file is too big. The limit is 2 MB.', 'logos over 2 MB are refused');
select throws_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select a from ids) || '/photo/p1.webp'),
                 '22023', 'Photos come with a Basic or Gold plan.', 'free clubs cannot add photos');
reset role;

-- ---------- Basic: 6 photos, no video ----------
insert into public.club_subscriptions (club_id, tier, billing, status) values ((select a from ids), 'basic', 'year', 'active');
select pg_temp.as_user('f1');
select lives_ok(format('select public.add_club_media(%s, %L || g || %L, 2000, 1500) from generate_series(1, 6) g',
                       (select a from ids), (select a from ids) || '/photo/p', '.webp'), 'a Basic club can add 6 photos');
select throws_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select a from ids) || '/photo/p7.webp'),
                 '22023', 'Your plan includes 6 photos. Remove one to add another.', 'but not a 7th');
select throws_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select a from ids) || '/video/v1.mp4'),
                 '22023', 'Video is a Gold plan feature.', 'and no video');
select throws_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select a from ids) || '/photo/big.jpg'),
                 '22023', null, 'photos over 5 MB are refused');
select throws_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select a from ids) || '/photo/fake.jpg'),
                 '22023', 'Photos and logos must be JPG, PNG or WebP.', 'the stored file type is checked, not the name');
reset role;

-- ---------- Gold: 15 photos + 1 video ----------
update public.club_subscriptions set tier = 'gold' where club_id = (select a from ids);
select pg_temp.as_user('f3');
select lives_ok(format('select public.add_club_media(%s, %L || g || %L) from generate_series(7, 15) g',
                       (select a from ids), (select a from ids) || '/photo/p', '.webp'), 'editors can add for any club, up to 15 for Gold');
select throws_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select a from ids) || '/photo/p16.webp'),
                 '22023', null, 'no 16th photo');
select throws_ok(format('select public.add_club_media(%s, %L, null, null, 90)', (select a from ids), (select a from ids) || '/video/v1.mp4'),
                 '22023', 'Videos can be up to 60 seconds long.', 'videos over 60 seconds are refused');
select lives_ok(format('select public.add_club_media(%s, %L, 1920, 1080, 30)', (select a from ids), (select a from ids) || '/video/v1.mp4'),
                'Gold clubs can add a video');
select throws_ok(format('select public.add_club_media(%s, %L)', (select a from ids), (select a from ids) || '/video/v2.mp4'),
                 '22023', null, 'but only one');
reset role;

-- ---------- order, remove ----------
select pg_temp.as_user('f1');
select public.move_club_media((select id from public.club_media where path like '%/photo/p2.webp'), -1);
select is((select path from public.club_media where club_id = (select a from ids) and kind = 'photo' order by sort, id limit 1),
          (select a from ids) || '/photo/p2.webp', 'moving a photo earlier makes it the cover');
select is(public.remove_club_media((select id from public.club_media where path like '%/photo/p15.webp')),
          (select a from ids) || '/photo/p15.webp', 'removing hands back the path to delete');
reset role;
create temp table p1 as select id from public.club_media where path like '%/photo/p1.webp';
grant select on p1 to authenticated;
select pg_temp.as_user('f2');
select throws_ok(format('select public.remove_club_media(%s)', (select id from p1)),
                 'P0002', null, 'players cannot remove club media');
select is((select count(*)::int from public.club_media), 0, 'players cannot read the media table');
reset role;

-- ---------- what players see ----------
update public.club_subscriptions set tier = 'basic' where club_id = (select a from ids);
set local role anon;
select is((select count(*)::int from public.club_media_public((select a_slug from ids)) where kind = 'photo'), 6,
          'after a downgrade to Basic, only 6 photos show');
select is((select count(*)::int from public.club_media_public((select a_slug from ids)) where kind = 'video'), 0, 'and no video');

-- ---------- search cards ----------
select is((select tier from public.club_cards() where club_id = (select a from ids)), 'basic', 'cards carry the plan');
select is((select jsonb_array_length(photos) from public.club_cards() where club_id = (select a from ids)), 5, 'and up to 5 photos');
select is((select photos->0->>'path' from public.club_cards() where club_id = (select a from ids)),
          (select a from ids) || '/photo/p2.webp', 'cover first');
select isnt((select logo_path from public.club_cards() where club_id = (select a from ids)), null, 'and the logo');
reset role;
update public.club_subscriptions set status = 'cancelled' where club_id = (select a from ids);
set local role anon;
select is((select jsonb_array_length(photos) from public.club_cards() where club_id = (select a from ids)), 0,
          'a club with no plan shows no photos on its card');
reset role;

-- ---------- uploads through the storage policy, as a signed-in user (not as the owner role) ----------
select pg_temp.as_user('f1');
select lives_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'club-media', (select a from ids) || '/photo/upload.webp'),
                'a club team member can upload into its own club folder');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'club-media', (select b from ids) || '/photo/sneaky.webp'),
                 '42501', null, 'but not into another club''s folder');
reset role;
select pg_temp.as_user('f2');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'club-media', (select a from ids) || '/photo/player.webp'),
                 '42501', null, 'players cannot upload club media');
reset role;
insert into storage.objects (bucket_id, name)
select 'club-media', (select a from ids) || '/photo/fill' || g || '.webp'
  from generate_series(1, 60 - (select count(*)::int from storage.objects
                                  where bucket_id = 'club-media' and split_part(name, '/', 1) = (select a from ids)::text)) g;
select pg_temp.as_user('f1');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'club-media', (select a from ids) || '/photo/sixty-one.webp'),
                 '42501', null, 'a club folder stops at 60 files');
reset role;

select * from finish();
rollback;

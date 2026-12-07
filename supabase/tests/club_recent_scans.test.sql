begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'rs1@test.local'),
  ('00000000-0000-0000-0000-0000000000e2', 'rs2@test.local');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select id from public.clubs where tour_ref = 'C002') as b;
grant select on ids to anon, authenticated;
update public.clubs set partner_status = 'active', status = 'unclaimed', merged_into = null where id = (select a from ids);
update public.clubs set partner_status = 'none', status = 'unclaimed', merged_into = null where id = (select b from ids);

insert into public.scans (user_id, club_id, method) values
  ('00000000-0000-0000-0000-0000000000e1', (select a from ids), 'location'),
  ('00000000-0000-0000-0000-0000000000e2', (select a from ids), 'location');
-- An old scan, a flagged scan and a scan at a club that is not a partner: none of them count.
insert into public.scans (user_id, club_id, method, scanned_at, scan_day) values
  ('00000000-0000-0000-0000-0000000000e1', (select a from ids), 'location', now() - interval '120 days', current_date - 120);
insert into public.scans (user_id, club_id, method, flagged, scan_day) values
  ('00000000-0000-0000-0000-0000000000e2', (select a from ids), 'location', true, current_date - 1);
insert into public.scans (user_id, club_id, method) values
  ('00000000-0000-0000-0000-0000000000e1', (select b from ids), 'location');

set local role anon;
select is((select scans from public.club_recent_scans() where club_id = (select a from ids)), 2,
          'signed-out players see a partner''s scans from the last 90 days, without old or flagged ones');
select is((select count(*)::int from public.club_recent_scans() where club_id = (select b from ids)), 0,
          'clubs that are not partners are left out');
select is((select scans from public.club_recent_scans(200) where club_id = (select a from ids)), 3, 'a longer window counts older scans');
select is((select scans from public.club_recent_scans(5000) where club_id = (select a from ids)), 3, 'the window is capped at a year');
select throws_ok('select count(*) from public.scans', '42501', null, 'anon still cannot read the scans themselves');
reset role;

update public.clubs set status = 'rejected' where id = (select a from ids);
set local role anon;
select is((select count(*)::int from public.club_recent_scans() where club_id = (select a from ids)), 0, 'hidden clubs are left out');
reset role;

select * from finish();
rollback;

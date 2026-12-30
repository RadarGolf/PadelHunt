begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.id(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000e3' || lpad(n::text, 3, '0'))::uuid $$;
insert into auth.users (id, email) select pg_temp.id(n), 'off-' || n || '@test.local' from generate_series(1, 2) n;
insert into public.clubs (slug, name, location, nation, country_code, status, partner_status)
  select 'off-' || n, 'Off Club ' || n, extensions.st_makepoint(-1.5, 53.8)::extensions.geography, 'england', 'GB', 'claimed', 'active' from generate_series(1, 2) n;
create function pg_temp.scan(who int, n int, day date) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values (pg_temp.id(who), (select id from public.clubs where slug = 'off-' || n), 'location', day + time '12:00', day) $$;
create function pg_temp.points(which date) returns int language sql as $$ select points from public.season_players where user_id = pg_temp.id(1) and season = which $$;

-- Off ------------------------------------------------------------------------------------------
select is((select value from public.settings where key = 'season.first'), '"off"'::jsonb, 'Seasons start switched off');
select ok(not public.season_on('2030-01-01'), 'and stay off, whatever the date');
select pg_temp.scan(1, 1, '2027-01-04');
select is((select count(*)::int from public.season_scans where user_id = pg_temp.id(1)), 0, 'a scan scores nothing');
select is(public.season_card(pg_temp.id(1)) ->> 'on', 'false', 'the app is told');
select is(public.season_start('2027-01-01'), public.season_start('2026-12-31'), 'Crew tables do not start again on 1 January');
select is(public.season_start('2027-07-09'), '2026-10-01'::date, 'or later');
select is(public.season_jobs('2027-01-02 10:00+00'), 0, 'no Season is closed');
select is((select count(*)::int from public.seasons_closed), 0, 'none at all');
select is((select count(*)::int from public.player_notifications where kind in ('season_over', 'season_won', 'season_coin', 'crew_season')), 0, 'and nobody is told one is over');
update public.settings set value = '"soon"' where key = 'season.first';
select ok(not public.season_on(), 'words that are not a day keep them off');

-- A day is set ---------------------------------------------------------------------------------
update public.settings set value = '"2027-04-01"' where key = 'season.first';
select ok(not public.season_on('2027-03-31') and public.season_on('2027-04-01'), 'they start on the day');
select pg_temp.scan(1, 1, '2027-03-30');
select is((select count(*)::int from public.season_scans where user_id = pg_temp.id(1)), 0, 'the day before does not count');
select pg_temp.scan(1, 1, '2027-04-02');
select is(pg_temp.points('2027-04-01'), 5, 'a club bagged before is new again in the first Season');
select is(public.season_start('2027-03-31'), '2026-10-01'::date, 'the time before stays one stretch');
select is(public.season_jobs('2027-04-02 10:00+01'), 0, 'which never ends as a Season');
select is(public.season_jobs('2027-07-02 10:00+01'), 1, 'but the first real one does');

-- Part-way through three months
update public.settings set value = '"2027-08-10"' where key = 'season.first';
select pg_temp.scan(1, 1, '2027-08-09'); select pg_temp.scan(1, 2, '2027-08-11');
select is(pg_temp.points('2027-07-01'), 5, 'only scans from the first day on count');

select * from finish();
rollback;

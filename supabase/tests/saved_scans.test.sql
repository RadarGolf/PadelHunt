begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Players a to d. a and b are friends; c and d are strangers to everyone.
create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000d00' || who || '0')::uuid;
$$;
insert into auth.users (id, email) select pg_temp.id(x), 'day-' || x || '@test.local' from unnest(array['a','b','c','d']) x;
update public.profiles set handle = 'day_' || substr(id::text, 35, 1), is_public = true
 where id in (select pg_temp.id(x) from unnest(array['a','b','c','d']) x);
insert into public.friendships (requester, addressee, status, accepted_at) values (pg_temp.id('a'), pg_temp.id('b'), 'accepted', now());
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.notes(who text, k text) returns integer language sql security definer as $$
  select count(*)::int from public.player_notifications where user_id = pg_temp.id(who) and kind = k;
$$;
grant execute on function pg_temp.notes(text, text) to authenticated;
create temp table ids as select row_number() over (order by tour_ref) as n, id, slug, name, location from public.clubs where tour_ref in ('C001','C002','C003');
grant select on ids to authenticated;
update public.clubs set partner_status = 'active' where id in (select id from ids);
insert into public.club_scan_codes (club_id, code) select id, 'saved-code-' || n from ids on conflict (club_id) do update set code = excluded.code;
create function pg_temp.saved(k int, at timestamptz, code text default null, off double precision default 0, acc double precision default 20) returns jsonb language sql as $$
  select public.record_saved_scan(slug, coalesce(code, 'saved-code-' || n), at,
    extensions.st_y(location::extensions.geometry) + off, extensions.st_x(location::extensions.geometry), acc) from ids where n = k;
$$;
create function pg_temp.last(who text) returns public.scans language sql security definer as $$
  select * from public.scans where user_id = pg_temp.id(who) order by id desc limit 1 $$;
grant execute on function pg_temp.last(text) to authenticated;

set local role authenticated;
select pg_temp.act('a');
select is(pg_temp.saved(1, now() - interval '7 hours') ->> 'result', 'too_late', 'not after six hours');
select is(pg_temp.saved(1, now() + interval '1 hour') ->> 'result', 'too_late', 'nor from the future');
select is(pg_temp.saved(1, null) ->> 'result', 'too_late', 'nor with no time');
select is(pg_temp.saved(1, now() - interval '1 hour', 'wrong') ->> 'result', 'invalid_code', 'the code still has to be right');
select is(pg_temp.saved(1, now() - interval '1 hour', null, 0.05) ->> 'result', 'not_placed', 'and the place');
select is(pg_temp.saved(1, now() - interval '1 hour', null, 0, 900) ->> 'reason', 'inaccurate', 'clearly enough');
select is((select count(*)::int from public.scan_requests), 0, 'nobody at the desk is asked about it');
select is((select count(*)::int from public.scans), 0, 'and nothing counted');

select is(pg_temp.saved(1, now() - interval '5 hours') ->> 'result', 'collected', 'a good one counts');
select is((pg_temp.last('a')).scanned_at, now() - interval '5 hours', 'at the time it was made');
select is((pg_temp.last('a')).scan_day, ((now() - interval '5 hours') at time zone 'Europe/London')::date, 'on the day it was made');
select is((pg_temp.last('a')).sent_late_at, now(), 'and marked as sent late');
select is(pg_temp.saved(1, now() - interval '5 hours') ->> 'result', 'already_today', 'sending it twice changes nothing');
select ok((select count(*) from public.xp_events where user_id = pg_temp.id('a')) > 0, 'it pays XP');

-- The next scan in the same breath is a normal one.
select is((select public.record_scan(slug, 'saved-code-2', extensions.st_y(location::extensions.geometry), extensions.st_x(location::extensions.geometry), 20) ->> 'result'
             from ids where n = 2), 'collected', 'a scan with signal still works');
select is((pg_temp.last('a')).sent_late_at, null, 'and isn''t marked');
select is((pg_temp.last('a')).scanned_at, now(), 'and is timed now');

-- A saved scan can't be used to be in two places at once.
select pg_temp.act('b');
select is((select public.record_scan(slug, 'saved-code-2', extensions.st_y(location::extensions.geometry), extensions.st_x(location::extensions.geometry), 20) ->> 'result'
             from ids where n = 2), 'collected', 'b scans one club');
reset role;
select set_config('request.jwt.claims', '', true);
update public.clubs set location = extensions.st_makepoint(-4.25, 55.86)::extensions.geography where id = (select id from ids where n = 3);
update ids set location = extensions.st_makepoint(-4.25, 55.86)::extensions.geography where n = 3;
update public.clubs set location = extensions.st_makepoint(-0.12, 51.5)::extensions.geography where id = (select id from ids where n = 2);
set local role authenticated;
select pg_temp.act('b');
select is(pg_temp.saved(3, now() - interval '10 minutes') -> 'flagged', 'true'::jsonb, 'one far away just before it gets checked');
set local role anon;
select throws_ok('select public.record_saved_scan(''x'', ''y'', now())', '42501', null, 'nobody signed out can send one');
select * from finish();
rollback;

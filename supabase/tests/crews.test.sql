begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Six players: a to f. a is friends with b, c, d and e. f is a stranger.
create function pg_temp.id(who text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000c00' || who || '0')::uuid;
$$;
insert into auth.users (id, email) select pg_temp.id(x), 'crew-' || x || '@test.local' from unnest(array['a','b','c','d','e','f']) x;
update public.profiles set handle = 'crew_' || substr(id::text, 35, 1), is_public = true where id in
  (select pg_temp.id(x) from unnest(array['a','b','c','d','e','f']) x);
insert into public.friendships (requester, addressee, status, accepted_at)
  select pg_temp.id('a'), pg_temp.id(x), 'accepted', now() from unnest(array['b','c','d','e']) x;
create function pg_temp.act(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true);
$$;
create temp table ids as select row_number() over (order by tour_ref) as n, id, slug from public.clubs where tour_ref in ('C001','C002','C003','C004','C005');
grant select on ids to anon, authenticated;
create function pg_temp.club(k int) returns bigint language sql as $$ select id from ids where n = k $$;
create function pg_temp.slug(k int) returns text language sql as $$ select slug from ids where n = k $$;
create function pg_temp.scan(who text, k int, at timestamptz default now()) returns void language sql as $$
  insert into public.scans (user_id, club_id, method, scanned_at, scan_day)
  values (pg_temp.id(who), pg_temp.club(k), 'location', at, (at at time zone 'Europe/London')::date);
$$;

-- Names ---------------------------------------------------------------------
select is(public.name_problem(x), null, 'fine: ' || x) from unnest(array[
  'The Lob Stars', 'Scunthorpe Smashers', 'The Mishits', 'Essex Arsenal', 'Class Act', 'Smash & Grab', 'Café Olé',
  'Team 7', 'Night Hunters', 'Pass Hitters', 'Swanky Lobbers', 'Dickens Padel', 'Cockfosters 4']) x;
select is(public.name_problem(x), 'blocked', 'blocked: ' || x) from unnest(array[
  'Fuck Yeah', 'fuuuuck', 'sh1t shots', 'F u c k', 'f.u.c.k', 'Wankers', 'Motherfuckers', 'The Dicks', 'Fück it', 'c0ck']) x;
select is(public.name_problem('PadelHunt Official'), 'reserved', 'names that look official are kept back');
select is(public.name_problem('A'), 'length', 'too short');
select is(public.name_problem(repeat('ab', 11)), 'length', 'too long');
select is(public.name_problem('Lob🎾Stars'), 'characters', 'no emoji');
select is(public.name_problem('Рadel Рros'), 'characters', 'no look-alike letters from other alphabets');

-- Starting and inviting -------------------------------------------------------
set local role authenticated;
select pg_temp.act('a');
select is(public.create_crew('sh1t shots'), 'blocked', 'a rude crew name is refused');
select is(public.check_crew_name('The Lob Stars'), 'ok', 'names can be checked while typing');
select is(public.create_crew('  The   Lob Stars '), 'created', 'a crew is made');
select is(public.my_crew() #>> '{crew,name}', 'The Lob Stars', 'the name is tidied');
select is(public.create_crew('Second One'), 'already_in_crew', 'one crew at a time');
select is(public.invite_to_crew('crew_f'), 'not_friends', 'strangers cannot be invited');
select is(public.invite_to_crew('@crew_b'), 'invited', 'a friend can');
select is(public.invite_to_crew('crew_b'), 'already_invited', 'once');
select is(public.invite_to_crew('crew_c'), 'invited', 'and another');
select is(public.invite_to_crew('crew_d'), 'invited', 'and one more');
select is(public.cancel_crew_invite('crew_d'), 'cancelled', 'an invite can be taken back');

select pg_temp.act('b');
select is(jsonb_array_length(public.my_crew() -> 'invites'), 1, 'b sees the invite');
select is((public.notification_inbox() -> 0 ->> 'body'), '@crew_a wants you in The Lob Stars.', 'and gets a note');
select is(public.rename_crew('Mine Now'), 'not_captain', 'someone outside cannot rename it');
select is(public.respond_crew_invite((public.my_crew() #>> '{invites,0,crew_id}')::bigint, true), 'joined', 'b joins');
select is(public.rename_crew('Mine Now'), 'not_captain', 'a member who is not captain cannot rename it');
select is(public.remove_from_crew('crew_a'), 'not_captain', 'or remove people');
select is(jsonb_array_length(public.my_crew() #> '{crew,members}'), 2, 'two in the crew');

select pg_temp.act('d');
select is(public.respond_crew_invite((select max(id) from public.crews), true), 'not_found', 'a cancelled invite does not work');

-- Who can read what -------------------------------------------------------------
select pg_temp.act('f');
select is((select count(*)::int from public.crews), 0, 'a stranger cannot see the crew');
select is((select count(*)::int from public.crew_members), 0, 'or who is in it');
select is((select count(*)::int from public.crew_invites), 0, 'or who was invited');
select is((select count(*)::int from public.name_words), 0, 'or the word list');
select throws_ok($$insert into public.crew_members (crew_id, user_id) select 1, auth.uid()$$, '42501', null, 'nobody can add themselves');
select throws_ok($$select public.moderate_crew_name(1, true)$$, '42501', null, 'only staff moderate names');
reset role;
set local role anon;
select throws_ok('select * from public.crews', '42501', null, 'signed-out players cannot read crews');
select throws_ok('select public.my_crew()', '42501', null, 'or call the crew functions');
reset role;

-- Full crews, leaving and captains ------------------------------------------------
update public.settings set value = '3' where key = 'crew.max_members';
set local role authenticated;
select pg_temp.act('a');
select is(public.invite_to_crew('crew_e'), 'full', 'invites count towards the limit');
select pg_temp.act('c');
select is(public.respond_crew_invite((public.my_crew() #>> '{invites,0,crew_id}')::bigint, true), 'joined', 'c joins');
select pg_temp.act('a');
select is(public.leave_crew(), 'left', 'the captain leaves');
select is(public.create_crew('Round Two'), 'created', 'and can start another straight away');
select pg_temp.act('b');
select is(public.invite_to_crew('crew_a'), 'wait', 'but cannot be asked back for a week');
reset role;
update public.settings set value = '8' where key = 'crew.max_members';
insert into public.crew_invites (crew_id, user_id, invited_by) select crew_id, pg_temp.id('a'), user_id from public.crew_members where user_id = pg_temp.id('b') and left_at is null;
set local role authenticated;
select pg_temp.act('a');
select is(public.respond_crew_invite((public.my_crew() #>> '{invites,0,crew_id}')::bigint, true, true), 'wait', 'or go back to it');
select is(public.my_crew() #>> '{crew,name}', 'Round Two', 'and stays where they are');
select is(public.invite_to_crew('crew_c'), 'invited', 'someone in another crew can be invited');
select pg_temp.act('c');
select is(public.my_crew() #>> '{invites,0,people,0,handle}', 'crew_a', 'an invite shows who is in the crew');
select is(public.respond_crew_invite((public.my_crew() #>> '{invites,0,crew_id}')::bigint, true), 'already_in_crew', 'they are asked before leaving their crew');
select is(public.respond_crew_invite((public.my_crew() #>> '{invites,0,crew_id}')::bigint, true, true), 'joined', 'then swap in one step');
select is(public.my_crew() #>> '{crew,name}', 'Round Two', 'into the new crew');
select is(public.leave_crew(), 'left', 'c moves on again');
select pg_temp.act('a');
select is(public.invite_to_crew('crew_c'), 'wait', 'and cannot come straight back');
select is(public.my_crew() #>> '{crew,away,0,handle}', 'crew_c', 'and shows as away');
select ok(not exists (select 1 from jsonb_array_elements(public.friend_picks()) x where x ->> 'handle' = 'crew_a'), 'you are never in your own list of friends');
select is((select x ->> 'mate' from jsonb_array_elements(public.friend_picks()) x where x ->> 'handle' = 'crew_c'), 'false', 'a friend who left is a friend, not a crew mate');
select is((public.my_crew() #>> '{crew,away,0,back_on}')::date, ((now() + interval '7 days') at time zone 'Europe/London')::date, 'with the day they can come back');
reset role;
update public.crew_members set left_at = now() - interval '8 days', joined_at = now() - interval '9 days'
 where user_id = pg_temp.id('c') and crew_id = public.crew_of(pg_temp.id('a'));
set local role authenticated;
select pg_temp.act('a');
select is(public.invite_to_crew('crew_c'), 'invited', 'after a week they can');
select pg_temp.act('c');
select is(public.respond_crew_invite((public.my_crew() #>> '{invites,0,crew_id}')::bigint, true), 'joined', 'and do');
select pg_temp.act('b');
select ok((public.my_crew() #>> '{crew,is_captain}')::boolean, 'the longest-standing member became captain of the first crew');
select pg_temp.act('a');
select is(public.remove_from_crew('crew_c'), 'removed', 'a captain can remove someone');
select pg_temp.act('c');
select is(public.create_crew('C Side'), 'created', 'who can start their own');
reset role;

-- Names can be reported and taken down ---------------------------------------------
set local role authenticated;
select is(public.report_crew_name((public.my_crew() #>> '{crew,id}')::bigint), 'reported', 'a member can report the name');
select is(public.report_crew_name((select crew_id from public.crew_members where user_id <> auth.uid() limit 1)), 'not_found', 'not another crew''s');
reset role;
insert into public.staff_roles (user_id, role) values (pg_temp.id('f'), 'moderator');
update public.settings set value = 'false' where key = 'staff.require_two_step';
set local role authenticated;
select pg_temp.act('f');
select set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal2"}')::text, true);
select lives_ok($$select public.moderate_crew_name((select crew_id from public.crew_name_reports), true)$$, 'staff take a name down');
select pg_temp.act('c');
select is(public.my_crew() #> '{crew,name}', 'null'::jsonb, 'the crew has no name');
select is(public.notification_inbox() -> 0 ->> 'title', 'Pick a new Crew name', 'and the captain is asked for a new one');
select is(public.rename_crew('C Siders'), 'renamed', 'which they can set');
select lives_ok($$select public.set_note_pref('crew', false)$$, 'crew notes can be switched off');
reset role;
select public.add_note(pg_temp.id('c'), 'crew_joined', '{}');
select is((select count(*)::int from public.player_notifications where user_id = pg_temp.id('c') and kind = 'crew_joined'), 0, 'and then none arrive');

-- Deleting an account ----------------------------------------------------------------
delete from auth.users where id = pg_temp.id('c');
select is((select count(*)::int from public.crews where name = 'C Siders'), 0, 'a crew with nobody left ends');
select * from finish();
rollback;

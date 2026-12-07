begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

-- w1, w2 players; w3 staff. Club A is not a partner, club B is an active partner.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'w1@test.local'),
  ('00000000-0000-0000-0000-0000000000f2', 'w2@test.local'),
  ('00000000-0000-0000-0000-0000000000f3', 'w3@test.local');
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000f3', 'editor');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select slug from public.clubs where tour_ref = 'C001') as a_slug,
                                (select id from public.clubs where tour_ref = 'C002') as b,
                                (select slug from public.clubs where tour_ref = 'C002') as b_slug,
                                (select id from public.clubs where tour_ref = 'C003') as c;
grant select on ids to authenticated, anon;
update public.clubs set partner_status = 'none' where id = (select a from ids);
update public.clubs set partner_status = 'active' where id = (select b from ids);
update public.clubs set status = 'unclaimed', merged_into = null where id in ((select a from ids), (select c from ids));

create function pg_temp.as_player(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;

select ok((select relrowsecurity from pg_class where oid = 'public.club_wants'::regclass), 'club_wants has row level security');

-- ---------- signed out ----------
set local role anon;
select is((public.club_wants_summary((select a_slug from ids)))->>'count', '0', 'anyone can read the tally');
select is((public.club_wants_summary((select a_slug from ids)))->>'open', 'true', 'voting is open on a non-partner');
select throws_ok(format('select public.want_club(%L)', (select a_slug from ids)), '42501', null, 'signed-out players cannot vote');
select is((select count(*)::int from public.club_wants), 0, 'anon reads no votes');
reset role;

-- ---------- voting ----------
select pg_temp.as_player('f1');
select is((public.want_club((select a_slug from ids)))->>'count', '1', 'a vote counts');
select is((public.want_club((select a_slug from ids)))->>'count', '1', 'voting twice still counts once');
select is((public.club_wants_summary((select a_slug from ids)))->>'mine', 'true', 'the player sees their own vote');
select throws_ok(format('select public.want_club(%L)', (select b_slug from ids)), '22023', null,
                 'no voting for a club that is already a partner');
select is((public.club_wants_summary((select b_slug from ids)))->>'open', 'false', 'partners show voting closed');
select throws_ok(format('insert into public.club_wants (club_id, user_id) values (%s, %L)', (select c from ids),
                 '00000000-0000-0000-0000-0000000000f1'), '42501', null, 'no direct inserts');
reset role;

select pg_temp.as_player('f2');
select is((public.want_club((select a_slug from ids)))->>'count', '2', 'a second player adds to the tally');
select is((select count(*)::int from public.club_wants), 1, 'players only read their own votes');
select is((public.want_club((select a_slug from ids), false))->>'count', '1', 'a player can take their vote back');
select is((public.club_wants_summary((select a_slug from ids)))->>'mine', 'false', 'and it shows as not wanted');
select throws_ok('select * from public.most_wanted_clubs()', '42501', null, 'players cannot see the most-wanted list');
select throws_ok(format('select * from public.club_want_counts(array[%s]::bigint[])', (select a from ids)), '42501', null,
                 'players cannot read admin tallies');
reset role;

-- ---------- staff ----------
select pg_temp.as_player('f3');
select is((select wants from public.most_wanted_clubs() where club_id = (select a from ids)), 1, 'staff see the most-wanted list');
select is((select wants from public.club_want_counts(array[(select a from ids)]::bigint[])), 1, 'staff see tallies for a page of clubs');
reset role;

-- ---------- merging duplicates moves the votes ----------
update public.clubs set merged_into = (select c from ids), status = 'rejected' where id = (select a from ids);
select is((select count(*)::int from public.club_wants where club_id = (select c from ids)), 1, 'votes move to the club that is kept');

-- ---------- the club joins: everyone on the list hears about it ----------
update public.clubs set partner_status = 'active' where id = (select c from ids);
select is((select count(*)::int from public.player_notifications where club_id = (select c from ids) and kind = 'club_joined'),
          1, 'wanters get a club-joined notification');
select pg_temp.as_player('f1');
select is(jsonb_array_length(public.my_notifications()), 1, 'the player sees it');
select is(public.my_notifications()->0->>'club_slug', (select slug from public.clubs where id = (select c from ids)),
          'it names the club');
select throws_ok('update public.player_notifications set read_at = now()', '42501', null, 'no direct updates');
reset role;
select pg_temp.as_player('f2');
select is(jsonb_array_length(public.my_notifications()), 0, 'players who took their name off are not told');
reset role;
select pg_temp.as_player('f1');
select public.mark_notifications_read();
select is(jsonb_array_length(public.my_notifications()), 0, 'marked read');
reset role;
select set_config('request.jwt.claims', '', true);
update public.clubs set partner_status = 'paused' where id = (select c from ids);
update public.clubs set partner_status = 'active' where id = (select c from ids);
select is((select count(*)::int from public.player_notifications where club_id = (select c from ids)), 1,
          'pausing and restarting does not notify again');
select ok((select relrowsecurity from pg_class where oid = 'public.player_notifications'::regclass),
          'player_notifications has row level security');

select * from finish();
rollback;

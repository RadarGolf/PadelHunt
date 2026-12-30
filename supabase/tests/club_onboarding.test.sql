begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- o1 = the person the invite was sent to, o2 = someone else using the link, o3 = editor, o4 = a player.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'owner@club.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'other@gmail.test'),
  ('00000000-0000-0000-0000-0000000000e3', 'editor@test.local'),
  ('00000000-0000-0000-0000-0000000000e4', 'player@test.local');
insert into public.staff_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000e3', 'editor');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a,
                                (select slug from public.clubs where tour_ref = 'C001') as a_slug;
create temp table tok (who text primary key, token text);
grant select on ids to authenticated, anon, service_role;
grant select, insert on tok to authenticated, anon;
update public.clubs set partner_status = 'none', status = 'unclaimed', merged_into = null where id = (select a from ids);
insert into public.club_wants (club_id, user_id) values ((select a from ids), '00000000-0000-0000-0000-0000000000e4');

create function pg_temp.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;

select ok((select relrowsecurity from pg_class where oid = 'public.club_invites'::regclass), 'club_invites has row level security');
select ok((select relrowsecurity from pg_class where oid = 'public.club_subscriptions'::regclass), 'club_subscriptions has row level security');

-- ---------- making invites ----------
select pg_temp.as_user('e4');
select throws_ok(format('select public.create_club_invite(%s, %L)', (select a from ids), 'owner@club.test'), '42501', null,
                 'players cannot make invites');
reset role;

select pg_temp.as_user('e3');
insert into tok values ('main', public.create_club_invite((select a from ids), 'Owner@Club.test', 'Jordan'));
select is(char_length((select token from tok where who = 'main')), 24, 'staff get a 24-character link token');
select throws_ok('select public.invite_token_hash(''x'')', '42501', null, 'the hash helper is internal');
reset role;
select is((select count(*)::int from public.club_invites where token_hash = public.invite_token_hash((select token from tok where who = 'main'))),
          1, 'only a hash of the token is stored');
select is((select count(*)::int from public.club_invites where convert_to((select token from tok where who = 'main'), 'UTF8') = token_hash),
          0, 'the token itself is not stored');

-- ---------- the link, signed out ----------
set local role anon;
select is((public.invite_preview((select token from tok where who = 'main')))->'club'->>'slug', (select a_slug from ids),
          'the link shows its club');
select is((public.invite_preview((select token from tok where who = 'main')))->>'wants', '1', 'and the wants tally');
select is((public.invite_preview((select token from tok where who = 'main')))->>'email', 'Owner@Club.test', 'and the address it went to');
select is((public.invite_preview((select token from tok where who = 'main')))->>'state', 'open', 'it is open');
select is(public.invite_preview('not-a-real-token'), null, 'a made-up token shows nothing');
select throws_ok('select count(*) from public.club_invites', '42501', null, 'anon cannot read invites');
select throws_ok('select public.accept_club_invite(''x'', ''Jo'', ''Owner'')', '42501', null, 'signed-out people cannot accept');
reset role;
select isnt((select opened_at from public.club_invites limit 1), null, 'opening the link is recorded');

-- ---------- someone else uses the link: becomes a claim ----------
select pg_temp.as_user('e2');
select is((public.accept_club_invite((select token from tok where who = 'main'), 'Sam Other', 'Coach'))->>'result', 'review',
          'a different email goes to staff review');
select is((select count(*)::int from public.club_members), 0, 'and does not join the club');
select is((select count(*)::int from public.club_invites), 0, 'players cannot read invites');
reset role;
select is((select status::text from public.club_claims where user_id = '00000000-0000-0000-0000-0000000000e2'), 'pending',
          'a pending claim is created');

-- ---------- the right person ----------
select pg_temp.as_user('e1');
select throws_ok(format('select public.accept_club_invite(%L, %L, %L)', (select token from tok where who = 'main'), 'J', 'Owner'),
                 'P0001', null, 'name and role are needed');
select is((public.accept_club_invite((select token from tok where who = 'main'), 'Jordan Ellis', 'Owner'))->>'result', 'joined',
          'the invited email joins straight away');
select ok(public.is_club_member((select a from ids)), 'as a club member');
select is((public.invite_preview((select token from tok where who = 'main')))->>'member', 'true', 'the link knows they are in');
select is(public.club_tier((select a from ids)), 'inactive', 'no plan yet');
select throws_ok(format('select public.choose_club_plan(%s, %L, %L)', (select a from ids), 'gold', 'month'), 'P0001', null,
                 'the founding deal needs the contract agreed');
select is((public.choose_club_plan((select a from ids), 'gold', 'month', true))->>'founding', 'true', 'monthly gets the founding deal');
select is((public.choose_club_plan((select a from ids), 'gold', 'year', true))->>'founding', 'true', 'so does yearly');
select isnt((select contract_agreed_at from public.club_subscriptions where club_id = (select a from ids)), null, 'and the agreement is recorded');
select is((select status from public.club_subscriptions where club_id = (select a from ids)), 'pending', 'the plan waits for payment');
select throws_ok(format('update public.club_subscriptions set status = %L', 'active'), '42501', null,
                 'clubs cannot mark themselves paid');
select throws_ok(format('select public.apply_stripe_subscription(%s, %L, %L, %L, %L, %L)', (select a from ids), 'gold', 'year', 'active', 'cus', 'sub'),
                 '42501', null, 'only the Stripe webhook can activate a plan');
reset role;
select is((select status::text from public.clubs where id = (select a from ids)), 'claimed', 'the club is claimed');

select pg_temp.as_user('e4');
select throws_ok(format('select public.choose_club_plan(%s, %L, %L)', (select a from ids), 'basic', 'month'), '42501', null,
                 'other players cannot pick a plan');
select is((select count(*)::int from public.club_subscriptions), 0, 'or read it');
reset role;

-- ---------- Stripe says paid ----------
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select public.apply_stripe_subscription((select a from ids), 'gold', 'year', 'active', 'cus_1', 'sub_1', now() + interval '1 year', now(), now() + interval '1 year');
reset role;
select isnt((select ends_at from public.club_subscriptions where club_id = (select a from ids)), null, 'a stopped renewal is recorded');
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select public.apply_stripe_subscription((select a from ids), 'gold', 'year', 'active', 'cus_1', 'sub_1', now() + interval '1 year');
reset role;
select is((select ends_at from public.club_subscriptions where club_id = (select a from ids)), null, 'and cleared when the club stays');
select isnt((select started_at from public.club_subscriptions where club_id = (select a from ids)), null, 'the start date is kept');
select ok((select founding from public.club_subscriptions where club_id = (select a from ids)), 'and it is still a founding club');
select is(public.club_tier((select a from ids)), 'gold', 'paid: the club is Gold');
select is((select partner_status::text from public.clubs where id = (select a from ids)), 'active', 'and collectable');
select is((select count(*)::int from public.player_notifications where club_id = (select a from ids) and kind = 'club_joined'), 1,
          'players who wanted it are told');

select * from finish();
rollback;

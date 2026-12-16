begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'one@push.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'two@push.test');
create temp table ids as select (select id from public.clubs where tour_ref = 'C001') as a;
grant select on ids to authenticated;

select ok((select relrowsecurity from pg_class where oid = 'public.push_tokens'::regclass), 'push tokens have row level security');
set local role anon;
select throws_ok($$ select * from public.push_tokens $$, '42501', null, 'anon cannot read push tokens');
select throws_ok($$ select public.register_push_token('ExpoPushToken[abcdefghij]', 'ios') $$, '42501', null, 'anon cannot register');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select lives_ok($$ select public.register_push_token('ExpoPushToken[abcdefghij]', 'ios') $$, 'a player registers their phone');
select throws_ok($$ select public.register_push_token('not a token', 'ios') $$, '23514', null, 'junk tokens are refused');
select throws_ok($$ insert into public.push_tokens (token, user_id, platform) values ('ExpoPushToken[zzzzzzzzzz]', auth.uid(), 'ios') $$,
                 '42501', null, 'players cannot write the table directly');
select is((select count(*)::int from public.push_tokens), 1, 'they see their own token');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}';
select is((select count(*)::int from public.push_tokens), 0, 'but nobody else sees it');
select throws_ok($$ select * from public.push_outbox $$, '42501', null, 'players cannot read the outbox');
reset role;
set local request.jwt.claims = '{}';

-- A club the player wanted joins.
insert into public.player_notifications (user_id, kind, club_id)
values ('00000000-0000-0000-0000-0000000000e1', 'club_joined', (select a from ids)),
       ('00000000-0000-0000-0000-0000000000e2', 'club_joined', (select a from ids));
select is((select msg ->> 'url' from public.push_outbox),
          '/club/' || (select slug from public.clubs where id = (select a from ids)), 'the push opens the club');
select is(public.send_pushes(), 1, 'one push goes, to the only player with a phone');
select is((select count(*)::int from public.player_notifications where pushed_at is null
           and user_id in ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2')), 0,
          'and both notes are closed off');

select * from finish();
rollback;

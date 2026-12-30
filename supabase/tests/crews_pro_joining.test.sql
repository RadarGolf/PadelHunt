begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- a has Pro and a Crew; b is Free; c has Pro. Both are a's friends. d is Free with a Crew from before.
create function pg_temp.id(who text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000000c7' || lpad(ascii(who)::text, 3, '0'))::uuid $$;
create function pg_temp.act(who text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(who), 'role', 'authenticated')::text, true) $$;
insert into auth.users (id, email) select pg_temp.id(x), 'cpj-' || x || '@test.local' from unnest(array['a','b','c','d']) x;
update public.profiles p set handle = 'cpj_' || x, is_public = true from unnest(array['a','b','c','d']) x where p.id = pg_temp.id(x);
insert into public.friendships (requester, addressee, status, accepted_at) select pg_temp.id('a'), pg_temp.id(x), 'accepted', now() from unnest(array['b','c','d']) x;
insert into public.pro_memberships (user_id, status, source) select pg_temp.id(x), 'active', 'staff' from unnest(array['a','c']) x;
create function pg_temp.crew(who text) returns bigint language sql as $$ select public.crew_of(pg_temp.id(who)) $$;

-- Off: everyone can.
select is((select value from public.settings where key = 'crew.pro_only'), 'false'::jsonb, 'the switch is still off');
select pg_temp.act('d'); select is(public.create_crew('Free Starters'), 'created', 'off: a Free player can start a Crew');

-- On.
update public.settings set value = 'true' where key = 'crew.pro_only';
select pg_temp.act('b'); select is(public.create_crew('Free Again'), 'pro', 'on: starting one needs Pro');
select is(pg_temp.crew('b'), null, 'and nothing was made');
select pg_temp.act('a'); select is(public.create_crew('Pro Starters'), 'created', 'a Pro player can');
select is(public.invite_to_crew('cpj_' || x), 'invited', x || ' is invited') from unnest(array['b','c','d']) x;
select pg_temp.act('b'); select is(public.respond_crew_invite(pg_temp.crew('a'), true), 'pro', 'a Free player can''t join by invite');
select is(public.respond_crew_invite(pg_temp.crew('a'), false), 'declined', 'but can say no');
select pg_temp.act('d'); select is(public.respond_crew_invite(pg_temp.crew('a'), true, true), 'pro', 'or swap into one');
select isnt(pg_temp.crew('d'), null, 'someone already in a Crew stays in it');
select pg_temp.act('c'); select is(public.respond_crew_invite(pg_temp.crew('a'), true), 'joined', 'a Pro player joins');
select ok(not has_function_privilege('authenticated', 'public.crew_join_block(uuid, bigint)', 'execute'), 'the check isn''t open to players');

select * from finish();
rollback;

-- Crews (Sam, 27 Dec 2026): a small named group of hunters, separate from the friends list.
-- Players pick their own crew name; rude names are blocked. Friends can be invited, nobody else.
-- Leaving keeps the old row (left_at), because Crew Quests count the scans made while in the crew.

insert into public.settings (key, value, description, is_public) values
  ('crew.max_members', '8', 'Most hunters in one crew', true),
  ('crew.rejoin_days', '7', 'Days before a player can go back to a crew they were in. Joining a different crew has no wait.', true)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- The name filter. The words are data, so staff can add to them without a release.
-- ---------------------------------------------------------------------------
create table public.name_words (
  word text primary key check (word ~ '^[a-z]{2,30}$'),
  -- anywhere: blocked inside other words too. word: only as a whole word (so Essex and Arsenal are fine).
  -- allowed: a harmless word that contains a blocked one (Scunthorpe). reserved: would look official.
  kind text not null check (kind in ('anywhere', 'word', 'allowed', 'reserved')),
  created_at timestamptz not null default now()
);
alter table public.name_words enable row level security;
create policy name_words_staff on public.name_words for all
  using (public.has_staff_role(array['moderator']::public.staff_role[]))
  with check (public.has_staff_role(array['moderator']::public.staff_role[]));
revoke all on public.name_words from anon;
create trigger audit_name_words after insert or update or delete on public.name_words
  for each row execute function public.write_audit();

insert into public.name_words (word, kind)
select w, 'anywhere' from unnest(string_to_array(
  'fuck,cunt,shit,wank,twat,nigger,nigga,faggot,bitch,bastard,slut,whore,retard,spastic,tranny,bollock,bellend,knobhead,'
  'dickhead,arsehole,asshole,jizz,dildo,penis,vagina,pussy,porn,paedo,hitler,nazi,rapist', ',')) w
union all select w, 'word' from unnest(string_to_array(
  'fag,paki,prick,slag,cock,dick,arse,ass,tit,tits,cum,sex,sexy,rape,raper,nonce,pedo,spic,chink,gook,kike,coon,wog,kkk,'
  'knob,minge,fanny,bugger,piss,crap,anal,anus,spaz,mong', ',')) w
union all select w, 'allowed' from unnest(string_to_array(
  'scunthorpe,mishit,swank,penistone,snigger,sniggering,therapist,matsushita', ',')) w
union all select w, 'reserved' from unnest(string_to_array(
  'padelhunt,official,admin,moderator', ',')) w;

/**
 * What is wrong with a name a player typed: null when it is fine, otherwise 'length', 'characters',
 * 'blocked' or 'reserved'. Sees through repeated letters (fuuuck), numbers for letters (sh1t),
 * accents and spaced-out letters (f u c k).
 */
create or replace function public.name_problem(name text, max_length integer default 20)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  n text := btrim(regexp_replace(coalesce(name, ''), '\s+', ' ', 'g'));
  plain text;
  tokens text[];
  token text;
  run text := '';
  w record;
begin
  if char_length(n) not between 2 and max_length then return 'length'; end if;
  -- Plain letters, numbers and a little punctuation. Look-alike letters from other alphabets are out.
  if n !~ '^[A-Za-zÀ-ÖØ-öø-ÿ0-9 &''’!.\-]+$' or n !~ '[A-Za-zÀ-ÖØ-öø-ÿ]' then return 'characters'; end if;
  plain := lower(translate(n, 'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöøùúûüýÿ',
                                'AAAAAACEEEEIIIINOOOOOOUUUUYaaaaaaceeeeiiiinoooooouuuuyy'));
  plain := translate(regexp_replace(plain, '[''’]', '', 'g'), '013456789!', 'oieasgtbgi');
  -- Whole tokens, plus any run of single letters joined up.
  foreach token in array regexp_split_to_array(plain, '[^a-z]+') || array[''] loop
    if char_length(token) = 1 then
      run := run || token;
    else
      if char_length(run) > 1 then tokens := tokens || run; end if;
      run := '';
      if token <> '' then tokens := tokens || token; end if;
    end if;
  end loop;
  foreach token in array coalesce(tokens, '{}') loop
    for w in select x.word from public.name_words x where x.kind = 'allowed' loop
      token := replace(token, w.word, ' ');
    end loop;
    for w in select x.kind, regexp_replace(x.word, '(.)', '\1+', 'g') as pattern
               from public.name_words x where x.kind <> 'allowed' order by x.kind loop
      if token ~ (case when w.kind = 'anywhere' then w.pattern else '^' || w.pattern || '(e?[sz]+)?$' end) then
        return case when w.kind = 'reserved' then 'reserved' else 'blocked' end;
      end if;
    end loop;
  end loop;
  return null;
end $$;
revoke execute on function public.name_problem(text, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables. Everything is read and written through the functions below.
-- ---------------------------------------------------------------------------
create table public.crews (
  id bigint generated always as identity primary key,
  -- Null after staff remove a name: the app says "Your crew" until the captain picks a new one.
  name text check (name is null or char_length(name) between 2 and 20),
  captain uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index crews_captain_idx on public.crews (captain);
create trigger crews_updated_at before update on public.crews
  for each row execute function public.set_updated_at();

create table public.crew_members (
  id bigint generated always as identity primary key,
  crew_id bigint not null references public.crews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  removed boolean not null default false,   -- taken out by the captain, so no wait before joining another
  check (left_at is null or left_at >= joined_at)
);
-- One crew at a time, so one scan can never count for two crews.
create unique index crew_members_one_crew on public.crew_members (user_id) where left_at is null;
create index crew_members_crew_idx on public.crew_members (crew_id, joined_at);
create index crew_members_user_idx on public.crew_members (user_id, left_at);

create table public.crew_invites (
  crew_id bigint not null references public.crews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  invited_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (crew_id, user_id)
);
create index crew_invites_user_idx on public.crew_invites (user_id);
create index crew_invites_by_idx on public.crew_invites (invited_by);

create table public.crew_name_reports (
  id bigint generated always as identity primary key,
  crew_id bigint not null references public.crews (id) on delete cascade,
  name text not null,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'upheld', 'dismissed')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (crew_id, name, reporter_id)
);
create index crew_name_reports_reporter_idx on public.crew_name_reports (reporter_id);
create index crew_name_reports_decided_idx on public.crew_name_reports (decided_by);

/** The crew a player is in now, or null. */
create or replace function public.crew_of(player uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select crew_id from public.crew_members where user_id = player and left_at is null;
$$;
revoke execute on function public.crew_of(uuid) from public, anon, authenticated;

/** My own crew's id, safe to use in row rules. */
create or replace function public.my_crew_id()
returns bigint language sql stable security definer set search_path = '' as $$
  select crew_id from public.crew_members where user_id = (select auth.uid()) and left_at is null;
$$;
revoke execute on function public.my_crew_id() from public, anon;
grant execute on function public.my_crew_id() to authenticated;

alter table public.crews enable row level security;
alter table public.crew_members enable row level security;
alter table public.crew_invites enable row level security;
alter table public.crew_name_reports enable row level security;
create policy crews_read on public.crews for select
  using (id = (select public.my_crew_id()) or public.has_staff_role());
create policy crew_members_read on public.crew_members for select
  using ((crew_id = (select public.my_crew_id()) and left_at is null)
         or user_id = (select auth.uid()) or public.has_staff_role());
create policy crew_invites_read on public.crew_invites for select
  using (user_id = (select auth.uid()) or crew_id = (select public.my_crew_id()) or public.has_staff_role());
create policy crew_name_reports_read on public.crew_name_reports for select
  using (public.has_staff_role(array['moderator']::public.staff_role[]));
revoke all on public.crews, public.crew_members, public.crew_invites, public.crew_name_reports from anon;
revoke insert, update, delete on public.crews, public.crew_members, public.crew_invites, public.crew_name_reports
  from authenticated;

/** Keeps a crew sound after someone goes: a crew with nobody left ends, and a crew always has a captain. */
create or replace function public.tidy_crew(target_crew bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.crews c where c.id = target_crew
     and not exists (select 1 from public.crew_members m where m.crew_id = c.id and m.left_at is null);
  update public.crews c
     set captain = (select m.user_id from public.crew_members m where m.crew_id = c.id and m.left_at is null
                    order by m.joined_at, m.id limit 1)
   where c.id = target_crew
     and not exists (select 1 from public.crew_members m
                     where m.crew_id = c.id and m.left_at is null and m.user_id = c.captain);
end $$;
revoke execute on function public.tidy_crew(bigint) from public, anon, authenticated;

-- A deleted account takes its crew row with it.
create or replace function public.crew_members_tidy()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.left_at is null then perform public.tidy_crew(old.crew_id); end if;
  return null;
end $$;
revoke execute on function public.crew_members_tidy() from public, anon, authenticated;
create trigger crew_members_tidy after delete on public.crew_members
  for each row execute function public.crew_members_tidy();

-- ---------------------------------------------------------------------------
-- Notes: crew and game notes join the existing inbox and pushes, with a switch for each.
-- ---------------------------------------------------------------------------
alter table public.push_prefs add column crew boolean not null default true,
                              add column games boolean not null default true;

alter table public.player_notifications drop constraint player_notifications_kind_check;
alter table public.player_notifications add constraint player_notifications_kind_check
  check (kind in ('club_joined', 'prize_held', 'prize_expiring', 'prize_released',
                  'crown_won', 'crown_on_board', 'crown_nudge', 'report_fixed',
                  'crew_invite', 'crew_joined', 'crew_quest_done', 'crew_name_removed',
                  'game_invite', 'game_interest', 'game_in', 'game_out', 'game_changed', 'game_cancelled', 'game_tomorrow'));

/** Adds a crew or game note, unless the player has switched that kind off. */
create or replace function public.add_note(player uuid, note_kind text, details jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.player_notifications (user_id, kind, extra)
  select player, note_kind, details
   where player is not null
     and not exists (select 1 from public.push_prefs p where p.user_id = player
                     and ((note_kind like 'crew%' and not p.crew) or (note_kind like 'game%' and not p.games)));
$$;
revoke execute on function public.add_note(uuid, text, jsonb) from public, anon, authenticated;

/** Turn crew or game notes on or off. */
create or replace function public.set_note_pref(topic text, wanted boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if topic not in ('crew', 'games', 'crown') then raise exception 'Unknown setting' using errcode = 'P0001'; end if;
  insert into public.push_prefs (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  update public.push_prefs set crew = case when topic = 'crew' then wanted else crew end,
                               games = case when topic = 'games' then wanted else games end,
                               crown = case when topic = 'crown' then wanted else crown end,
                               updated_at = now()
   where user_id = auth.uid();
end $$;
revoke execute on function public.set_note_pref(text, boolean) from public, anon;
grant execute on function public.set_note_pref(text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- What players can do. Every function answers with a short word the app turns into a sentence.
-- ---------------------------------------------------------------------------

/** True when a player left this crew less than a week ago, so they can't go back to it yet. */
create or replace function public.crew_left_lately(player uuid, target_crew bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crew_members m where m.user_id = player and m.crew_id = target_crew
                   and m.left_at > now() - make_interval(days => public.setting_int('crew.rejoin_days', 7)));
$$;
revoke execute on function public.crew_left_lately(uuid, bigint) from public, anon, authenticated;

/** Why this player can't join a crew right now, or null. */
create or replace function public.crew_join_block(player uuid, target_crew bigint)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.profiles where id = player and held_at is not null) then 'held'
    when public.crew_left_lately(player, target_crew) then 'wait'
    when public.crew_of(player) is not null then 'already_in_crew'
  end;
$$;
revoke execute on function public.crew_join_block(uuid, bigint) from public, anon, authenticated;

/** Is this name OK? For checking as the player types. */
create or replace function public.check_crew_name(crew_name text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(public.name_problem(crew_name, 20), 'ok');
$$;
revoke execute on function public.check_crew_name(text) from public, anon;
grant execute on function public.check_crew_name(text) to authenticated;

/** Start a crew. Returns 'created', or why not. */
create or replace function public.create_crew(crew_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  problem text;
  new_crew bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  problem := coalesce(public.crew_join_block(uid, null), public.name_problem(crew_name, 20));
  if problem is not null then return problem; end if;
  insert into public.crews (name, captain) values (btrim(regexp_replace(crew_name, '\s+', ' ', 'g')), uid)
  returning id into new_crew;
  begin
    insert into public.crew_members (crew_id, user_id) values (new_crew, uid);
  exception when unique_violation then   -- tapped twice
    delete from public.crews where id = new_crew;
    return 'already_in_crew';
  end;
  delete from public.crew_invites where user_id = uid;
  return 'created';
end $$;
revoke execute on function public.create_crew(text) from public, anon;
grant execute on function public.create_crew(text) to authenticated;

/** The captain renames the crew. */
create or replace function public.rename_crew(crew_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  problem text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.crews where id = public.crew_of(uid) and captain = uid) then return 'not_captain'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then return 'held'; end if;
  problem := public.name_problem(crew_name, 20);
  if problem is not null then return problem; end if;
  update public.crews set name = btrim(regexp_replace(crew_name, '\s+', ' ', 'g')) where id = public.crew_of(uid);
  return 'renamed';
end $$;
revoke execute on function public.rename_crew(text) from public, anon;
grant execute on function public.rename_crew(text) to authenticated;

/** Invite a friend. Only friends can be invited, so strangers can't reach a player this way. */
create or replace function public.invite_to_crew(target_handle text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine bigint;
  other uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then return 'held'; end if;
  mine := public.crew_of(uid);
  if mine is null then return 'no_crew'; end if;
  perform 1 from public.crews where id = mine for update;
  select id into other from public.profiles where handle = ltrim(btrim(target_handle), '@')::extensions.citext;
  if other is null or not other = any (public.friend_ids(uid)) then return 'not_friends'; end if;
  if public.crew_of(other) = mine then return 'already_here'; end if;
  -- Someone in another crew can be invited: they leave that one if they accept.
  if public.crew_left_lately(other, mine) then return 'wait'; end if;
  if (select count(*) from public.crew_members where crew_id = mine and left_at is null)
     + (select count(*) from public.crew_invites where crew_id = mine) >= public.setting_int('crew.max_members', 8) then
    return 'full';
  end if;
  insert into public.crew_invites (crew_id, user_id, invited_by) values (mine, other, uid) on conflict do nothing;
  if not found then return 'already_invited'; end if;
  perform public.add_note(other, 'crew_invite', jsonb_build_object('crew_id', mine, 'by', uid));
  return 'invited';
end $$;
revoke execute on function public.invite_to_crew(text) from public, anon;
grant execute on function public.invite_to_crew(text) to authenticated;

/** Take back an invite (the captain, or whoever sent it). */
create or replace function public.cancel_crew_invite(target_handle text)
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  delete from public.crew_invites i using public.profiles p, public.crews c
   where p.id = i.user_id and p.handle = ltrim(btrim(target_handle), '@')::extensions.citext
     and c.id = i.crew_id and c.id = public.crew_of(uid) and uid in (c.captain, i.invited_by);
  return case when found then 'cancelled' else 'not_found' end;
end $$;
revoke execute on function public.cancel_crew_invite(text) from public, anon;
grant execute on function public.cancel_crew_invite(text) to authenticated;

/** Answer a crew invite. "switch" leaves the crew the player is in now, in the same step. */
create or replace function public.respond_crew_invite(crew bigint, accept boolean, switch boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  leaving bigint;
  problem text;
  m record;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if accept and switch and public.crew_of(uid) is distinct from crew
     and exists (select 1 from public.crew_invites where crew_id = crew and user_id = uid) then leaving := public.crew_of(uid); end if;
  -- Locked in id order, so two people swapping crews at once can't block each other.
  perform 1 from public.crews where id in (crew, leaving) order by id for update;
  if not exists (select 1 from public.crew_invites where crew_id = crew and user_id = uid) then return 'not_found'; end if;
  if not accept then
    delete from public.crew_invites where crew_id = crew and user_id = uid;
    return 'declined';
  end if;
  problem := public.crew_join_block(uid, crew);
  if problem is not null and not (problem = 'already_in_crew' and leaving is not null) then return problem; end if;
  if (select count(*) from public.crew_members where crew_id = crew and left_at is null)
     >= public.setting_int('crew.max_members', 8) then return 'full'; end if;
  if leaving is not null then
    update public.crew_members set left_at = now() where crew_id = leaving and user_id = uid and left_at is null;
    perform public.tidy_crew(leaving);
  end if;
  begin
    insert into public.crew_members (crew_id, user_id) values (crew, uid);
  exception when unique_violation then
    return 'already_in_crew';
  end;
  delete from public.crew_invites where user_id = uid;
  for m in select user_id from public.crew_members where crew_id = crew and left_at is null and user_id <> uid loop
    perform public.add_note(m.user_id, 'crew_joined', jsonb_build_object('crew_id', crew, 'by', uid));
  end loop;
  return 'joined';
end $$;
revoke execute on function public.respond_crew_invite(bigint, boolean, boolean) from public, anon;
grant execute on function public.respond_crew_invite(bigint, boolean, boolean) to authenticated;

create or replace function public.leave_crew()
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine bigint := public.crew_of(uid);
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if mine is null then return 'no_crew'; end if;
  perform 1 from public.crews where id = mine for update;
  update public.crew_members set left_at = now() where crew_id = mine and user_id = uid and left_at is null;
  perform public.tidy_crew(mine);
  return 'left';
end $$;
revoke execute on function public.leave_crew() from public, anon;
grant execute on function public.leave_crew() to authenticated;

/** The captain takes someone out of the crew. */
create or replace function public.remove_from_crew(target_handle text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine bigint := public.crew_of(uid);
  other uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  perform 1 from public.crews where id = mine and captain = uid for update;
  if not found then return 'not_captain'; end if;
  select id into other from public.profiles where handle = ltrim(btrim(target_handle), '@')::extensions.citext;
  if other = uid then return 'self'; end if;
  update public.crew_members set left_at = now(), removed = true
   where crew_id = mine and user_id = other and left_at is null;
  return case when found then 'removed' else 'not_found' end;
end $$;
revoke execute on function public.remove_from_crew(text) from public, anon;
grant execute on function public.remove_from_crew(text) to authenticated;

/** Hand the captain's badge to someone else in the crew. */
create or replace function public.make_captain(target_handle text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine bigint := public.crew_of(uid);
  other uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  perform 1 from public.crews where id = mine and captain = uid for update;
  if not found then return 'not_captain'; end if;
  select m.user_id into other from public.crew_members m join public.profiles p on p.id = m.user_id
   where m.crew_id = mine and m.left_at is null and p.handle = ltrim(btrim(target_handle), '@')::extensions.citext;
  if other is null then return 'not_found'; end if;
  update public.crews set captain = other where id = mine;
  return 'done';
end $$;
revoke execute on function public.make_captain(text) from public, anon;
grant execute on function public.make_captain(text) to authenticated;

/** Report a crew's name. For people in the crew or invited to it, who are the only ones who see it. */
create or replace function public.report_crew_name(crew bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  current_name text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if crew is distinct from public.crew_of(uid)
     and not exists (select 1 from public.crew_invites where crew_id = crew and user_id = uid) then return 'not_found'; end if;
  select name into current_name from public.crews where id = crew;
  if current_name is null then return 'not_found'; end if;
  insert into public.crew_name_reports (crew_id, name, reporter_id) values (crew, current_name, uid) on conflict do nothing;
  return case when found then 'reported' else 'already_reported' end;
end $$;
revoke execute on function public.report_crew_name(bigint) from public, anon;
grant execute on function public.report_crew_name(bigint) to authenticated;

/** Staff keep or remove a crew's name. Removing it asks the captain for a new one. */
create or replace function public.moderate_crew_name(crew bigint, remove boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare cap uuid;
begin
  if not public.has_staff_role(array['moderator']::public.staff_role[]) then
    raise exception 'Moderators only' using errcode = '42501';
  end if;
  select captain into cap from public.crews where id = crew;
  if not found then raise exception 'Not found' using errcode = 'P0002'; end if;
  update public.crew_name_reports set status = case when remove then 'upheld' else 'dismissed' end,
                                      decided_by = auth.uid(), decided_at = now()
   where crew_id = crew and status = 'open';
  if remove then
    update public.crews set name = null where id = crew;
    perform public.add_note(cap, 'crew_name_removed', jsonb_build_object('crew_id', crew));
  end if;
end $$;
revoke execute on function public.moderate_crew_name(bigint, boolean) from public, anon;
grant execute on function public.moderate_crew_name(bigint, boolean) to authenticated;

/** Weeks in a row in which somebody in the crew scanned. This week counts once someone has. */
create or replace function public.crew_streak(target_crew bigint)
returns integer language sql stable security definer set search_path = '' as $$
  with weeks as (
    select distinct date_trunc('week', s.scan_day)::date as wk
      from public.crew_members m
      join public.scans s on s.user_id = m.user_id and not s.flagged and s.scanned_at >= m.joined_at
                         and (m.left_at is null or s.scanned_at < m.left_at)
     where m.crew_id = target_crew
  ), runs as (
    select wk, wk + 7 * (row_number() over (order by wk desc))::int as grp from weeks
  )
  select coalesce((select count(*)::int from runs
                    where grp = (select grp from runs order by wk desc limit 1)
                      and (select max(wk) from weeks)
                          >= date_trunc('week', (now() at time zone 'Europe/London'))::date - 7), 0);
$$;
revoke execute on function public.crew_streak(bigint) from public, anon, authenticated;

/** Everything the crew page needs, or {"crew": null, "invites": [...]} for a player without one. */
create or replace function public.my_crew()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine bigint;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  mine := public.crew_of(uid);
  return jsonb_build_object(
    'crew', (
      select jsonb_build_object(
        'id', c.id, 'name', c.name, 'is_captain', c.captain = uid,
        'max', public.setting_int('crew.max_members', 8),
        'streak', public.crew_streak(c.id),
        'clubs', (select count(distinct s.club_id)::int from public.crew_members m
                    join public.scans s on s.user_id = m.user_id and not s.flagged
                   where m.crew_id = c.id and m.left_at is null),
        'members', (
          select jsonb_agg(jsonb_build_object(
                   'handle', p.handle::text, 'name', p.display_name, 'me', p.id = uid, 'captain', p.id = c.captain,
                   'head_path', l.head_path, 'full_path', l.avatar_path,
                   'level', coalesce(pp.level, 1),
                   'clubs', (select count(distinct club_id)::int from public.scans where user_id = p.id and not flagged))
                 order by m.joined_at, m.id)
            from public.crew_members m
            join public.profiles p on p.id = m.user_id
            left join public.player_looks l on l.user_id = p.id
            left join public.player_progress pp on pp.user_id = p.id
           where m.crew_id = c.id and m.left_at is null),
        'invited', coalesce((
          select jsonb_agg(jsonb_build_object('handle', p.handle::text, 'name', p.display_name, 'head_path', l.head_path,
                                              'can_cancel', uid in (c.captain, i.invited_by)) order by i.created_at)
            from public.crew_invites i join public.profiles p on p.id = i.user_id
            left join public.player_looks l on l.user_id = p.id
           where i.crew_id = c.id), '[]'::jsonb),
        -- Friends of mine who left less than a week ago, and when they can come back.
        'away', coalesce((
          select jsonb_agg(jsonb_build_object('handle', p.handle::text, 'back_on', (x.back at time zone 'Europe/London')::date) order by x.back)
            from (select m.user_id, max(m.left_at) + make_interval(days => public.setting_int('crew.rejoin_days', 7)) as back
                    from public.crew_members m where m.crew_id = c.id and m.left_at is not null group by m.user_id) x
            join public.profiles p on p.id = x.user_id
           where x.back > now() and x.user_id = any (public.friend_ids(uid)) and public.crew_of(x.user_id) is distinct from c.id), '[]'::jsonb))
      from public.crews c where c.id = mine),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object('crew_id', c.id, 'name', c.name, 'by', p.handle::text, 'by_name', p.display_name,
                                          'max', public.setting_int('crew.max_members', 8),
                                          'people', (select jsonb_agg(jsonb_build_object('handle', mp.handle::text, 'name', mp.display_name,
                                                                                         'head_path', l.head_path, 'full_path', l.avatar_path)
                                                                      order by m.joined_at, m.id)
                                                       from public.crew_members m join public.profiles mp on mp.id = m.user_id
                                                       left join public.player_looks l on l.user_id = m.user_id
                                                      where m.crew_id = c.id and m.left_at is null),
                                          'members', (select count(*)::int from public.crew_members m
                                                       where m.crew_id = c.id and m.left_at is null)) order by i.created_at desc)
        from public.crew_invites i join public.crews c on c.id = i.crew_id
        join public.profiles p on p.id = i.invited_by
       where i.user_id = uid), '[]'::jsonb));
end $$;
revoke execute on function public.my_crew() from public, anon;
grant execute on function public.my_crew() to authenticated;

/** Your friends, for picking who to invite to a crew or a game: what a friend can already see on their profile. */
create or replace function public.friend_picks()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'handle', p.handle::text, 'name', p.display_name, 'head_path', l.head_path, 'level', coalesce(pp.level, 1),
             'clubs', (select count(distinct s.club_id)::int from public.scans s where s.user_id = p.id and not s.flagged),
             'mate', public.crew_of(p.id) is not null and public.crew_of(p.id) = public.crew_of(uid),
             'other_crew', public.crew_of(p.id) is not null and public.crew_of(p.id) is distinct from public.crew_of(uid))
           order by (public.crew_of(p.id) is not null and public.crew_of(p.id) = public.crew_of(uid)) desc, lower(coalesce(p.display_name, p.handle::text)))
      from public.profiles p
      left join public.player_looks l on l.user_id = p.id
      left join public.player_progress pp on pp.user_id = p.id
     where p.handle is not null and p.id <> uid
       and (p.id = any (public.friend_ids(uid)) or public.crew_of(p.id) = public.crew_of(uid))), '[]'::jsonb);
end $$;
revoke execute on function public.friend_picks() from public, anon;
grant execute on function public.friend_picks() to authenticated;

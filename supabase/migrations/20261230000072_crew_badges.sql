-- Crew badges (Sam, 30 Dec 2026): the captain picks the initials, and the shape and metal change every 3 Levels.
-- 30 Levels instead of 10, so there is more to climb. Every Crew keeps its XP: each old Level sits at or above
-- the same XP as before, so nobody goes down a Level or loses a banner colour.

alter table public.crews add column initials text check (initials ~ '^[A-Z0-9]{1,3}$');
comment on column public.crews.initials is 'On the Crew badge. Null until the captain picks some: the badge uses the first letters of the name.';

-- Short words that only matter when the whole name is three letters.
insert into public.name_words (word, kind)
select w, 'word' from unnest(string_to_array('fuk,fck,fuc,fux,wnk,sht,cnt,nig,fgt,dik,vag,hiv', ',')) w on conflict do nothing;

delete from public.crew_levels;
insert into public.crew_levels (level, xp, unlock, banners) values
  (1, 0, null, '{ember}'), (2, 50, 'A star on your Crew badge', '{}'), (3, 200, 'A second star on your badge', '{}'),
  (4, 400, 'A bronze Crew badge', '{}'), (5, 700, 'A star on your Crew badge', '{}'), (6, 1050, 'A second star on your badge', '{}'),
  (7, 1500, 'A silver Crew badge', '{}'), (8, 2000, 'A star and a banner colour', '{ocean}'), (9, 2600, 'A second star on your badge', '{}'),
  (10, 3250, 'A gold Crew badge', '{}'), (11, 3950, 'A star and two banner colours', '{forest,berry}'), (12, 4750, 'A second star on your badge', '{}'),
  (13, 5600, 'An ember Crew badge', '{}'), (14, 6500, 'A star on your Crew badge', '{}'), (15, 7500, 'A second star on your badge', '{}'),
  (16, 8550, 'An emerald Crew badge', '{}'), (17, 9700, 'A star and two banner colours', '{sand,night}'), (18, 10850, 'A second star on your badge', '{}'),
  (19, 12100, 'A sapphire Crew badge', '{}'), (20, 13450, 'A star and a gold banner', '{gold}'), (21, 14800, 'A second star on your badge', '{}'),
  (22, 16250, 'A ruby Crew badge', '{}'), (23, 17750, 'A star on your Crew badge', '{}'), (24, 19300, 'A second star on your badge', '{}'),
  (25, 20950, 'An amethyst Crew badge', '{}'), (26, 22650, 'A star on your Crew badge', '{}'), (27, 24400, 'A second star on your badge', '{}'),
  (28, 26200, 'A black gold Crew badge', '{}'), (29, 28100, 'A star on your Crew badge', '{}'), (30, 30050, 'A second star on your badge', '{}');

/** What a Crew's badge says: the captain's pick, or the first letters of its name ("Da Boyz" is DB). */
create or replace function public.crew_initials(c public.crews)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  plain text := upper(translate(coalesce(c.name, 'PH'), 'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöøùúûüýÿ',
                                                        'AAAAAACEEEEIIIINOOOOOOUUUUYaaaaaaceeeeiiiinoooooouuuuyy'));
  words text[];
  made text;
begin
  if c.initials is not null then return c.initials; end if;
  words := array_remove(regexp_split_to_array(regexp_replace(plain, '[''’]', '', 'g'), '[^A-Z0-9]+'), '');
  made := case when cardinality(words) > 1 then left(words[1], 1) || left(words[2], 1) || coalesce(left(words[3], 1), '') else left(words[1], 2) end;
  -- A clean name can still have rude first letters.
  return case when public.initials_problem(made) is null then made else coalesce(left(made, 1), 'P') end;
end $$;

/** Null when the initials are fine, otherwise 'characters' or 'blocked'. */
create or replace function public.initials_problem(initials text)
returns text language sql stable security definer set search_path = '' as $$
  select case when initials is null or initials !~ '^[A-Z0-9]{1,3}$' then 'characters'
              when char_length(initials) > 1 and initials ~ '[A-Z]' and public.name_problem(initials, 3) is not null then 'blocked' end;
$$;
revoke execute on function public.crew_initials(public.crews) from public, anon, authenticated;
revoke execute on function public.initials_problem(text) from public, anon, authenticated;

/** The captain picks what the Crew's badge says. */
create or replace function public.set_crew_initials(letters text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  us bigint := public.crew_of(auth.uid());
  want text := upper(btrim(coalesce(letters, '')));
  problem text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if us is null or public.captain_of(us) is distinct from uid then return 'not_captain'; end if;
  if exists (select 1 from public.profiles where id = uid and held_at is not null) then return 'held'; end if;
  problem := public.initials_problem(want);
  if problem is not null then return problem; end if;
  update public.crews set initials = want where id = us;
  return 'saved';
end $$;
revoke execute on function public.set_crew_initials(text) from public, anon;
grant execute on function public.set_crew_initials(text) to authenticated;

-- When staff take a rude name off a Crew, its initials go too.
create or replace function public.clear_crew_initials()
returns trigger language plpgsql set search_path = '' as $$ begin new.initials := null; return new; end $$;
revoke execute on function public.clear_crew_initials() from public, anon, authenticated;
create trigger crews_clear_initials before update of name on public.crews for each row when (new.name is null) execute function public.clear_crew_initials();

-- The initials go wherever a Crew's Level goes.
create or replace function public.crew_level_view(target_crew bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('level', l.level, 'xp', x.xp, 'from', l.xp, 'next_xp', n.xp, 'to_go', n.xp - x.xp, 'next_unlock', n.unlock, 'banner', c.banner, 'initials', public.crew_initials(c),
      'banners', (select coalesce(jsonb_agg(b order by k.level, o), '[]'::jsonb) from public.crew_levels k, unnest(k.banners) with ordinality u(b, o) where k.level <= l.level),
      'earns', jsonb_build_object('quest', public.setting_int('crew.xp_quest', 500), 'rival', public.setting_int('crew.xp_rival', 200), 'new_club', public.setting_int('crew.xp_new_club', 100), 'together', public.setting_int('crew.xp_together', 50)))
    from public.crews c cross join lateral (select coalesce(sum(amount), 0)::int as xp from public.crew_xp_events where crew_id = c.id) x
    join public.crew_levels l on l.level = public.crew_level_no(c.id) left join public.crew_levels n on n.level = l.level + 1 where c.id = target_crew;
$$;

create or replace function public.crew_card(target_crew bigint, viewer uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'level', public.crew_level_no(c.id), 'banner', c.banner, 'initials', public.crew_initials(c),
    'hunters', (select count(*)::int from public.crew_members m where m.crew_id = c.id and m.left_at is null),
    -- Where most of them have their home club.
    'town', (select cl.town from public.crew_members m join public.profiles p on p.id = m.user_id join public.clubs cl on cl.id = p.home_club_id
              where m.crew_id = c.id and m.left_at is null and cl.town is not null group by cl.town order by count(*) desc, cl.town limit 1),
    -- Captain and friends first. Someone who keeps their profile private is a hunter with no name to other crews.
    'people', coalesce((select jsonb_agg(jsonb_build_object('handle', x.handle, 'name', x.display_name, 'me', x.id = viewer, 'head_path', x.head_path, 'full_path', x.full_path) order by x.o)
                          from (select p.id, p.handle::text, p.display_name, l.head_path, l.avatar_path as full_path,
                                       row_number() over (order by p.id = viewer desc, p.id = any (public.friend_ids(viewer)) desc, p.id = c.captain desc, m.joined_at) as o
                                  from public.crew_members m join public.profiles p on p.id = m.user_id
                                  left join public.player_looks l on l.user_id = p.id
                                 where m.crew_id = c.id and m.left_at is null
                                   and (public.crew_of(viewer) = c.id or public.board_visible(p.id) or p.id = any (public.friend_ids(viewer)))
                                   and not public.blocked_between(viewer, p.id)
                                 order by o limit 3) x), '[]'::jsonb))
  from public.crews c where c.id = target_crew;
$$;

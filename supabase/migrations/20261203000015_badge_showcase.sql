-- Badge Showcase: each player picks up to 6 earned badges to show on their profile.
-- Picks are written only through set_showcase(), which checks the badge is earned.

create table public.profile_showcase (
  user_id uuid not null references auth.users (id) on delete cascade,
  slot smallint not null check (slot between 1 and 6),
  badge_id bigint not null references public.badges (id) on delete cascade,
  primary key (user_id, slot),
  unique (user_id, badge_id)
);

alter table public.profile_showcase enable row level security;
create policy profile_showcase_read on public.profile_showcase for select
  using (user_id = (select auth.uid()) or public.has_staff_role());
revoke all on public.profile_showcase from anon;
revoke insert, update, delete on public.profile_showcase from authenticated;

/** Replace the caller's showcase with these badges, in order. Unearned or repeated badges are skipped. */
create or replace function public.set_showcase(badge_ids bigint[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  n integer;
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  delete from public.profile_showcase where user_id = me;
  insert into public.profile_showcase (user_id, slot, badge_id)
  select me, row_number() over (order by first_pos), badge_id
  from (
    select x.badge_id, min(x.pos) as first_pos
    from unnest(coalesce(badge_ids, '{}')) with ordinality as x (badge_id, pos)
    where exists (select 1 from public.user_badges ub where ub.user_id = me and ub.badge_id = x.badge_id)
    group by x.badge_id
    order by min(x.pos)
    limit 6
  ) picked;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.set_showcase(bigint[]) from public, anon;
grant execute on function public.set_showcase(bigint[]) to authenticated;

/** The badges a player shows off: their picks, or their best and newest 6 when they haven't picked. */
create or replace function public.showcase_for(player uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'slug', b.slug, 'name', b.name, 'tier', b.tier,
                                               'image_path', b.image_path) order by s.ord), '[]'::jsonb)
  from (
    select ps.badge_id, ps.slot::bigint as ord from public.profile_showcase ps where ps.user_id = player
    union all
    select t.badge_id, 100 + t.rn from (
      select ub.badge_id, row_number() over (order by b2.tier desc, ub.earned_at desc) as rn
      from public.user_badges ub join public.badges b2 on b2.id = ub.badge_id
      where ub.user_id = player
    ) t
    where not exists (select 1 from public.profile_showcase where user_id = player) and t.rn <= 6
  ) s join public.badges b on b.id = s.badge_id;
$$;
-- Only called from public_profile and by the signed-in player for themselves.
revoke execute on function public.showcase_for(uuid) from public, anon, authenticated;

create or replace function public.my_showcase()
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.showcase_for(auth.uid());
$$;
revoke execute on function public.my_showcase() from public, anon;
grant execute on function public.my_showcase() to authenticated;

create or replace function public.public_profile(profile_handle text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'handle', p.handle,
    'display_name', p.display_name,
    'bio', p.bio,
    'joined', p.created_at,
    'home', (select name from public.areas where id = p.home_area_id),
    'level', coalesce((select level from public.player_progress where user_id = p.id), 1),
    'xp', coalesce((select xp from public.player_progress where user_id = p.id), 0),
    'showcase', public.showcase_for(p.id),
    'clubs', (select count(distinct club_id) from public.scans where user_id = p.id and not flagged),
    'counties', (select count(distinct ca.area_id) from public.scans s
                 join public.club_areas ca on ca.club_id = s.club_id
                 join public.areas a on a.id = ca.area_id and a.kind = 'county'
                 where s.user_id = p.id and not s.flagged),
    'badges', coalesce((select jsonb_agg(jsonb_build_object('slug', b.slug, 'name', b.name, 'tier', b.tier,
                                                            'image_path', b.image_path, 'earned_at', ub.earned_at)
                                         order by ub.earned_at desc)
                        from public.user_badges ub join public.badges b on b.id = ub.badge_id
                        where ub.user_id = p.id), '[]'::jsonb),
    'quests', coalesce((select jsonb_agg(jsonb_build_object('slug', q.slug, 'title', q.title,
                                                            'completed_at', qp.completed_at)
                                         order by qp.completed_at desc)
                        from public.quest_progress qp join public.quests q on q.id = qp.quest_id
                        where qp.user_id = p.id and qp.completed_at is not null and q.cadence <> 'achievement'),
                       '[]'::jsonb))
  from public.profiles p
  where p.handle = profile_handle::extensions.citext and p.is_public and p.public_hidden_at is null;
$$;
grant execute on function public.public_profile(text) to anon, authenticated;

-- Club badge tiers (Sam, 3 Dec): Bronze on the first visit, Silver on the 3rd, Gold on the 5th.
-- Only changes values still at the old defaults, so an admin's own choice is kept.
update public.settings set value = '3', description = 'Visits to one club (on different days) for its Silver badge. Bronze is the first visit.'
 where key = 'club_badge.silver_visits' and value = '5';
update public.settings set value = '5' where key = 'club_badge.gold_visits' and value = '15';

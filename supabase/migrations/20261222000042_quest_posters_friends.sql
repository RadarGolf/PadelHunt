-- Design overhaul, part two (Sam, 21 Dec): featured quests get a poster in the brand's or
-- influencer's colour, and Club Cards say how many of your friends have bagged the club.

alter table public.quests
  add column featured_by text check (featured_by is null or char_length(btrim(featured_by)) between 2 and 40),
  add column featured_colour text check (featured_colour is null or featured_colour ~ '^#[0-9A-Fa-f]{6}$');

-- New columns go at the end of the view.
create or replace view public.my_quests with (security_invoker = true) as
select q.id, q.slug, q.title, q.description, q.rule, q.category, q.cadence, q.target,
       case when coalesce(q.rule ->> 'goal', 'target') = 'all' then qp.goal else coalesce(qp.goal, q.target) end as goal,
       q.starts_at, q.ends_at, q.sort_order, q.pro_only,
       b.name as badge_name, b.tier as badge_tier, r.title as reward_title,
       coalesce(qp.progress, 0) as progress, qp.completed_at, qp.reward_result,
       public.quest_xp(q) as xp, coalesce(q.coins, 0) as coins,
       q.tier_targets, qp.tier,
       q.featured_by, q.featured_colour
from public.quests q
left join public.badges b on b.id = q.badge_id
left join public.rewards r on r.id = q.reward_id
left join public.quest_progress qp on qp.quest_id = q.id and qp.user_id = (select auth.uid())
where q.published and (q.starts_at is null or q.starts_at <= now());

/**
 * How many of the signed-in player's friends have bagged each club. Totals only, never who.
 * Friends with a private profile are left out, as they are in the feed. Flagged scans do not count.
 */
create or replace function public.friends_bagged()
returns table (club_id bigint, friends integer)
language sql stable security definer set search_path = '' as $$
  select s.club_id, count(distinct s.user_id)::int
  from public.scans s
  join unnest(public.friend_ids((select auth.uid()))) f(id) on f.id = s.user_id
  where not s.flagged and public.board_visible(s.user_id)
  group by s.club_id;
$$;
revoke execute on function public.friends_bagged() from public, anon;
grant execute on function public.friends_bagged() to authenticated;

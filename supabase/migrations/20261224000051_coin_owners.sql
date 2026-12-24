-- "1 of 12" on a coin (Sam, 24 Dec 2026): how many hunters in the world own each quest's coin.

/**
 * Owners of each published quest's coin. Totals only, never who, so private players count too.
 * A tiered quest has a row per metal, and someone with Gold also counts for Silver and Bronze.
 * Held accounts are left out. hunters is everyone who has bagged a club, for "3% of hunters have it".
 */
create or replace function public.coin_owners()
returns table (quest_id bigint, metal public.badge_tier, owners integer, hunters integer)
language sql stable security definer set search_path = '' as $$
  with owned as (
    select qp.quest_id, case when q.tier_targets is not null
                             then coalesce(qp.tier, (enum_range(null::public.badge_tier))[cardinality(q.tier_targets)]) end as top
    from public.quest_progress qp
    join public.quests q on q.id = qp.quest_id and q.published
    join public.profiles p on p.id = qp.user_id and p.held_at is null
    where qp.completed_at is not null or qp.tier is not null
  ), everyone as (
    select count(*)::int as n from public.profiles p
    where p.held_at is null and exists (select 1 from public.scans s where s.user_id = p.id and not s.flagged)
  )
  select o.quest_id, m.metal, count(*)::int, (select n from everyone)
  from owned o
  left join lateral unnest(enum_range(null::public.badge_tier)) m(metal) on m.metal <= o.top
  group by o.quest_id, m.metal;
$$;
revoke execute on function public.coin_owners() from public, anon;
grant execute on function public.coin_owners() to authenticated;

-- The scan result names each finished quest by slug, so the app can show that quest's own coin.
-- Same function as migration 16, with 'slug' added to 'completed' and 'steps'.
create or replace function public.record_scan(
  club_slug text, scan_code text, lat double precision default null, lng double precision default null,
  accuracy_m double precision default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  res jsonb;
begin
  res := public.record_scan_core(club_slug, scan_code, lat, lng, accuracy_m);
  if res ->> 'result' not in ('collected', 'visited') then return res; end if;
  return res || jsonb_build_object(
    'xp', (select coalesce(sum(amount * multiplier), 0) from public.xp_events where user_id = uid and created_at = now()),
    'level', (select level from public.player_progress where user_id = uid),
    'level_up', (select max(level) from public.coin_events where user_id = uid and reason = 'level_up' and created_at = now()),
    'coins', (select coalesce(sum(amount), 0) from public.coin_events
              where user_id = uid and reason = 'level_up' and created_at = now()),
    -- Finished tiered quests show their Gold pin.
    'completed', coalesce((
      select jsonb_agg(jsonb_build_object('slug', q.slug, 'title', q.title, 'cadence', q.cadence, 'badge', b.name,
                                          'badge_tier', coalesce(qp.tier, b.tier), 'reward', r.title,
                                          'reward_result', qp.reward_result))
      from public.quest_progress qp
      join public.quests q on q.id = qp.quest_id
      left join public.badges b on b.id = q.badge_id
      left join public.rewards r on r.id = q.reward_id
      where qp.user_id = uid and qp.completed_at = now()), '[]'::jsonb),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object('slug', q.slug, 'title', q.title, 'badge', b.name, 'tier', qp.tier))
      from public.quest_progress qp
      join public.quests q on q.id = qp.quest_id
      left join public.badges b on b.id = q.badge_id
      where qp.user_id = uid and qp.tier_at = now() and qp.completed_at is distinct from now()), '[]'::jsonb));
end $$;
revoke execute on function public.record_scan(text, text, double precision, double precision, double precision) from public, anon;
grant execute on function public.record_scan(text, text, double precision, double precision, double precision) to authenticated;

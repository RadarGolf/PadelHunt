-- Quest coins (Sam, 7 Dec 2026): the 61 metal quest coins were designed against these names and rules.
--   1. Collector milestones go back to their coin names: Club Collector (10), Road Warrior (25),
--      Padel Nomad (50), County Hopper (3 counties), Country Mile (10 counties).
--      "Double Digits", "Quarter Century" and the 10-county "County Hopper" were duplicates.
--   2. Ultimate Hunter becomes its own quest: scan 75 different clubs.
--   3. First Footer: be the first PadelHunt player to scan a newly added club
--      (a club that joined PadelHunt in the last 30 days, the same "new" as Fresh Paint).
-- Admin edits win: a title, description or rule only changes if it still holds the old default.

/** Applies the coin names and rules above. Safe to run again; also run by seed.sql after the starter quests. */
create or replace function public.apply_quest_coin_names()
returns void language plpgsql security definer set search_path = '' as $fn$
begin
  update public.quests q set title = v.title
  from (values ('clubs-10', 'Double Digits', 'Club Collector'),
               ('clubs-25', 'Quarter Century', 'Road Warrior'),
               ('clubs-50', 'Ultimate Hunter', 'Padel Nomad'),
               ('counties-3', 'Three Counties', 'County Hopper'),
               ('counties-10', 'County Hopper', 'Country Mile'))
       as v(slug, old_title, title)
  where q.slug = v.slug and q.title = v.old_title;

  update public.badges b set name = v.title
  from (values ('clubs-10', 'Double Digits', 'Club Collector'),
               ('clubs-25', 'Quarter Century', 'Road Warrior'),
               ('clubs-50', 'Ultimate Hunter', 'Padel Nomad'),
               ('counties-3', 'Three Counties', 'County Hopper'),
               ('counties-10', 'County Hopper', 'Country Mile'))
       as v(slug, old_name, title)
  where b.slug = v.slug and b.name = v.old_name;

  insert into public.badges (slug, name, description, tier)
  values ('clubs-75', 'Ultimate Hunter', 'Scanned 75 different clubs.', 'gold')
  on conflict (slug) do nothing;

  insert into public.quests (slug, title, description, category, rule, cadence, target, xp, published, badge_id, sort_order)
  values ('clubs-75', 'Ultimate Hunter', 'Scan 75 different clubs.', 'Collector''s Corner', '{"count":"clubs"}',
          'achievement', 75, 3500, true, (select id from public.badges where slug = 'clubs-75'), 14)
  on conflict (slug) do nothing;

  update public.quests
     set description = 'Be the first PadelHunt player to scan a newly added club.',
         rule = '{"count":"clubs","club":{"first_scanners":1},"scan":{"joined_within_days":30}}'::jsonb
   where slug = 'first-footer'
     and description = 'Be the very first PadelHunt player to scan a club.'
     and rule = '{"count":"clubs","club":{"first_scanners":1}}'::jsonb;
end $fn$;
revoke execute on function public.apply_quest_coin_names() from public, anon, authenticated;
select public.apply_quest_coin_names();

-- Give every player their progress on the new Ultimate Hunter straight away.
do $$
declare u uuid;
begin
  for u in select distinct user_id from public.scans loop
    perform public.sync_player_progress(u);
  end loop;
end $$;

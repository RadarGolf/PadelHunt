-- Sam 20 Dec 2026: club plans drop to Basic £25 / Gold £50 a month to win more clubs in years 1-2.
-- The founding deal (30% off year one, yearly only) lives in src/lib/club-join.ts.
update public.settings set value = '2500'::jsonb where key = 'plans.basic.month_pence';
update public.settings set value = '5000'::jsonb where key = 'plans.gold.month_pence';

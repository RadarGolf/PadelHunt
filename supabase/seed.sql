-- Local development seed data (not run in production).
insert into public.facilities (slug, label, icon, sort_order) values
  ('indoor', 'Indoor courts', 'roof', 1),
  ('outdoor', 'Outdoor courts', 'sun', 2),
  ('parking', 'Free parking', 'car', 3),
  ('cafe', 'Cafe or bar', 'coffee', 4),
  ('showers', 'Showers', 'shower', 5),
  ('coaching', 'Coaching', 'whistle', 6),
  ('racket-hire', 'Racket hire', 'racket', 7),
  ('shop', 'Pro shop', 'bag', 8),
  ('accessible', 'Accessible', 'access', 9)
on conflict (slug) do nothing;

insert into public.settings (key, value, description, is_public) values
  ('site.launch_mode', '"private_beta"', 'private_beta or public', true),
  ('scan.max_distance_m', '300', 'Maximum distance from the club for a scan to count', false),
  ('scan.max_accuracy_m', '150', 'Worst acceptable GPS accuracy for a scan', false),
  ('scan.daily_limit', '30', 'Maximum scans per player per day', false),
  ('reviews.require_scan', 'true', 'Only players who scanned a club can review it', true)
on conflict (key) do nothing;

insert into public.areas (kind, name, slug) values
  ('country', 'England', 'england'),
  ('city', 'London', 'london'),
  ('city', 'Manchester', 'manchester')
on conflict (slug) do nothing;

insert into public.clubs (slug, name, location, town, postcode, status, on_chappers_tour, source)
values
  ('demo-london-padel', 'Demo London Padel', extensions.st_makepoint(-0.1276, 51.5072)::extensions.geography, 'London', 'SW1A 1AA', 'unclaimed', true, 'seed'),
  ('demo-manchester-padel', 'Demo Manchester Padel', extensions.st_makepoint(-2.2426, 53.4808)::extensions.geography, 'Manchester', 'M1 1AE', 'unclaimed', false, 'seed')
on conflict (slug) do nothing;

-- Venue type (farm, tennis club, gym or leisure centre) gets its own facility group.
-- Added on its own so the next migration can use the new value.
alter type public.facility_category add value if not exists 'venue';

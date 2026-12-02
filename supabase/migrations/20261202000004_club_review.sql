-- Review queue for discovered clubs: editors approve (unclaimed) or reject.
alter type public.club_status add value if not exists 'rejected';

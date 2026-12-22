-- Eyes come in three colours: brown, green and blue (Sam, 22 Dec 2026). Light blue is retired, not deleted.
-- Anyone already wearing light blue moves to blue, so their next save isn't refused.
update public.player_looks set eye_colour = 'blue' where eye_colour = 'light-blue';
update public.starter_looks set look = jsonb_set(look, '{eye_colour}', '"blue"') where look ->> 'eye_colour' = 'light-blue';
update public.character_colours set active = false where kind = 'eye' and code = 'light-blue';

-- Noses carry no skin of their own (Sam, 19 Dec): only the drawing's lines and shading, drawn as a black shade
-- over the face. A nose with its own skin fill showed an edge where it met the face, in some skin colours.
-- Finished noses follow the same rule: line and shade files only, no fill.
delete from public.item_art
where layer = 'nose' and path like 'app:nose_%' and part <> 'shade';

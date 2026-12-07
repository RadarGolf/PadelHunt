-- Glass Act was cut from the quest set (Sam, 7 Dec 2026): it has no coin. Unpublished, not deleted,
-- so anyone who already finished it keeps their progress and badge, and an admin can bring it back.
update public.quests set published = false where slug = 'glass-act';

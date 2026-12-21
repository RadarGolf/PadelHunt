-- Hunter Pro earns 2x XP as standard (Sam, 21 Dec), up from 1.5x.
-- Still one admin setting: Admin > Settings can change it again without code.
update public.settings
   set value = '200',
       description = 'Hunter Pro XP, as a percentage of normal XP (200 = 2x)'
 where key = 'pro.xp_multiplier_pct';

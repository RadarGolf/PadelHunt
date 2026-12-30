-- The Shop is open to every player (Sam, 30 Dec): free players spend their Coins too, and can buy Coin packs.
-- Level and Quest prizes, discount codes and prize items stay Hunter Pro only: they check is_pro() themselves
-- and never looked at this setting. Turning it back on closes the Shop to free players again.
update public.settings
   set value = 'false',
       description = 'Only Hunter Pro players can buy in the Shop (off: every player can spend their coins)'
 where key = 'shop.pro_only';

-- Founding Flagship offer (Sam, 20 Dec 2026): the biggest clubs in each launch city get Gold free
-- for their first year. Only admins can give it, and only the club it was given to ever sees it:
--   * it rides on the club's private invite link (club_invites is staff-only; the link holder sees
--     it through invite_preview, nobody else can),
--   * club_subscriptions.flagship is readable by that club's own team and staff only,
--   * public pages only ever see the club's tier (Gold), never how it was paid for.

alter table public.club_invites
  add column offer text check (offer is null or offer = 'flagship');
alter table public.club_subscriptions
  add column flagship boolean not null default false;

-- create_club_invite gains an optional offer. Drop the old signature so calls stay unambiguous.
drop function if exists public.create_club_invite(bigint, text, text);

/**
 * Staff: make a personal invite link for a club. Returns the token once; only its hash is kept.
 * Older unused links for the same club and email stop working. offer = 'flagship' is admin only.
 */
create or replace function public.create_club_invite(target_club bigint, invite_email text, invite_name text default null,
                                                     invite_offer text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  token text := public.random_code(24);
  the_offer text := nullif(trim(coalesce(invite_offer, '')), '');
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can invite clubs' using errcode = '42501';
  end if;
  if the_offer is not null and the_offer <> 'flagship' then
    raise exception 'Unknown offer' using errcode = 'P0001';
  end if;
  if the_offer = 'flagship' and not public.has_staff_role(array['admin']::public.staff_role[]) then
    raise exception 'Only admins can give the flagship offer' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clubs where id = target_club and merged_into is null) then
    raise exception 'Club not found' using errcode = 'P0002';
  end if;
  update public.club_invites set revoked_at = now()
   where club_id = target_club and email = trim(invite_email)::extensions.citext
     and claimed_at is null and revoked_at is null;
  insert into public.club_invites (club_id, token_hash, email, contact_name, sent_by, expires_at, offer)
  values (target_club, public.invite_token_hash(token), trim(invite_email), nullif(trim(invite_name), ''),
          auth.uid(), now() + make_interval(days => public.setting_int('invites.valid_days', 30)), the_offer);
  return token;
end $$;
revoke execute on function public.create_club_invite(bigint, text, text, text) from public, anon;
grant execute on function public.create_club_invite(bigint, text, text, text) to authenticated;

-- True while this link still carries a live flagship offer. Internal.
create or replace function public.invite_flagship_open(i public.club_invites)
returns boolean language sql stable set search_path = '' as $$
  -- Never null: a normal link (offer null) must read as false, not unknown.
  select coalesce(i.offer = 'flagship' and i.revoked_at is null and i.expires_at >= now(), false);
$$;
revoke execute on function public.invite_flagship_open(public.club_invites) from public, anon, authenticated;

/**
 * What the invite page shows. Anyone holding the token may see this; nobody else.
 * 'flagship' is true only on a flagship link that is still open.
 */
create or replace function public.invite_preview(token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  i public.club_invites;
  c record;
  uid uuid := auth.uid();
begin
  select * into i from public.club_invites where token_hash = public.invite_token_hash(token);
  if not found then return null; end if;
  select id, slug, name, town, status, partner_status into c from public.clubs where id = i.club_id;
  if i.opened_at is null then
    update public.club_invites set opened_at = now() where id = i.id;
  end if;
  return jsonb_build_object(
    'club', jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'town', c.town,
                               'live', c.partner_status = 'active', 'tier', public.club_tier(c.id)),
    'email', i.email::text,
    'contact_name', i.contact_name,
    'wants', (select count(*)::int from public.club_wants w where w.club_id = c.id),
    'state', case when i.revoked_at is not null then 'revoked'
                  when i.claimed_at is not null then 'claimed'
                  when i.expires_at < now() then 'expired'
                  else 'open' end,
    'member', uid is not null and exists (select 1 from public.club_members m
                                          where m.club_id = c.id and m.user_id = uid),
    'founding_open', public.founding_deal_open(),
    'flagship', public.invite_flagship_open(i));
end $$;
revoke execute on function public.invite_preview(text) from public;
grant execute on function public.invite_preview(text) to anon, authenticated;

/**
 * Club team, through a flagship link: take Gold, free for the first year. Nothing goes live until
 * the card is saved with Stripe (or staff set it by hand).
 */
create or replace function public.choose_flagship_plan(token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  i public.club_invites;
  current record;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into i from public.club_invites where token_hash = public.invite_token_hash(token);
  if not found or not public.invite_flagship_open(i) then
    raise exception 'This offer is not available on this link' using errcode = 'P0001';
  end if;
  if not public.is_club_member(i.club_id) then
    raise exception 'Only the club''s team can choose a plan' using errcode = '42501';
  end if;
  select * into current from public.club_subscriptions where club_id = i.club_id;
  if found and current.status in ('active', 'past_due') then
    raise exception 'This club already has a plan. Change it from Plan and billing.' using errcode = 'P0001';
  end if;
  insert into public.club_subscriptions (club_id, tier, billing, founding, flagship, status, chosen_by)
  values (i.club_id, 'gold', 'year', false, true, 'pending', auth.uid())
  on conflict (club_id) do update
    set tier = 'gold', billing = 'year', founding = false, flagship = true,
        status = 'pending', chosen_by = excluded.chosen_by, updated_at = now();
  return jsonb_build_object('tier', 'gold', 'billing', 'year', 'flagship', true);
end $$;
revoke execute on function public.choose_flagship_plan(text) from public, anon;
grant execute on function public.choose_flagship_plan(text) to authenticated;

-- A normal plan choice clears any flagship mark left from an earlier choice.
create or replace function public.choose_club_plan(target_club bigint, plan_tier text, plan_billing text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  founding boolean;
  current record;
begin
  if not (public.is_club_member(target_club) or public.has_staff_role(array['editor']::public.staff_role[])) then
    raise exception 'Only the club''s team can choose a plan' using errcode = '42501';
  end if;
  if plan_tier not in ('basic', 'gold') or plan_billing not in ('month', 'year') then
    raise exception 'Pick Basic or Gold, monthly or yearly' using errcode = 'P0001';
  end if;
  select * into current from public.club_subscriptions where club_id = target_club;
  if found and current.status in ('active', 'past_due') then
    raise exception 'This club already has a plan. Change it from Plan and billing.' using errcode = 'P0001';
  end if;
  founding := plan_billing = 'year' and public.founding_deal_open();
  insert into public.club_subscriptions (club_id, tier, billing, founding, flagship, status, chosen_by)
  values (target_club, plan_tier, plan_billing, founding, false, 'pending', auth.uid())
  on conflict (club_id) do update
    set tier = excluded.tier, billing = excluded.billing, founding = excluded.founding, flagship = false,
        status = 'pending', chosen_by = excluded.chosen_by, updated_at = now();
  return jsonb_build_object('tier', plan_tier, 'billing', plan_billing, 'founding', founding);
end $$;

/** Admin: mark or unmark a club as a Founding Flagship (for clubs set up by hand). */
create or replace function public.staff_set_flagship(target_club bigint, is_flagship boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_staff_role(array['admin']::public.staff_role[]) then
    raise exception 'Only admins can set the flagship offer' using errcode = '42501';
  end if;
  update public.club_subscriptions set flagship = is_flagship, updated_at = now() where club_id = target_club;
  if not found then
    raise exception 'Set the club''s plan first' using errcode = 'P0002';
  end if;
end $$;
revoke execute on function public.staff_set_flagship(bigint, boolean) from public, anon;
grant execute on function public.staff_set_flagship(bigint, boolean) to authenticated;

-- The staff invite report shows admins the offer and whether the club's plan is a flagship one.
drop function if exists public.club_invite_report(integer);
create or replace function public.club_invite_report(max_rows integer default 100)
returns table (id bigint, club_slug text, club_name text, email text, contact_name text, created_at timestamptz,
               expires_at timestamptz, opened_at timestamptz, claimed_at timestamptz, revoked_at timestamptz,
               tier text, plan_status text, sent_by_name text, offer text, flagship boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  is_admin boolean := public.has_staff_role(array['admin']::public.staff_role[]);
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can see invites' using errcode = '42501';
  end if;
  -- The offer itself is shown to admins only.
  return query
    select i.id, c.slug, c.name, i.email::text, i.contact_name, i.created_at, i.expires_at, i.opened_at,
           i.claimed_at, i.revoked_at, s.tier, s.status, p.display_name,
           case when is_admin then i.offer end, is_admin and coalesce(s.flagship, false)
      from public.club_invites i
      join public.clubs c on c.id = i.club_id
      left join public.club_subscriptions s on s.club_id = i.club_id
      left join public.profiles p on p.id = i.sent_by
     order by i.created_at desc
     limit greatest(1, least(max_rows, 500));
end $$;
revoke execute on function public.club_invite_report(integer) from public, anon;
grant execute on function public.club_invite_report(integer) to authenticated;

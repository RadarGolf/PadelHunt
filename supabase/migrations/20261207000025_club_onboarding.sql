-- Club onboarding web journey (Sam, 7 Dec 2026).
-- Staff send a club a personal invite link. It opens the club's own page, the club owner makes an
-- account, picks Basic or Gold, pays with Stripe and the club goes live (collectable).
--
--   club_invites        one personal link per club contact. Only a hash of the token is stored.
--   club_subscriptions  the club's plan (Basic or Gold) and its Stripe ids. Private to the club team.
--
-- The invite link is the proof that someone runs the club when the account email matches the
-- address we sent it to. Any other email becomes a normal claim for staff to check.

-- ---------------------------------------------------------------------------
-- Settings (admin-tunable, shown on the plan page)
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, description, is_public) values
  ('plans.basic.month_pence', '4000', 'Club plan: Basic price per month in pence (monthly billing)', true),
  ('plans.gold.month_pence', '8000', 'Club plan: Gold price per month in pence (monthly billing)', true),
  ('plans.founding.ends_on', '""', 'Founding club deal: last day to sign up (YYYY-MM-DD). Empty = deal is on', true),
  ('invites.valid_days', '30', 'Club invite links: days before a link stops working', false)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Invites
-- ---------------------------------------------------------------------------
create table public.club_invites (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs (id) on delete cascade,
  token_hash bytea not null unique,
  email extensions.citext not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_name text check (contact_name is null or char_length(contact_name) <= 80),
  sent_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  opened_at timestamptz,
  claimed_by uuid references auth.users (id) on delete set null,
  claimed_at timestamptz,
  revoked_at timestamptz
);
create index club_invites_club_idx on public.club_invites (club_id, created_at desc);

alter table public.club_invites enable row level security;
-- Contact emails are private: staff only. Everything else goes through the functions below.
create policy club_invites_staff_read on public.club_invites for select
  using (public.has_staff_role(array['editor']::public.staff_role[]));
revoke all on public.club_invites from anon;
revoke insert, update, delete on public.club_invites from authenticated;

create trigger audit_club_invites after insert or update or delete on public.club_invites
  for each row execute function public.write_audit();

create or replace function public.invite_token_hash(token text)
returns bytea language sql immutable set search_path = '' as $$
  select extensions.digest(convert_to(coalesce(token, ''), 'UTF8'), 'sha256');
$$;
revoke execute on function public.invite_token_hash(text) from public, anon, authenticated;

/**
 * Staff: make a personal invite link for a club. Returns the token once; only its hash is kept.
 * Older unused links for the same club and email stop working.
 */
create or replace function public.create_club_invite(target_club bigint, invite_email text, invite_name text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  token text := public.random_code(24);
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can invite clubs' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clubs where id = target_club and merged_into is null) then
    raise exception 'Club not found' using errcode = 'P0002';
  end if;
  update public.club_invites set revoked_at = now()
   where club_id = target_club and email = trim(invite_email)::extensions.citext
     and claimed_at is null and revoked_at is null;
  insert into public.club_invites (club_id, token_hash, email, contact_name, sent_by, expires_at)
  values (target_club, public.invite_token_hash(token), trim(invite_email), nullif(trim(invite_name), ''),
          auth.uid(), now() + make_interval(days => public.setting_int('invites.valid_days', 30)));
  return token;
end $$;
revoke execute on function public.create_club_invite(bigint, text, text) from public, anon;
grant execute on function public.create_club_invite(bigint, text, text) to authenticated;

/** Staff: stop a link working. */
create or replace function public.revoke_club_invite(invite bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can revoke invites' using errcode = '42501';
  end if;
  update public.club_invites set revoked_at = now() where id = invite and revoked_at is null;
end $$;
revoke execute on function public.revoke_club_invite(bigint) from public, anon;
grant execute on function public.revoke_club_invite(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Club plans
-- ---------------------------------------------------------------------------
create table public.club_subscriptions (
  club_id bigint primary key references public.clubs (id) on delete cascade,
  tier text not null check (tier in ('basic', 'gold')),
  billing text not null check (billing in ('month', 'year')),
  founding boolean not null default false,
  -- pending: chosen, not paid yet. active: paid (or set by staff). past_due: a payment failed.
  status text not null default 'pending' check (status in ('pending', 'active', 'past_due', 'cancelled')),
  stripe_customer_id text,
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  chosen_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.club_subscriptions enable row level security;
create policy club_subscriptions_read on public.club_subscriptions for select
  using (public.is_club_member(club_id) or public.has_staff_role(array['editor']::public.staff_role[]));
revoke all on public.club_subscriptions from anon;
revoke insert, update, delete on public.club_subscriptions from authenticated;

create trigger audit_club_subscriptions after insert or update or delete on public.club_subscriptions
  for each row execute function public.write_audit();

/** 'inactive', 'basic' or 'gold': what a club gets right now. Gold-only features check this. */
create or replace function public.club_tier(target_club bigint)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select s.tier from public.club_subscriptions s
                    where s.club_id = target_club and s.status in ('active', 'past_due')), 'inactive');
$$;
grant execute on function public.club_tier(bigint) to anon, authenticated;

/** True while the founding club deal is open (no end date set, or not passed yet). */
create or replace function public.founding_deal_open()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(nullif((select st.value #>> '{}' from public.settings st where st.key = 'plans.founding.ends_on'), ''), '9999-12-31')::date
         >= (now() at time zone 'Europe/London')::date;
$$;
grant execute on function public.founding_deal_open() to anon, authenticated;

-- Turns the club's scanning on or off to match its plan. Internal only.
create or replace function public.sync_partner_from_plan(target_club bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  live boolean := public.club_tier(target_club) <> 'inactive';
begin
  perform set_config('padelhunt.trusted', 'on', true);
  update public.clubs
     set partner_status = case when live then 'active'::public.partner_status
                               when partner_status = 'active' then 'paused'::public.partner_status
                               else partner_status end
   where id = target_club
     and partner_status is distinct from (case when live then 'active'::public.partner_status
                                               when partner_status = 'active' then 'paused'::public.partner_status
                                               else partner_status end);
  if live then
    insert into public.club_scan_codes (club_id, code) values (target_club, public.random_code(16))
      on conflict (club_id) do nothing;
  end if;
  perform set_config('padelhunt.trusted', 'off', true);
end $$;
revoke execute on function public.sync_partner_from_plan(bigint) from public, anon, authenticated;

/** Club team: pick a plan before paying. Nothing goes live until it's paid. */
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
  insert into public.club_subscriptions (club_id, tier, billing, founding, status, chosen_by)
  values (target_club, plan_tier, plan_billing, founding, 'pending', auth.uid())
  on conflict (club_id) do update
    set tier = excluded.tier, billing = excluded.billing, founding = excluded.founding,
        status = 'pending', chosen_by = excluded.chosen_by, updated_at = now();
  return jsonb_build_object('tier', plan_tier, 'billing', plan_billing, 'founding', founding);
end $$;
revoke execute on function public.choose_club_plan(bigint, text, text) from public, anon;
grant execute on function public.choose_club_plan(bigint, text, text) to authenticated;

/**
 * Stripe webhook (service role only): record what Stripe says about a club's subscription.
 * Going active makes the club collectable; that also tells the players who wanted it.
 */
create or replace function public.apply_stripe_subscription(
  target_club bigint, plan_tier text, plan_billing text, new_status text,
  customer_id text, subscription_id text, period_end timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.club_subscriptions as s
    (club_id, tier, billing, founding, status, stripe_customer_id, stripe_subscription_id, current_period_end)
  values (target_club, plan_tier, plan_billing, false, new_status, customer_id, subscription_id, period_end)
  on conflict (club_id) do update
    set tier = excluded.tier, billing = excluded.billing, status = excluded.status,
        stripe_customer_id = coalesce(excluded.stripe_customer_id, s.stripe_customer_id),
        stripe_subscription_id = coalesce(excluded.stripe_subscription_id, s.stripe_subscription_id),
        current_period_end = coalesce(excluded.current_period_end, s.current_period_end),
        updated_at = now();
  perform public.sync_partner_from_plan(target_club);
end $$;
revoke execute on function public.apply_stripe_subscription(bigint, text, text, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.apply_stripe_subscription(bigint, text, text, text, text, text, timestamptz)
  to service_role;

/** Staff: set a plan by hand (paid another way, a trial, or before Stripe is switched on). */
create or replace function public.staff_set_club_plan(target_club bigint, plan_tier text, plan_billing text, make_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can set club plans' using errcode = '42501';
  end if;
  if plan_tier not in ('basic', 'gold') or plan_billing not in ('month', 'year') then
    raise exception 'Pick Basic or Gold, monthly or yearly' using errcode = 'P0001';
  end if;
  insert into public.club_subscriptions as s (club_id, tier, billing, status, chosen_by)
  values (target_club, plan_tier, plan_billing, case when make_active then 'active' else 'cancelled' end, auth.uid())
  on conflict (club_id) do update
    set tier = excluded.tier, billing = excluded.billing, status = excluded.status, updated_at = now();
  perform public.sync_partner_from_plan(target_club);
end $$;
revoke execute on function public.staff_set_club_plan(bigint, text, text, boolean) from public, anon;
grant execute on function public.staff_set_club_plan(bigint, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- The invite link itself
-- ---------------------------------------------------------------------------

/**
 * What the invite page shows: the club, how many players want it and the email the link was
 * sent to (so it can be filled in). Anyone holding the token may see this; nobody else.
 */
create or replace function public.invite_preview(token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  i record;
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
    'founding_open', public.founding_deal_open());
end $$;
revoke execute on function public.invite_preview(text) from public;
grant execute on function public.invite_preview(text) to anon, authenticated;

/**
 * The signed-in person takes up the invite. If their account email is the one we sent the link
 * to, they join the club straight away as its owner ('joined'). Otherwise their details go to
 * staff as a normal claim ('review').
 */
create or replace function public.accept_club_invite(token text, contact_name text, role_at_club text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  my_email text;
  i record;
  slug text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into i from public.club_invites where token_hash = public.invite_token_hash(token) for update;
  if not found or i.revoked_at is not null or i.expires_at < now() then
    raise exception 'This link has expired. Ask us for a new one.' using errcode = 'P0001';
  end if;
  select c.slug into slug from public.clubs c where c.id = i.club_id;
  if exists (select 1 from public.club_members m where m.club_id = i.club_id and m.user_id = uid) then
    return jsonb_build_object('result', 'joined', 'slug', slug);
  end if;
  if i.claimed_at is not null then
    raise exception 'This link has already been used. Ask the person who used it to add you.' using errcode = 'P0001';
  end if;
  if char_length(trim(coalesce(contact_name, ''))) < 2 or char_length(trim(coalesce(role_at_club, ''))) < 2 then
    raise exception 'Add your name and your role at the club' using errcode = 'P0001';
  end if;
  select u.email into my_email from auth.users u where u.id = uid;

  if lower(coalesce(my_email, '')) = lower(i.email::text) then
    perform set_config('padelhunt.trusted', 'on', true);
    insert into public.club_members (club_id, user_id, role) values (i.club_id, uid, 'owner')
      on conflict (club_id, user_id) do update set role = 'owner';
    update public.clubs set status = 'claimed' where id = i.club_id and status <> 'claimed';
    insert into public.club_contacts (club_id, email, contact_name)
      values (i.club_id, i.email, left(trim(contact_name), 80))
      on conflict (club_id) do update set email = excluded.email, contact_name = excluded.contact_name;
    update public.club_invites set claimed_by = uid, claimed_at = now() where id = i.id;
    update public.club_claims set status = 'withdrawn', decided_at = now(),
           decision_note = 'Joined through an invite link'
     where club_id = i.club_id and user_id = uid and status = 'pending';
    perform set_config('padelhunt.trusted', 'off', true);
    return jsonb_build_object('result', 'joined', 'slug', slug);
  end if;

  -- A different email: staff check it like any other claim.
  if not exists (select 1 from public.club_claims where club_id = i.club_id and user_id = uid and status = 'pending') then
    perform set_config('padelhunt.trusted', 'on', true);
    insert into public.club_claims (club_id, user_id, contact_name, role_at_club, work_email, message, domain_match)
    select i.club_id, uid, left(trim(contact_name), 80), left(trim(role_at_club), 80), my_email,
           'Came through an invite sent to ' || i.email::text, public.email_domain_matches(my_email, c.website_url)
      from public.clubs c where c.id = i.club_id;
    update public.clubs set status = 'claim_pending' where id = i.club_id and status = 'unclaimed';
    perform set_config('padelhunt.trusted', 'off', true);
  end if;
  return jsonb_build_object('result', 'review', 'slug', slug);
end $$;
revoke execute on function public.accept_club_invite(text, text, text) from public, anon;
grant execute on function public.accept_club_invite(text, text, text) to authenticated;

/** Staff: the latest invites with how far each club got. */
create or replace function public.club_invite_report(max_rows integer default 100)
returns table (id bigint, club_slug text, club_name text, email text, contact_name text, created_at timestamptz,
               expires_at timestamptz, opened_at timestamptz, claimed_at timestamptz, revoked_at timestamptz,
               tier text, plan_status text, sent_by_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_staff_role(array['editor']::public.staff_role[]) then
    raise exception 'Only editors can see invites' using errcode = '42501';
  end if;
  return query
    select i.id, c.slug, c.name, i.email::text, i.contact_name, i.created_at, i.expires_at, i.opened_at,
           i.claimed_at, i.revoked_at, s.tier, s.status, p.display_name
      from public.club_invites i
      join public.clubs c on c.id = i.club_id
      left join public.club_subscriptions s on s.club_id = i.club_id
      left join public.profiles p on p.id = i.sent_by
     order by i.created_at desc
     limit greatest(1, least(max_rows, 500));
end $$;
revoke execute on function public.club_invite_report(integer) from public, anon;
grant execute on function public.club_invite_report(integer) to authenticated;

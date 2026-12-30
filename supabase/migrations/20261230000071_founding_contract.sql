-- New founding club offer (Sam, 30 Dec 2026), replacing 30% off year one (yearly only):
--   * pay up front: half price for year one,
--   * pay monthly: the first 3 months free, then the normal monthly price,
-- and both are a 12-month contract that renews for another 12 months each year. The card is always
-- taken at sign-up. The amounts live in src/lib/club-join.ts.

alter table public.club_subscriptions
  -- When the club ticked "I agree to the 12-month contract".
  add column contract_agreed_at timestamptz,
  -- When the plan began (from Stripe). Contract years are counted from here.
  add column started_at timestamptz,
  -- Set when the plan won't renew: the day it stops.
  add column ends_at timestamptz;

-- choose_club_plan gains the contract agreement. Drop the old signature so calls stay unambiguous.
drop function if exists public.choose_club_plan(bigint, text, text);

/**
 * Club team: pick a plan before paying. Nothing goes live until it's paid. While the founding deal is
 * open both ways of paying get it, and the club must have agreed to the 12-month contract.
 */
create function public.choose_club_plan(target_club bigint, plan_tier text, plan_billing text,
                                        contract_agreed boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  founding boolean := public.founding_deal_open();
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
  if founding and not coalesce(contract_agreed, false) then
    raise exception 'Tick the box to agree to the 12-month contract first.' using errcode = 'P0001';
  end if;
  insert into public.club_subscriptions (club_id, tier, billing, founding, flagship, status, chosen_by, contract_agreed_at)
  values (target_club, plan_tier, plan_billing, founding, false, 'pending', auth.uid(), case when founding then now() end)
  on conflict (club_id) do update
    set tier = excluded.tier, billing = excluded.billing, founding = excluded.founding, flagship = false,
        status = 'pending', chosen_by = excluded.chosen_by, contract_agreed_at = excluded.contract_agreed_at,
        started_at = null, ends_at = null, updated_at = now();
  return jsonb_build_object('tier', plan_tier, 'billing', plan_billing, 'founding', founding);
end $$;
revoke execute on function public.choose_club_plan(bigint, text, text, boolean) from public, anon;
grant execute on function public.choose_club_plan(bigint, text, text, boolean) to authenticated;

-- The webhook also records when the plan began and, if it won't renew, when it stops.
drop function if exists public.apply_stripe_subscription(bigint, text, text, text, text, text, timestamptz);

/**
 * Stripe webhook (service role only): record what Stripe says about a club's subscription.
 * Going active makes the club collectable; that also tells the players who wanted it.
 */
create function public.apply_stripe_subscription(
  target_club bigint, plan_tier text, plan_billing text, new_status text,
  customer_id text, subscription_id text, period_end timestamptz default null,
  plan_started timestamptz default null, plan_ends timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.club_subscriptions as s
    (club_id, tier, billing, founding, status, stripe_customer_id, stripe_subscription_id, current_period_end,
     started_at, ends_at)
  values (target_club, plan_tier, plan_billing, false, new_status, customer_id, subscription_id, period_end,
          plan_started, plan_ends)
  on conflict (club_id) do update
    set tier = excluded.tier, billing = excluded.billing, status = excluded.status,
        stripe_customer_id = coalesce(excluded.stripe_customer_id, s.stripe_customer_id),
        stripe_subscription_id = coalesce(excluded.stripe_subscription_id, s.stripe_subscription_id),
        current_period_end = coalesce(excluded.current_period_end, s.current_period_end),
        started_at = coalesce(excluded.started_at, s.started_at),
        -- Always taken as given: empty means the club changed its mind and the plan renews again.
        ends_at = excluded.ends_at,
        updated_at = now();
  perform public.sync_partner_from_plan(target_club);
end $$;
revoke execute on function public.apply_stripe_subscription(bigint, text, text, text, text, text, timestamptz, timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.apply_stripe_subscription(bigint, text, text, text, text, text, timestamptz, timestamptz, timestamptz)
  to service_role;

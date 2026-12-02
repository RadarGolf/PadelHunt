-- Stage 3c: retailer rewards (single-use codes) and phone checks.

create table public.retailers (
  id bigint generated always as identity primary key,
  name text not null unique check (char_length(name) between 2 and 80),
  website_url text check (website_url is null or website_url ~ '^https?://'),
  logo_path text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.rewards (
  id bigint generated always as identity primary key,
  retailer_id bigint not null references public.retailers (id),
  title text not null check (char_length(title) between 3 and 80),   -- e.g. "15% off at PDH Sports"
  details text check (details is null or char_length(details) <= 1000),
  terms text check (terms is null or char_length(terms) <= 2000),
  pro_only boolean not null default false,
  active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- Single-use codes. Never readable by anyone but staff and the player they were given to.
create table public.reward_codes (
  id bigint generated always as identity primary key,
  reward_id bigint not null references public.rewards (id) on delete cascade,
  code text not null check (char_length(code) between 3 and 64),
  assigned_to uuid references auth.users (id) on delete set null,
  assigned_at timestamptz,
  source text not null default 'upload',
  unique (reward_id, code)
);
create index reward_codes_free_idx on public.reward_codes (reward_id) where assigned_to is null;

alter table public.retailers enable row level security;
alter table public.rewards enable row level security;
alter table public.reward_codes enable row level security;

create policy retailers_read on public.retailers for select using (active or public.has_staff_role());
create policy retailers_write on public.retailers for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
create policy rewards_read on public.rewards for select using (active or public.has_staff_role());
create policy rewards_write on public.rewards for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
create policy reward_codes_read on public.reward_codes for select
  using (assigned_to = (select auth.uid()) or public.has_staff_role(array['editor']::public.staff_role[]));
create policy reward_codes_write on public.reward_codes for all
  using (public.has_staff_role(array['editor']::public.staff_role[]))
  with check (public.has_staff_role(array['editor']::public.staff_role[]));
revoke all on public.reward_codes from anon;
revoke insert, update, delete on public.retailers, public.rewards from anon;

create trigger audit_rewards after insert or update or delete on public.rewards
  for each row execute function public.write_audit();

-- How many codes are left per reward (staff dashboard).
create view public.reward_stock with (security_invoker = true) as
select r.id as reward_id, r.title, count(rc.id) filter (where rc.assigned_to is null)::int as remaining,
       count(rc.id) filter (where rc.assigned_to is not null)::int as given
from public.rewards r left join public.reward_codes rc on rc.reward_id = r.id
group by r.id, r.title;

-- ---------------------------------------------------------------------------
-- Phone checks. Only a hash of the number is kept, so one number = one account
-- for rewards, without storing the number itself.
-- ---------------------------------------------------------------------------
create table public.phone_verifications (
  user_id uuid primary key references auth.users (id) on delete cascade,
  phone_hash text not null unique,
  verified_at timestamptz not null default now()
);
alter table public.phone_verifications enable row level security;
create policy phone_verifications_read on public.phone_verifications for select
  using (user_id = (select auth.uid()) or public.is_admin());
revoke all on public.phone_verifications from anon;
revoke insert, update, delete on public.phone_verifications from authenticated;
-- Written by the server (service role) after the SMS provider confirms the code.

/**
 * Gives the calling player one code for a reward. Used by the quest engine (Stage 4)
 * through grant_reward(); kept here so the code pool logic is tested now.
 * Requires a verified phone. A player gets at most one code per reward.
 */
create or replace function public.grant_reward(target_user uuid, target_reward bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  rw record;
  existing text;
  picked record;
begin
  if not (coalesce(auth.role(), '') = 'service_role'
          or (session_user = 'postgres' and auth.uid() is null)
          or current_setting('padelhunt.trusted', true) = 'on'
          or public.has_staff_role(array['editor']::public.staff_role[])) then
    raise exception 'Rewards are only granted by the game' using errcode = '42501';
  end if;
  select * into rw from public.rewards where id = target_reward;
  if not found or not rw.active or (rw.expires_at is not null and rw.expires_at < now()) then
    return jsonb_build_object('result', 'unavailable');
  end if;
  if not exists (select 1 from public.phone_verifications where user_id = target_user) then
    return jsonb_build_object('result', 'needs_phone');
  end if;
  select code into existing from public.reward_codes where reward_id = target_reward and assigned_to = target_user;
  if existing is not null then
    return jsonb_build_object('result', 'already_given', 'code', existing);
  end if;
  select id, code into picked from public.reward_codes
   where reward_id = target_reward and assigned_to is null
   order by id limit 1 for update skip locked;
  if not found then return jsonb_build_object('result', 'out_of_codes'); end if;
  update public.reward_codes set assigned_to = target_user, assigned_at = now() where id = picked.id;
  return jsonb_build_object('result', 'granted', 'code', picked.code, 'title', rw.title);
end $$;
revoke execute on function public.grant_reward(uuid, bigint) from public, anon;
grant execute on function public.grant_reward(uuid, bigint) to authenticated, service_role;

-- My rewards page.
create view public.my_rewards with (security_invoker = true) as
select rc.code, rc.assigned_at, r.title, r.details, r.terms, r.expires_at, re.name as retailer, re.website_url
from public.reward_codes rc
join public.rewards r on r.id = rc.reward_id
join public.retailers re on re.id = r.retailer_id
where rc.assigned_to = (select auth.uid());

-- Player waitlist before launch: email, home town and up to 3 clubs they want to collect.
-- No emails go out yet (that waits for Resend). When someone later makes an account with the same
-- email and confirms it, their picks become "want this club" votes and they're marked a founding hunter.

create table public.launch_waitlist (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  home_area_id bigint references public.areas (id) on delete set null,
  club_ids bigint[] not null default '{}' check (cardinality(club_ids) <= 3),
  consent_at timestamptz not null,           -- agreed to launch emails
  source text check (source is null or char_length(source) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  joined_at timestamptz
);
alter table public.launch_waitlist enable row level security;
create policy launch_waitlist_staff_read on public.launch_waitlist for select using (public.has_staff_role());
revoke all on public.launch_waitlist from anon;
revoke insert, update, delete on public.launch_waitlist from authenticated;

/**
 * Join (or update) the waitlist. Anyone can call it, signed in or not. Only listed clubs count.
 * Returns nothing about other people: the same answer whether the email was new or not.
 */
create or replace function public.join_waitlist(email text, home_area bigint default null,
                                                 clubs bigint[] default '{}', consent boolean default false,
                                                 via text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e text := lower(btrim(coalesce(email, '')));
  picked bigint[];
begin
  if not coalesce(consent, false) then
    raise exception 'Tick the box to get the launch email' using errcode = '22023';
  end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(e) > 254 then
    raise exception 'Enter a real email address' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct c.id), '{}') into picked
    from public.clubs c where c.id = any(coalesce(clubs, '{}')) and public.club_is_listed(c.status);
  picked := picked[1:3];
  insert into public.launch_waitlist (email, home_area_id, club_ids, consent_at, source)
  values (e, (select id from public.areas where id = home_area), picked, now(), left(nullif(btrim(via), ''), 40))
  on conflict on constraint launch_waitlist_email_key do update
    set home_area_id = coalesce(excluded.home_area_id, launch_waitlist.home_area_id),
        club_ids = case when cardinality(excluded.club_ids) > 0 then excluded.club_ids else launch_waitlist.club_ids end,
        consent_at = now(), updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.join_waitlist(text, bigint, bigint[], boolean, text) from public;
grant execute on function public.join_waitlist(text, bigint, bigint[], boolean, text) to anon, authenticated;

/** When a waitlisted email confirms an account, link it and turn their club picks into wants. */
create or replace function public.link_waitlist()
returns trigger language plpgsql security definer set search_path = '' as $$
declare w public.launch_waitlist;
begin
  if new.email_confirmed_at is null or new.email is null then return new; end if;
  update public.launch_waitlist set user_id = new.id, joined_at = now()
   where email = lower(new.email) and user_id is null
  returning * into w;
  if w.id is not null then
    insert into public.club_wants (club_id, user_id)
    select c.id, new.id from public.clubs c
     where c.id = any(w.club_ids) and c.partner_status is distinct from 'active'
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.link_waitlist() from public, anon, authenticated;
create trigger link_waitlist after insert or update of email_confirmed_at on auth.users
  for each row execute function public.link_waitlist();

/** Admin: the most wanted clubs on the waitlist, plus totals. */
create or replace view public.waitlist_report with (security_invoker = true) as
select c.id as club_id, c.name, c.town, c.slug, count(*)::int as picks
from public.launch_waitlist w
cross join lateral unnest(w.club_ids) as picked(club_id)
join public.clubs c on c.id = picked.club_id
group by c.id;
revoke all on public.waitlist_report from anon;

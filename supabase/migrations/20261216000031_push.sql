-- Push notifications through Expo's push service (free, no account key needed).
-- The app registers its Expo push token; every minute the database sends any new
-- player notes (club joined, prize held, prize reminders, prize unlocked) as pushes.

insert into public.settings (key, value, description, is_public) values
  ('push.enabled', 'true', 'Send player notes as phone push notifications', false),
  ('push.max_age_hours', '24', 'Notes older than this are never pushed (stops a backlog going out at once)', false)
on conflict (key) do nothing;

create table public.push_tokens (
  token text primary key check (token ~ '^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]{8,200}\]$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
create policy push_tokens_read on public.push_tokens for select using (user_id = (select auth.uid()));
revoke all on public.push_tokens from anon;
revoke insert, update, delete on public.push_tokens from authenticated;

/** Saves this phone's push token for the signed-in player. A token moves with whoever signs in on the phone. */
create or replace function public.register_push_token(push_token text, device_platform text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into public.push_tokens (token, user_id, platform) values (push_token, uid, device_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
  -- Keep a player's list short: five phones is plenty.
  delete from public.push_tokens where user_id = uid and token not in (
    select token from public.push_tokens where user_id = uid order by updated_at desc limit 5);
end $$;
revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

/** Forgets this phone's token (sign out, or notifications turned off). */
create or replace function public.unregister_push_token(push_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = push_token and user_id = auth.uid();
$$;
revoke execute on function public.unregister_push_token(text) from public, anon;
grant execute on function public.unregister_push_token(text) to authenticated;

/** The words for one note. Kept in one place so the app's card and the push say the same thing. */
create or replace function public.push_message(note_id bigint)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case n.kind
    when 'club_joined' then jsonb_build_object(
      'title', 'A club you wanted just joined',
      'body', c.name || ' is collectable now. Go and bag it!',
      'url', '/club/' || c.slug)
    when 'prize_held' then jsonb_build_object(
      'title', 'Prize held for you',
      'body', r.title || coalesce(' from ' || re.name, '') || '. Go Hunter Pro to claim it.',
      'url', '/pro')
    when 'prize_expiring' then jsonb_build_object(
      'title', case n.stage when '7d' then 'Your prize goes in a week' when '1d' then 'Your prize goes tomorrow'
                            else 'Your prize goes in 2 hours' end,
      'body', r.title || coalesce(' from ' || re.name, '') || '. Claim it with Hunter Pro.',
      'url', '/pro')
    when 'prize_released' then jsonb_build_object(
      'title', 'Prize unlocked',
      'body', r.title || ' is waiting in Rewards.',
      'url', '/rewards')
  end
  from public.player_notifications n
  left join public.clubs c on c.id = n.club_id
  left join public.held_rewards h on h.id = n.held_reward_id
  left join public.rewards r on r.id = h.reward_id
  left join public.retailers re on re.id = r.retailer_id
  where n.id = note_id;
$$;
revoke execute on function public.push_message(bigint) from public, anon, authenticated;

/** Pushes waiting to go: one row per note per phone, newest notes only. */
create or replace view public.push_outbox with (security_invoker = true) as
select n.id as note_id, t.token, public.push_message(n.id) as msg
from public.player_notifications n
join public.push_tokens t on t.user_id = n.user_id
left join public.held_rewards h on h.id = n.held_reward_id
where n.pushed_at is null and n.read_at is null
  and n.created_at > now() - make_interval(hours => public.setting_int('push.max_age_hours', 24))
  -- A reminder for a prize that has since been released or ended is old news.
  and (n.kind not in ('prize_held', 'prize_expiring') or (h.released_at is null and h.expired_at is null));
revoke all on public.push_outbox from public, anon, authenticated;

/**
 * Sends waiting pushes to Expo in batches of 100 and marks the notes pushed.
 * Needs pg_net (on by default on Supabase). Returns how many messages went.
 */
create or replace function public.send_pushes()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  batch jsonb;
  ids bigint[];
  sent integer := 0;
begin
  if not public.setting_bool('push.enabled', true) then return 0; end if;
  if not exists (select 1 from pg_extension where extname = 'pg_net') then return 0; end if;
  -- Notes with no phone to go to are done too, so they don't wait forever.
  update public.player_notifications n set pushed_at = now()
   where n.pushed_at is null and not exists (select 1 from public.push_tokens t where t.user_id = n.user_id);
  loop
    select jsonb_agg(jsonb_build_object('to', o.token, 'title', o.msg ->> 'title', 'body', o.msg ->> 'body',
                                        'sound', 'default', 'data', jsonb_build_object('url', o.msg ->> 'url'))),
           array_agg(distinct o.note_id)
      into batch, ids
      from (select * from public.push_outbox where msg is not null order by note_id limit 100) o;
    exit when batch is null;
    execute 'select net.http_post(url := $1, body := $2, headers := $3)'
      using 'https://exp.host/--/api/v2/push/send', batch,
            '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
    update public.player_notifications set pushed_at = now() where id = any(ids);
    sent := sent + jsonb_array_length(batch);
  end loop;
  -- Anything left (too old, or old news) is closed off without a push.
  update public.player_notifications set pushed_at = now() where pushed_at is null and (
    created_at <= now() - make_interval(hours => public.setting_int('push.max_age_hours', 24))
    or id not in (select note_id from public.push_outbox));
  return sent;
end $$;
revoke execute on function public.send_pushes() from public, anon, authenticated;

do $$
begin
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
  perform cron.schedule('padelhunt-push', '* * * * *', 'select public.send_pushes()');
exception when others then
  raise notice 'pg_net or pg_cron not available, pushes need send_pushes() run another way: %', sqlerrm;
end $$;

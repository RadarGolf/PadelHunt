-- In-app account deletion (needed for the App Store and Google Play).
-- A player deletes their own account; everything that belongs to them goes with it through
-- "on delete cascade". Staff accounts are removed by an admin instead, so admin history stays intact.

create or replace function public.delete_my_account()
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if exists (select 1 from public.staff_roles where user_id = uid) then
    return 'staff';
  end if;

  perform set_config('padelhunt.trusted', 'on', true);
  -- Club staff may have confirmed visits or decided requests: keep those records, drop the link.
  update public.scans set confirmed_by = null where confirmed_by = uid;
  update public.scan_requests set decided_by = null where decided_by = uid;
  update public.club_claims set decided_by = null where decided_by = uid;
  update public.settings set updated_by = null where updated_by = uid;
  delete from auth.users where id = uid;
  perform set_config('padelhunt.trusted', 'off', true);
  return 'deleted';
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

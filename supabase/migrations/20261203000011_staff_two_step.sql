-- Staff powers need two-step sign-in. A staff member signed in with only a password or email link
-- (assurance level aal1) is treated as an ordinary player until they enter a code from their
-- authenticator app, which raises the session to aal2. This guards every policy and function that
-- checks has_staff_role() or is_admin(), not just the admin pages.
-- Lost phone: remove the user's factor in the Supabase dashboard (Authentication > Users).

create or replace function public.staff_session_ok()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

create or replace function public.has_staff_role(wanted public.staff_role[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.staff_session_ok() and exists (
    select 1 from public.staff_roles s
    where s.user_id = (select auth.uid())
      and (wanted is null or s.role = any (wanted) or s.role = 'admin')
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.staff_session_ok() and exists (
    select 1 from public.staff_roles s
    where s.user_id = (select auth.uid()) and s.role = 'admin'
  );
$$;

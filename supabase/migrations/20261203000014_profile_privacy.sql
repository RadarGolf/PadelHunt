-- Profile privacy: moderation and verification fields are for staff only, and profiles hidden
-- after reports stop being readable by other players.

drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select
  using ((is_public and public_hidden_at is null) or id = (select auth.uid()) or public.has_staff_role());

-- Column privileges: held_at, held_reason, phone_verified_at and invited_by are left out on purpose.
-- A new profiles column is unreadable through the API until it is added here.
revoke select on public.profiles from anon, authenticated;
grant select (id, handle, display_name, avatar_path, bio, is_public, home_area_id, home_area_set_at,
              home_club_id, public_hidden_at, created_at, updated_at)
  on public.profiles to anon, authenticated;

/** Staff view of the private profile fields. Empty for everyone else. */
create view public.profile_holds as
  select p.id, p.handle::text as handle, p.display_name, p.held_at, p.held_reason, p.phone_verified_at, p.invited_by
  from public.profiles p
  where public.has_staff_role();
revoke all on public.profile_holds from anon, authenticated;
grant select on public.profile_holds to authenticated;

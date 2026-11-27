-- CounselOne Phase 1 — PostgREST / API role grants
-- Fixes: "permission denied for table firm_memberships" (and other tables) after login.

grant usage on schema public to postgres, anon, authenticated, service_role;

grant all on all tables in schema public to postgres, service_role;

-- Authenticated clients (signed-in users); row access is enforced by RLS.
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.firms to authenticated;
grant select, insert, update, delete on public.firm_memberships to authenticated;
grant select, insert, update, delete on public.membership_roles to authenticated;
grant select on public.roles to authenticated;
grant select on public.permissions to authenticated;
grant select on public.role_permissions to authenticated;
grant select, insert, update on public.firm_invitations to authenticated;
grant select on public.audit_events to authenticated;
grant select on public.platform_admins to authenticated;

-- RPCs used by the application
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.is_profile_active() to authenticated;
grant execute on function public.has_active_firm_membership(uuid) to authenticated;
grant execute on function public.has_permission(uuid, text) to authenticated;
grant execute on function public.user_permission_codes(uuid) to authenticated;
grant execute on function public.log_audit_event(uuid, text, text, uuid, jsonb, uuid) to authenticated;
grant execute on function public.provision_firm(text, text, text, text, char(3), text) to authenticated;
grant execute on function public.create_firm_invitation(uuid, text, text, text) to authenticated;
grant execute on function public.accept_firm_invitation(text) to authenticated;

-- Optional: allow anon to read nothing sensitive (RLS still applies if policies exist)
grant usage on schema public to anon;
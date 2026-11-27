-- Ensure Edge Functions (service_role) can write integrations, secrets, and mappings

grant all on public.calendar_integrations to service_role;
grant all on public.calendar_integration_secrets to service_role;
grant all on public.calendar_event_mappings to service_role;
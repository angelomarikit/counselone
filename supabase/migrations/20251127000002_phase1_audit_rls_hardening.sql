-- Phase 1 audit hardening: prevent forged audit rows from the client.
-- Audit writes must go through log_audit_event() (SECURITY DEFINER).

drop policy if exists audit_events_insert on public.audit_events;
-- Edge delivery worker (service_role) must read/update notification_deliveries.
-- phase1 "grant all on all tables" does not apply to tables created later.

grant select, update on public.notification_deliveries to service_role;
-- Tables created after phase1 grants need explicit service_role access (Edge, ops scripts).

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
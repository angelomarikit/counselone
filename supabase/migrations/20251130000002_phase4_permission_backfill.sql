-- Idempotent Phase 4 permission backfill (safe to re-run after role changes)

insert into public.permissions (code, resource, action, description) values
  ('task.read', 'task', 'read', 'View tasks'),
  ('task.create', 'task', 'create', 'Create tasks'),
  ('task.edit', 'task', 'edit', 'Edit tasks and status'),
  ('task.assign', 'task', 'assign', 'Assign tasks to team members'),
  ('calendar.read', 'calendar', 'read', 'View calendar and deadlines'),
  ('calendar.create', 'calendar', 'create', 'Create calendar events and deadlines'),
  ('calendar.edit', 'calendar', 'edit', 'Edit calendar events')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'task.read', 'task.create', 'task.edit', 'task.assign',
  'calendar.read', 'calendar.create', 'calendar.edit'
)
where r.code in ('managing_partner', 'firm_admin', 'lawyer', 'paralegal', 'legal_secretary')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in ('task.read', 'calendar.read')
where r.code = 'accounting_officer'
on conflict do nothing;
-- Ensure firm leaders and accounting can approve expenses (fixes MP/firm_admin missing expense.approve after phased permission adds).

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'expense.read',
  'expense.create',
  'expense.submit',
  'expense.approve',
  'expense.pay'
)
where r.code in ('managing_partner', 'firm_admin', 'accounting_officer')
on conflict do nothing;
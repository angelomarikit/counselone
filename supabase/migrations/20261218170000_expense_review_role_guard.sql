-- Expense approval: honor approver firm roles even if role_permissions.expense.approve was not backfilled.

create or replace function public.user_can_approve_expenses(p_firm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_permission(p_firm_id, 'expense.approve')
  or exists (
    select 1
    from public.firm_memberships fm
    join public.membership_roles mr on mr.membership_id = fm.id
    join public.roles r on r.id = mr.role_id
    where fm.firm_id = p_firm_id
      and fm.user_id = auth.uid()
      and fm.status = 'active'
      and r.code in ('managing_partner', 'firm_admin', 'accounting_officer')
  );
$$;

create or replace function public.review_expense(
  p_firm_id uuid,
  p_expense_id uuid,
  p_approve boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exp public.expenses%rowtype;
begin
  if not public.user_can_approve_expenses(p_firm_id) then raise exception 'missing_expense_approve'; end if;
  if not public.user_can_access_expense(p_firm_id, p_expense_id) then raise exception 'expense_access_denied'; end if;

  select * into v_exp from public.expenses where id = p_expense_id and firm_id = p_firm_id for update;
  if v_exp.status <> 'submitted' then raise exception 'expense_not_submitted'; end if;

  update public.expenses
  set status = case when p_approve then 'approved'::public.expense_status else 'rejected'::public.expense_status end,
      updated_at = now()
  where id = p_expense_id;

  perform public.log_audit_event(
    p_firm_id, case when p_approve then 'expense.approved' else 'expense.rejected' end,
    'expense', p_expense_id, '{}'::jsonb
  );
end;
$$;

grant execute on function public.user_can_approve_expenses(uuid) to authenticated;
grant execute on function public.review_expense(uuid, uuid, boolean) to authenticated;
-- Allow deleting submitted / rejected unbilled expenses (withdraw or clear queue).

create or replace function public.delete_expense(p_firm_id uuid, p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_exp public.expenses%rowtype;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_permission(p_firm_id, 'expense.create') then raise exception 'missing_expense_create'; end if;
  if not public.user_can_access_expense(p_firm_id, p_expense_id) then raise exception 'expense_access_denied'; end if;

  select * into v_exp from public.expenses where id = p_expense_id and firm_id = p_firm_id for update;
  if not found then raise exception 'expense_not_found'; end if;
  if v_exp.invoice_line_id is not null then raise exception 'expense_invoiced'; end if;

  if v_exp.status = 'draft' then
    null;
  elsif v_exp.status in ('submitted', 'rejected') then
    if not public.has_permission(p_firm_id, 'expense.approve')
       and v_exp.created_by is distinct from v_user then
      raise exception 'expense_delete_denied';
    end if;
  elsif v_exp.status = 'approved' then
    if not public.has_permission(p_firm_id, 'expense.approve')
       and not (v_exp.created_by = v_user and public.expense_auto_approve_on_create(p_firm_id)) then
      raise exception 'expense_delete_denied';
    end if;
  else
    raise exception 'expense_not_deletable';
  end if;

  delete from public.expenses where id = p_expense_id;

  perform public.log_audit_event(p_firm_id, 'expense.deleted', 'expense', p_expense_id, '{}'::jsonb);
end;
$$;
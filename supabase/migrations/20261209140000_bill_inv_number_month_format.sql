-- Billing statements: BILL-YYYY-MM-NNNN · Formal invoices: PREFIX-YYYY-MM-NNNN (default INV)

create or replace function public.next_billing_statement_number(p_firm_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next int;
  v_year text := to_char(current_date, 'YYYY');
  v_month text := to_char(current_date, 'MM');
begin
  select count(*) + 1 into v_next
  from public.invoices
  where firm_id = p_firm_id
    and billing_statement_number is not null
    and (
      billing_statement_number like 'BILL-' || v_year || '-' || v_month || '-%'
      or billing_statement_number like 'BS-' || v_year || '-' || v_month || '-%'
    );

  return 'BILL-' || v_year || '-' || v_month || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function public.next_invoice_number(p_firm_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text := 'INV';
  v_next int;
  v_year text := to_char(current_date, 'YYYY');
  v_month text := to_char(current_date, 'MM');
  v_num text;
  v_bp public.firm_bir_profiles%rowtype;
begin
  select * into v_bp from public.firm_bir_profiles where firm_id = p_firm_id for update;
  if found then
    v_prefix := coalesce(nullif(trim(v_bp.invoice_series_prefix), ''), 'INV');
    v_next := greatest(v_bp.invoice_next_number, 1);
    v_num := v_prefix || '-' || v_year || '-' || v_month || '-' || lpad(v_next::text, 4, '0');
    update public.firm_bir_profiles
    set invoice_next_number = v_next + 1, updated_by = auth.uid()
    where firm_id = p_firm_id;
    return v_num;
  end if;

  select count(*) + 1 into v_next
  from public.invoices
  where firm_id = p_firm_id
    and invoice_number is not null
    and invoice_number like 'INV-' || v_year || '-' || v_month || '-%';

  return 'INV-' || v_year || '-' || v_month || '-' || lpad(v_next::text, 4, '0');
end;
$$;

grant execute on function public.next_billing_statement_number(uuid) to authenticated;
grant execute on function public.next_invoice_number(uuid) to authenticated;
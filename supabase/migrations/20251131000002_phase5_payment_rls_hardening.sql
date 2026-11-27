-- Phase 5 audit fix — scope payment reads to invoices the caller may access

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated
  using (
    public.has_active_firm_membership(firm_id)
    and public.has_permission(firm_id, 'billing.read')
    and exists (
      select 1
      from public.payment_allocations pa
      where pa.payment_id = payments.id
        and pa.firm_id = payments.firm_id
        and public.user_can_access_invoice(pa.firm_id, pa.invoice_id)
    )
  );

drop policy if exists payment_allocations_select on public.payment_allocations;
create policy payment_allocations_select on public.payment_allocations for select to authenticated
  using (public.user_can_access_invoice(firm_id, invoice_id));
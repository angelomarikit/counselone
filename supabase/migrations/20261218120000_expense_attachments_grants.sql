-- Table may exist from an early manual apply without API grants (PostgREST 403 / permission denied).

grant select on public.expense_attachments to authenticated;

drop policy if exists expense_attachments_select on public.expense_attachments;
create policy expense_attachments_select on public.expense_attachments
  for select to authenticated
  using (public.user_can_access_expense(firm_id, expense_id) and upload_status = 'ready');

notify pgrst, 'reload schema';
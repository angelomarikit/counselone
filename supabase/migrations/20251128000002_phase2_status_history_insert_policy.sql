-- Phase 2 audit fix: allow authorized status history inserts (RLS was enabled with no INSERT policy)

create policy matter_status_history_insert on public.matter_status_history
  for insert to authenticated
  with check (
    public.user_can_access_matter(firm_id, matter_id)
    and public.has_permission(firm_id, 'matter.edit')
    and (changed_by is null or changed_by = auth.uid())
  );
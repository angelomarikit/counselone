-- Matter create failed with 42501 on INSERT … RETURNING (app: "You do not have permission to save").
-- INSERT succeeded in policy, but RETURNING applies matters_select, and user_can_access_matter()
-- re-reads public.matters in a way that hides the new row. Evaluate access on the row directly.

drop policy if exists matters_select on public.matters;

create policy matters_select on public.matters
  for select to authenticated
  using (
    public.has_active_firm_membership(firm_id)
    and (
      not is_restricted
      or created_by = auth.uid()
      or public.has_permission(firm_id, 'matter.manage')
      or exists (
        select 1
        from public.matter_members mm
        where mm.matter_id = matters.id
          and mm.user_id = auth.uid()
      )
    )
  );

create or replace function public.user_can_access_matter(p_firm_id uuid, p_matter_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.matters m
    where m.id = p_matter_id
      and m.firm_id = p_firm_id
      and public.has_active_firm_membership(p_firm_id)
      and (
        not m.is_restricted
        or m.created_by = auth.uid()
        or public.has_permission(p_firm_id, 'matter.manage')
        or exists (
          select 1 from public.matter_members mm
          where mm.matter_id = m.id and mm.user_id = auth.uid()
        )
      )
  );
$$;
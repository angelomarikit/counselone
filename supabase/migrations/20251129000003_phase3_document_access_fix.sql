-- Fix document upload 403: align access checks with create flow + ensure API grants

create or replace function public.user_can_access_document(p_firm_id uuid, p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.documents d
    where d.id = p_document_id
      and d.firm_id = p_firm_id
      and d.archived_at is null
      and public.has_active_firm_membership(p_firm_id)
      and (
        public.has_permission(p_firm_id, 'document.read')
        or (
          public.has_permission(p_firm_id, 'document.create')
          and d.created_by = auth.uid()
        )
      )
      and (
        d.matter_id is null
        or public.user_can_access_matter(p_firm_id, d.matter_id)
      )
  );
$$;

-- Re-apply insert policy with active membership check (idempotent)
drop policy if exists documents_insert on public.documents;

create policy documents_insert on public.documents for insert to authenticated
  with check (
    public.has_active_firm_membership(firm_id)
    and public.has_permission(firm_id, 'document.create')
    and (
      matter_id is null
      or public.user_can_access_matter(firm_id, matter_id)
    )
    and (
      folder_id is null
      or (
        public.user_can_access_folder(firm_id, folder_id)
        and exists (
          select 1
          from public.document_folders df
          where df.id = folder_id
            and df.firm_id = firm_id
            and df.matter_id is not distinct from matter_id
        )
      )
    )
  );

grant select, insert, update, delete on public.document_folders to authenticated;
grant select, insert, update, delete on public.documents to authenticated;
grant select, insert, update on public.document_versions to authenticated;
grant select, insert on public.document_index_jobs to authenticated;

grant execute on function public.user_can_access_document(uuid, uuid) to authenticated;
grant execute on function public.user_can_access_folder(uuid, uuid) to authenticated;
grant execute on function public.search_documents(uuid, text, uuid, int) to authenticated;
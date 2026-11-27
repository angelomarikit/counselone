-- Phase 3 audit: align documents.folder_id with folder matter scope on insert/update

drop policy if exists documents_insert on public.documents;

create policy documents_insert on public.documents for insert to authenticated
  with check (
    public.has_permission(firm_id, 'document.create')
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

drop policy if exists documents_update on public.documents;

create policy documents_update on public.documents for update to authenticated
  using (
    public.has_permission(firm_id, 'document.edit')
    and public.user_can_access_document(firm_id, id)
  )
  with check (
    public.has_permission(firm_id, 'document.edit')
    and public.user_can_access_document(firm_id, id)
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
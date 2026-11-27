-- Reliable document upload path (SECURITY DEFINER) + idempotent permission backfill

insert into public.permissions (code, resource, action, description) values
  ('document.read', 'document', 'read', 'View documents and folders'),
  ('document.create', 'document', 'create', 'Upload and register documents'),
  ('document.edit', 'document', 'edit', 'Rename and add document versions'),
  ('document.download', 'document', 'download', 'Download document files'),
  ('document.archive', 'document', 'archive', 'Archive documents'),
  ('folder.manage', 'folder', 'manage', 'Create and organize folders')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'document.read', 'document.create', 'document.edit', 'document.download', 'document.archive', 'folder.manage'
)
where r.code in ('managing_partner', 'firm_admin')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code in (
  'document.read', 'document.create', 'document.edit', 'document.download', 'folder.manage'
)
where r.code in ('lawyer', 'paralegal', 'legal_secretary')
on conflict do nothing;

create or replace function public.register_document_upload(
  p_firm_id uuid,
  p_title text,
  p_file_name text,
  p_mime_type text default null,
  p_byte_size bigint default null,
  p_folder_id uuid default null,
  p_matter_id uuid default null,
  p_description text default null,
  p_version_notes text default null,
  p_existing_document_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := auth.uid();
  v_document_id uuid;
  v_version_id uuid := gen_random_uuid();
  v_version_number int;
  v_storage_path text;
  v_safe_name text;
  v_ext text;
begin
  if v_user is null then
    raise exception 'not_authenticated';
  end if;

  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'no_active_membership';
  end if;

  if not public.has_permission(p_firm_id, 'document.create') then
    raise exception 'missing_document_create';
  end if;

  if p_matter_id is not null and not public.user_can_access_matter(p_firm_id, p_matter_id) then
    raise exception 'matter_access_denied';
  end if;

  if p_folder_id is not null then
    if not public.user_can_access_folder(p_firm_id, p_folder_id) then
      raise exception 'folder_access_denied';
    end if;
    if not exists (
      select 1 from public.document_folders df
      where df.id = p_folder_id
        and df.firm_id = p_firm_id
        and df.matter_id is not distinct from p_matter_id
    ) then
      raise exception 'folder_scope_mismatch';
    end if;
  end if;

  v_safe_name := regexp_replace(coalesce(p_file_name, 'file'), '[^\w.\-]+', '_', 'g');
  v_ext := lower(nullif(regexp_replace(p_file_name, '^.*\.', ''), p_file_name));

  if p_existing_document_id is null then
    insert into public.documents (
      firm_id, folder_id, matter_id, title, file_extension, description, created_by
    ) values (
      p_firm_id,
      p_folder_id,
      p_matter_id,
      trim(p_title),
      nullif(v_ext, ''),
      nullif(trim(coalesce(p_description, '')), ''),
      v_user
    )
    returning id into v_document_id;
  else
    v_document_id := p_existing_document_id;
    if not public.user_can_access_document(p_firm_id, v_document_id) then
      raise exception 'document_access_denied';
    end if;
  end if;

  select coalesce(max(version_number), 0) + 1
  into v_version_number
  from public.document_versions
  where document_id = v_document_id;

  v_storage_path := p_firm_id::text || '/' || v_document_id::text || '/' || v_version_id::text || '/' || v_safe_name;

  insert into public.document_versions (
    id,
    firm_id,
    document_id,
    version_number,
    storage_path,
    file_name,
    mime_type,
    byte_size,
    upload_status,
    version_notes,
    uploaded_by
  ) values (
    v_version_id,
    p_firm_id,
    v_document_id,
    v_version_number,
    v_storage_path,
    p_file_name,
    coalesce(nullif(p_mime_type, ''), 'application/octet-stream'),
    p_byte_size,
    'pending',
    nullif(trim(coalesce(p_version_notes, '')), ''),
    v_user
  );

  return jsonb_build_object(
    'document_id', v_document_id,
    'version_id', v_version_id,
    'storage_path', v_storage_path,
    'version_number', v_version_number,
    'is_new_document', p_existing_document_id is null
  );
end;
$$;

create or replace function public.complete_document_version_upload(
  p_firm_id uuid,
  p_version_id uuid,
  p_success boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_document_id uuid;
  v_status public.document_upload_status;
  v_is_first_ready boolean;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if not public.has_active_firm_membership(p_firm_id) then raise exception 'no_active_membership'; end if;

  select dv.document_id, dv.upload_status
  into v_document_id, v_status
  from public.document_versions dv
  where dv.id = p_version_id
    and dv.firm_id = p_firm_id
    and dv.uploaded_by = v_user;

  if v_document_id is null then
    raise exception 'version_not_found';
  end if;

  if p_success then
    update public.document_versions
    set upload_status = 'ready'
    where id = p_version_id;

    update public.documents
    set current_version_id = p_version_id,
        updated_at = now()
  where id = v_document_id;

    insert into public.document_index_jobs (firm_id, document_version_id, status, error_message)
    values (
      p_firm_id,
      p_version_id,
      'skipped',
      'Full-text extraction queue — Phase 3 baseline uses title search only'
    );
  else
    update public.document_versions set upload_status = 'failed' where id = p_version_id;

    select not exists (
      select 1
      from public.document_versions dv2
      where dv2.document_id = v_document_id
        and dv2.upload_status = 'ready'
    )
    into v_is_first_ready;

    if v_is_first_ready then
      update public.documents set archived_at = now() where id = v_document_id and archived_at is null;
    end if;
  end if;
end;
$$;

grant execute on function public.register_document_upload(
  uuid, text, text, text, bigint, uuid, uuid, text, text, uuid
) to authenticated;

grant execute on function public.complete_document_version_upload(uuid, uuid, boolean) to authenticated;
-- Link documents to clients; tag documents to matters from the client library.

alter table public.documents
  add column if not exists client_contact_id uuid references public.contacts (id) on delete set null;

create index if not exists documents_client_contact_idx
  on public.documents (firm_id, client_contact_id)
  where archived_at is null;

create or replace function public.matter_belongs_to_contact(
  p_firm_id uuid,
  p_matter_id uuid,
  p_contact_id uuid
)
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
      and (
        m.client_contact_id = p_contact_id
        or exists (
          select 1
          from public.matter_parties mp
          where mp.matter_id = m.id
            and mp.contact_id = p_contact_id
            and mp.party_role = 'client'
        )
      )
  );
$$;

grant execute on function public.matter_belongs_to_contact(uuid, uuid, uuid) to authenticated;

create or replace function public.register_document_upload(
  p_firm_id uuid,
  p_title text,
  p_file_name text,
  p_mime_type text default null,
  p_byte_size bigint default null,
  p_folder_id uuid default null,
  p_matter_id uuid default null,
  p_client_contact_id uuid default null,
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

  if p_client_contact_id is not null then
    if not exists (
      select 1 from public.contacts c
      where c.id = p_client_contact_id
        and c.firm_id = p_firm_id
        and c.archived_at is null
    ) then
      raise exception 'contact_not_found';
    end if;
  end if;

  if p_matter_id is not null and not public.user_can_access_matter(p_firm_id, p_matter_id) then
    raise exception 'matter_access_denied';
  end if;

  if p_matter_id is not null and p_client_contact_id is not null then
    if not public.matter_belongs_to_contact(p_firm_id, p_matter_id, p_client_contact_id) then
      raise exception 'matter_client_mismatch';
    end if;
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
      firm_id, folder_id, matter_id, client_contact_id, title, file_extension, description, created_by
    ) values (
      p_firm_id,
      p_folder_id,
      p_matter_id,
      p_client_contact_id,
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

grant execute on function public.register_document_upload(
  uuid, text, text, text, bigint, uuid, uuid, uuid, text, text, uuid
) to authenticated;

create or replace function public.link_document_to_matter(
  p_firm_id uuid,
  p_document_id uuid,
  p_matter_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contact uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'no_active_membership';
  end if;
  if not public.has_permission(p_firm_id, 'document.edit') then
    raise exception 'missing_permission';
  end if;
  if not public.user_can_access_document(p_firm_id, p_document_id) then
    raise exception 'document_access_denied';
  end if;

  select d.client_contact_id into v_contact
  from public.documents d
  where d.id = p_document_id and d.firm_id = p_firm_id;

  if not found then
    raise exception 'document_not_found';
  end if;

  if p_matter_id is not null then
    if not public.user_can_access_matter(p_firm_id, p_matter_id) then
      raise exception 'matter_access_denied';
    end if;
    if v_contact is not null and not public.matter_belongs_to_contact(p_firm_id, p_matter_id, v_contact) then
      raise exception 'matter_client_mismatch';
    end if;
  end if;

  update public.documents
  set matter_id = p_matter_id, updated_at = now()
  where id = p_document_id and firm_id = p_firm_id;
end;
$$;

grant execute on function public.link_document_to_matter(uuid, uuid, uuid) to authenticated;
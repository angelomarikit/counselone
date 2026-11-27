-- CounselOne Phase 3 — M02 Documents, folders, versions, private storage

create type public.document_upload_status as enum ('pending', 'ready', 'failed');
create type public.document_index_status as enum ('pending', 'processing', 'ready', 'failed', 'skipped');

-- ---------------------------------------------------------------------------
-- Folders
-- ---------------------------------------------------------------------------

create table public.document_folders (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  matter_id uuid references public.matters (id) on delete cascade,
  parent_folder_id uuid references public.document_folders (id) on delete cascade,
  name text not null,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  constraint document_folders_no_self_parent check (parent_folder_id is distinct from id)
);

create unique index document_folders_name_idx on public.document_folders (
  firm_id,
  (coalesce(parent_folder_id, '00000000-0000-0000-0000-000000000000'::uuid)),
  lower(name)
);

create index document_folders_firm_idx on public.document_folders (firm_id);
create index document_folders_matter_idx on public.document_folders (firm_id, matter_id);

-- ---------------------------------------------------------------------------
-- Documents & versions
-- ---------------------------------------------------------------------------

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  folder_id uuid references public.document_folders (id) on delete set null,
  matter_id uuid references public.matters (id) on delete set null,
  title text not null,
  file_extension text,
  description text,
  confidentiality text not null default 'standard',
  current_version_id uuid,
  archived_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
  ) stored
);

create index documents_firm_idx on public.documents (firm_id) where archived_at is null;
create index documents_folder_idx on public.documents (firm_id, folder_id) where archived_at is null;
create index documents_matter_idx on public.documents (firm_id, matter_id) where archived_at is null;
create index documents_search_idx on public.documents using gin (search_vector);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  version_number int not null,
  storage_path text not null,
  file_name text not null,
  mime_type text,
  byte_size bigint,
  upload_status public.document_upload_status not null default 'pending',
  version_notes text,
  uploaded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  constraint document_versions_document_version_unique unique (document_id, version_number),
  constraint document_versions_storage_path_unique unique (storage_path)
);

create index document_versions_document_idx on public.document_versions (document_id, version_number desc);

alter table public.documents
  add constraint documents_current_version_fkey
  foreign key (current_version_id) references public.document_versions (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Index jobs (full-text extraction; semantic embeddings deferred)
-- ---------------------------------------------------------------------------

create table public.document_index_jobs (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  document_version_id uuid not null references public.document_versions (id) on delete cascade,
  status public.document_index_status not null default 'pending',
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index document_index_jobs_version_idx on public.document_index_jobs (document_version_id);

-- ---------------------------------------------------------------------------
-- Access helper
-- ---------------------------------------------------------------------------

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
      and public.has_permission(p_firm_id, 'document.read')
      and (
        d.matter_id is null
        or public.user_can_access_matter(p_firm_id, d.matter_id)
      )
  );
$$;

create or replace function public.user_can_access_folder(p_firm_id uuid, p_folder_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.document_folders f
    where f.id = p_folder_id
      and f.firm_id = p_firm_id
      and public.has_active_firm_membership(p_firm_id)
      and public.has_permission(p_firm_id, 'document.read')
      and (
        f.matter_id is null
        or public.user_can_access_matter(p_firm_id, f.matter_id)
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Search (PostgreSQL full-text; semantic search explicitly out of scope)
-- ---------------------------------------------------------------------------

create or replace function public.search_documents(
  p_firm_id uuid,
  p_query text,
  p_matter_id uuid default null,
  p_limit int default 25
)
returns table (
  document_id uuid,
  title text,
  matter_id uuid,
  rank real
)
language sql
stable
security definer
set search_path = public
as $$
  select
    d.id,
    d.title,
    d.matter_id,
    ts_rank(d.search_vector, websearch_to_tsquery('english', p_query)) as rank
  from public.documents d
  where d.firm_id = p_firm_id
    and d.archived_at is null
    and (p_matter_id is null or d.matter_id = p_matter_id)
    and public.user_can_access_document(p_firm_id, d.id)
    and d.search_vector @@ websearch_to_tsquery('english', p_query)
  order by rank desc
  limit least(greatest(p_limit, 1), 100);
$$;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- Storage bucket (private)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'firm-documents',
  'firm-documents',
  false,
  52428800,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'image/jpeg',
    'image/png'
  ]::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit;

-- ---------------------------------------------------------------------------
-- RLS — tables
-- ---------------------------------------------------------------------------

alter table public.document_folders enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.document_index_jobs enable row level security;

create policy document_folders_select on public.document_folders for select to authenticated
  using (public.user_can_access_folder(firm_id, id));

create policy document_folders_insert on public.document_folders for insert to authenticated
  with check (
    public.has_permission(firm_id, 'folder.manage')
    and (
      matter_id is null
      or public.user_can_access_matter(firm_id, matter_id)
    )
  );

create policy document_folders_update on public.document_folders for update to authenticated
  using (public.has_permission(firm_id, 'folder.manage') and public.user_can_access_folder(firm_id, id));

create policy documents_select on public.documents for select to authenticated
  using (public.user_can_access_document(firm_id, id));

create policy documents_insert on public.documents for insert to authenticated
  with check (
    public.has_permission(firm_id, 'document.create')
    and (
      matter_id is null
      or public.user_can_access_matter(firm_id, matter_id)
    )
  );

create policy documents_update on public.documents for update to authenticated
  using (
    public.has_permission(firm_id, 'document.edit')
    and public.user_can_access_document(firm_id, id)
  );

create policy document_versions_select on public.document_versions for select to authenticated
  using (public.user_can_access_document(firm_id, document_id));

create policy document_versions_insert on public.document_versions for insert to authenticated
  with check (
    public.has_permission(firm_id, 'document.create')
    and uploaded_by = auth.uid()
    and public.user_can_access_document(firm_id, document_id)
  );

create policy document_versions_update on public.document_versions for update to authenticated
  using (
    public.has_permission(firm_id, 'document.edit')
    and public.user_can_access_document(firm_id, document_id)
  );

create policy document_index_jobs_select on public.document_index_jobs for select to authenticated
  using (
    public.has_active_firm_membership(firm_id)
    and public.has_permission(firm_id, 'document.read')
  );

create policy document_index_jobs_insert on public.document_index_jobs for insert to authenticated
  with check (public.has_permission(firm_id, 'document.create'));

-- ---------------------------------------------------------------------------
-- Storage RLS
-- ---------------------------------------------------------------------------

create policy firm_documents_storage_select on storage.objects for select to authenticated
  using (
    bucket_id = 'firm-documents'
    and exists (
      select 1
      from public.document_versions dv
      join public.documents d on d.id = dv.document_id
      where dv.storage_path = storage.objects.name
        and dv.upload_status = 'ready'
        and public.has_permission(d.firm_id, 'document.download')
        and public.user_can_access_document(d.firm_id, d.id)
    )
  );

create policy firm_documents_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'firm-documents'
    and exists (
      select 1
      from public.document_versions dv
      where dv.storage_path = storage.objects.name
        and dv.uploaded_by = auth.uid()
        and dv.upload_status = 'pending'
        and public.has_permission(dv.firm_id, 'document.create')
    )
  );

create policy firm_documents_storage_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'firm-documents'
    and public.has_permission((split_part(name, '/', 1))::uuid, 'document.archive')
  );

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger documents_set_updated_at
before update on public.documents
for each row execute function public.set_updated_at();

create trigger document_index_jobs_set_updated_at
before update on public.document_index_jobs
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

grant select, insert, update, delete on public.document_folders to authenticated;
grant select, insert, update, delete on public.documents to authenticated;
grant select, insert, update on public.document_versions to authenticated;
grant select, insert on public.document_index_jobs to authenticated;

grant execute on function public.user_can_access_document(uuid, uuid) to authenticated;
grant execute on function public.user_can_access_folder(uuid, uuid) to authenticated;
grant execute on function public.search_documents(uuid, text, uuid, int) to authenticated;
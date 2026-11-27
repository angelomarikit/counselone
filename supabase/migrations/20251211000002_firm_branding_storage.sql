-- Public bucket for firm logos (sidebar / branding)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'firm-branding',
  'firm-branding',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy firm_branding_storage_select on storage.objects for select
  using (bucket_id = 'firm-branding');

create policy firm_branding_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'firm-branding'
    and public.has_permission((split_part(name, '/', 1))::uuid, 'firm.update')
  );

create policy firm_branding_storage_update on storage.objects for update to authenticated
  using (
    bucket_id = 'firm-branding'
    and public.has_permission((split_part(name, '/', 1))::uuid, 'firm.update')
  );

create policy firm_branding_storage_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'firm-branding'
    and public.has_permission((split_part(name, '/', 1))::uuid, 'firm.update')
  );
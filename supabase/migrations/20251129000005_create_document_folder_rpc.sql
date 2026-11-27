create or replace function public.create_document_folder(
  p_firm_id uuid,
  p_name text,
  p_matter_id uuid default null,
  p_parent_folder_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_folder_id uuid;
  v_name text := trim(p_name);
begin
  if v_user is null then raise exception 'not_authenticated'; end if;
  if v_name = '' then raise exception 'folder_name_required'; end if;

  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'no_active_membership';
  end if;

  if not public.has_permission(p_firm_id, 'folder.manage') then
    raise exception 'missing_folder_manage';
  end if;

  if p_matter_id is not null and not public.user_can_access_matter(p_firm_id, p_matter_id) then
    raise exception 'matter_access_denied';
  end if;

  if p_parent_folder_id is not null then
    if not public.user_can_access_folder(p_firm_id, p_parent_folder_id) then
      raise exception 'parent_folder_access_denied';
    end if;
    if not exists (
      select 1 from public.document_folders pf
      where pf.id = p_parent_folder_id
        and pf.firm_id = p_firm_id
        and pf.matter_id is not distinct from p_matter_id
    ) then
      raise exception 'parent_folder_scope_mismatch';
    end if;
  end if;

  insert into public.document_folders (firm_id, matter_id, parent_folder_id, name, created_by)
  values (p_firm_id, p_matter_id, p_parent_folder_id, v_name, v_user)
  returning id into v_folder_id;

  return v_folder_id;
end;
$$;

grant execute on function public.create_document_folder(uuid, text, uuid, uuid) to authenticated;
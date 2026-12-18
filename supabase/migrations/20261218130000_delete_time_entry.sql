-- Delete unbilled time entries (security definer; table has no direct delete grant).

create or replace function public.delete_time_entry(p_firm_id uuid, p_time_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_te public.time_entries%rowtype;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;

  if not public.has_permission(p_firm_id, 'time.edit')
     and not (
       public.has_permission(p_firm_id, 'time.create')
       and exists (
         select 1 from public.time_entries
         where id = p_time_entry_id and firm_id = p_firm_id and created_by = v_user
       )
     ) then
    raise exception 'missing_time_delete';
  end if;

  select * into v_te from public.time_entries where id = p_time_entry_id and firm_id = p_firm_id for update;
  if not found then raise exception 'time_entry_not_found'; end if;
  if not public.user_can_access_matter(p_firm_id, v_te.matter_id) then raise exception 'matter_access_denied'; end if;
  if v_te.invoice_line_id is not null then raise exception 'time_entry_invoiced'; end if;

  delete from public.time_entries where id = p_time_entry_id;

  perform public.log_audit_event(
    p_firm_id,
    'time_entry.deleted',
    'time_entry',
    p_time_entry_id,
    jsonb_build_object('matter_id', v_te.matter_id)
  );
end;
$$;

grant execute on function public.delete_time_entry(uuid, uuid) to authenticated;
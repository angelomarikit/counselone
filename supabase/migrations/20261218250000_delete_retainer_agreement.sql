-- Remove a retainer agreement (usage and period balances cascade).

create or replace function public.delete_retainer_agreement(p_firm_id uuid, p_retainer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_permission(p_firm_id, 'retainer.manage') then
    raise exception 'missing_retainer_manage';
  end if;
  if not public.user_can_access_retainer(p_firm_id, p_retainer_id) then
    raise exception 'retainer_access_denied';
  end if;

  if not exists (
    select 1 from public.retainer_agreements where id = p_retainer_id and firm_id = p_firm_id
  ) then
    raise exception 'retainer_not_found';
  end if;

  delete from public.retainer_agreements
  where id = p_retainer_id and firm_id = p_firm_id;

  perform public.log_audit_event(
    p_firm_id, 'retainer.deleted', 'retainer_agreement', p_retainer_id, '{}'::jsonb
  );
end;
$$;

grant execute on function public.delete_retainer_agreement(uuid, uuid) to authenticated;
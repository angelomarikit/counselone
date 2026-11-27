-- Local testing: platform admins may accept a pending invitation while signed in with a different email.
-- Normal users must still match invitation email (accept_firm_invitation).

create or replace function public.accept_firm_invitation_admin_override(p_raw_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_inv public.firm_invitations%rowtype;
  v_membership_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_platform_admin() then
    raise exception 'Platform administrator required for invitation override';
  end if;
  if not public.is_profile_active() then
    raise exception 'User account is deactivated';
  end if;

  v_hash := encode(digest(p_raw_token, 'sha256'), 'hex');

  select * into v_inv
  from public.firm_invitations
  where token_hash = v_hash
  for update;

  if not found then
    raise exception 'Invalid invitation';
  end if;

  if v_inv.status <> 'pending' then
    raise exception 'Invitation is not pending';
  end if;

  if v_inv.expires_at < now() then
    update public.firm_invitations set status = 'expired' where id = v_inv.id;
    raise exception 'Invitation has expired';
  end if;

  insert into public.firm_memberships (firm_id, user_id, status, invited_at, joined_at)
  values (v_inv.firm_id, auth.uid(), 'active', v_inv.created_at, now())
  on conflict (firm_id, user_id) do update
  set
    status = 'active',
    joined_at = coalesce(firm_memberships.joined_at, excluded.joined_at),
    updated_at = now()
  returning id into v_membership_id;

  insert into public.membership_roles (membership_id, role_id, assigned_by)
  values (v_membership_id, v_inv.role_id, v_inv.invited_by)
  on conflict (membership_id, role_id) do nothing;

  update public.firm_invitations
  set
    status = 'accepted',
    accepted_at = now(),
    accepted_by = auth.uid(),
    message = coalesce(message, '') || ' [Accepted by platform admin override for testing]'
  where id = v_inv.id;

  perform public.log_audit_event(
    v_inv.firm_id,
    'team.invitation_accepted',
    'firm_membership',
    v_membership_id,
    jsonb_build_object('invitation_id', v_inv.id, 'admin_override', true)
  );

  return jsonb_build_object('firm_id', v_inv.firm_id, 'membership_id', v_membership_id);
end;
$$;

grant execute on function public.accept_firm_invitation_admin_override(text) to authenticated;
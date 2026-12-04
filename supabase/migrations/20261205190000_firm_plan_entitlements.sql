-- Plan + add-on context for any active firm member (feature gates in the app).

create or replace function public.get_firm_plan_entitlements(p_firm_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.firm_subscription_profiles%rowtype;
  v_trial_expired boolean := false;
  v_workspace_locked boolean := false;
begin
  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'not_a_member';
  end if;

  select * into v_row from public.firm_subscription_profiles where firm_id = p_firm_id;
  if not found then
    insert into public.firm_subscription_profiles (firm_id) values (p_firm_id)
    returning * into v_row;
  end if;

  if v_row.account_type = 'trial'
     and v_row.trial_ends_at is not null
     and v_row.billing_status is distinct from 'active'::public.firm_billing_status
     and v_row.trial_ends_at <= now() then
    v_trial_expired := true;
  elsif v_row.account_type <> 'partner'
     and v_row.trial_ends_at is not null
     and v_row.trial_ends_at <= now()
     and v_row.billing_status is distinct from 'active'::public.firm_billing_status then
    v_trial_expired := true;
  end if;

  if v_row.account_type <> 'partner' and v_row.billing_status is distinct from 'active'::public.firm_billing_status then
    v_workspace_locked := v_trial_expired or v_row.account_type = 'suspended_billing';
  end if;

  return jsonb_build_object(
    'subscription_plan', coalesce(nullif(trim(v_row.subscription_plan), ''), 'professional'),
    'selected_addons', coalesce(v_row.selected_addons, '[]'::jsonb),
    'account_type', v_row.account_type,
    'billing_status', v_row.billing_status,
    'trial_expired', v_trial_expired,
    'workspace_locked', v_workspace_locked
  );
end;
$$;

grant execute on function public.get_firm_plan_entitlements(uuid) to authenticated;
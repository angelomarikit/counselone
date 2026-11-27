-- CounselOne — default firm currency PHP (Philippine Peso)

alter table public.firms
  alter column default_currency set default 'PHP';

update public.firms
set default_currency = 'PHP'
where default_currency = 'USD';

create or replace function public.provision_firm(
  p_name text,
  p_slug text,
  p_owner_email text,
  p_legal_name text default null,
  p_default_currency char(3) default 'PHP',
  p_timezone text default 'UTC'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_firm_id uuid;
  v_role_id uuid;
  v_raw_token text;
  v_token_hash text;
  v_invitation_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Platform administrator required';
  end if;
  if not public.is_profile_active() then
    raise exception 'User account is deactivated';
  end if;

  insert into public.firms (name, slug, legal_name, default_currency, timezone, created_by)
  values (p_name, lower(p_slug), p_legal_name, coalesce(p_default_currency, 'PHP'), coalesce(p_timezone, 'UTC'), auth.uid())
  returning id into v_firm_id;

  select id into v_role_id from public.roles where code = 'managing_partner' limit 1;

  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

  insert into public.firm_invitations (
    firm_id, email, role_id, token_hash, status, message, invited_by
  )
  values (
    v_firm_id, lower(trim(p_owner_email)), v_role_id, v_token_hash, 'pending', null, auth.uid()
  )
  returning id into v_invitation_id;

  return jsonb_build_object(
    'firm_id', v_firm_id,
    'invitation_id', v_invitation_id,
    'invitation_token', v_raw_token
  );
end;
$$;
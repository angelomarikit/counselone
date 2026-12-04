do $probe$
declare
  v_user uuid;
  v_firm uuid := 'b1d2c1db-ced0-4c8e-944a-140989efafbc';
  v_id uuid;
begin
  select user_id into v_user
  from public.firm_memberships
  where firm_id = v_firm and status = 'active'
  limit 1;

  perform set_config('request.jwt.claim.sub', v_user::text, true);
  execute 'set local role authenticated';

  insert into public.matters (firm_id, reference_number, title, status, matter_category, created_by)
  values (v_firm, 'M-TEST-PERM', 'Permission probe', 'active', 'non_litigation', v_user)
  returning id into v_id;

  raise exception 'PROBE_OK %', v_id;
exception
  when others then
    raise exception 'PROBE_FAIL % %', sqlstate, sqlerrm;
end
$probe$;

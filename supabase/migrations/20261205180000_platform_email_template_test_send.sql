-- Platform admin: resolve an email template with sample vars (for inbox test sends).

create or replace function public.platform_preview_email_template(
  p_template_key text,
  p_firm_id uuid default null,
  p_vars jsonb default '{}'::jsonb
)
returns table (subject text, body text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  if nullif(trim(p_template_key), '') is null then
    raise exception 'template_key_required';
  end if;

  return query
  select t.subject, t.body
  from public.resolve_email_template(
    trim(p_template_key),
    p_firm_id,
    coalesce(p_vars, '{}'::jsonb)
  ) as t
  where t.subject is not null;
end;
$$;

grant execute on function public.platform_preview_email_template(text, uuid, jsonb) to authenticated;
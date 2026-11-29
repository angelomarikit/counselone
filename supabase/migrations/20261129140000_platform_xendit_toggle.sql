-- Platform toggle: Xendit checkout for firm subscription (off until integration is live)

alter table public.platform_operator_settings
  add column if not exists xendit_checkout_enabled boolean not null default false;

comment on column public.platform_operator_settings.xendit_checkout_enabled is
  'When false, firms only see manual transfer payment; Xendit UI is hidden.';

create or replace function public.platform_get_operator_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.platform_operator_settings%rowtype;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;
  select * into v_row from public.platform_operator_settings order by updated_at desc limit 1;
  if not found then
    return jsonb_build_object(
      'billing_entity_name', 'CounselOne',
      'support_email', null,
      'default_due_days', 14,
      'invoice_footer_notes', null,
      'xendit_checkout_enabled', false
    );
  end if;
  return jsonb_build_object(
    'id', v_row.id,
    'billing_entity_name', v_row.billing_entity_name,
    'support_email', v_row.support_email,
    'default_due_days', v_row.default_due_days,
    'invoice_footer_notes', v_row.invoice_footer_notes,
    'xendit_checkout_enabled', v_row.xendit_checkout_enabled
  );
end;
$$;

drop function if exists public.platform_upsert_operator_settings(text, text, int, text);

create or replace function public.platform_upsert_operator_settings(
  p_billing_entity_name text,
  p_support_email text default null,
  p_default_due_days int default 14,
  p_invoice_footer_notes text default null,
  p_xendit_checkout_enabled boolean default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  select id into v_id from public.platform_operator_settings order by updated_at desc limit 1;

  if v_id is null then
    insert into public.platform_operator_settings (
      billing_entity_name, support_email, default_due_days, invoice_footer_notes,
      xendit_checkout_enabled, updated_by
    ) values (
      nullif(trim(p_billing_entity_name), ''),
      nullif(trim(p_support_email), ''),
      coalesce(p_default_due_days, 14),
      nullif(trim(p_invoice_footer_notes), ''),
      coalesce(p_xendit_checkout_enabled, false),
      auth.uid()
    );
  else
    update public.platform_operator_settings
    set
      billing_entity_name = coalesce(nullif(trim(p_billing_entity_name), ''), billing_entity_name),
      support_email = case when p_support_email is not null then nullif(trim(p_support_email), '') else support_email end,
      default_due_days = coalesce(p_default_due_days, default_due_days),
      invoice_footer_notes = case when p_invoice_footer_notes is not null then nullif(trim(p_invoice_footer_notes), '') else invoice_footer_notes end,
      xendit_checkout_enabled = coalesce(p_xendit_checkout_enabled, xendit_checkout_enabled),
      updated_by = auth.uid()
    where id = v_id;
  end if;
end;
$$;

create or replace function public.get_platform_subscription_checkout_options()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'xendit_checkout_enabled',
    coalesce(
      (
        select s.xendit_checkout_enabled
        from public.platform_operator_settings s
        order by s.updated_at desc
        limit 1
      ),
      false
    ),
    'manual_payments_enabled', true
  );
$$;

grant execute on function public.platform_upsert_operator_settings(text, text, int, text, boolean) to authenticated;
grant execute on function public.get_platform_subscription_checkout_options() to authenticated;
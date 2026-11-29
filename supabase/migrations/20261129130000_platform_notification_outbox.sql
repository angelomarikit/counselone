-- Platform admin: notification delivery outbox (billing reminders, trial, etc.)

create or replace function public.platform_list_notification_deliveries(
  p_status public.notification_delivery_status default null,
  p_limit int default 100
)
returns table (
  id uuid,
  firm_id uuid,
  firm_name text,
  kind public.notification_kind,
  channel public.notification_channel,
  status public.notification_delivery_status,
  recipient_email text,
  subject text,
  scheduled_for timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;

  return query
  select
    d.id,
    d.firm_id,
    f.name,
    d.kind,
    d.channel,
    d.status,
    d.recipient_email,
    d.subject,
    d.scheduled_for,
    d.created_at
  from public.notification_deliveries d
  left join public.firms f on f.id = d.firm_id
  where p_status is null or d.status = p_status
  order by d.created_at desc
  limit greatest(least(coalesce(p_limit, 100), 200), 1);
end;
$$;

grant execute on function public.platform_list_notification_deliveries(public.notification_delivery_status, int) to authenticated;
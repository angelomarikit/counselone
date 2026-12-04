-- Multiple contact persons per client/contact, selectable as invoice email recipients.

-- ---------------------------------------------------------------------------
-- contact_persons
-- ---------------------------------------------------------------------------
create table if not exists public.contact_persons (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  job_title text,
  receives_invoices boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contact_persons_contact_idx on public.contact_persons (contact_id);
create index if not exists contact_persons_firm_idx on public.contact_persons (firm_id);

drop trigger if exists contact_persons_set_updated_at on public.contact_persons;
create trigger contact_persons_set_updated_at
before update on public.contact_persons
for each row execute function public.set_updated_at();

alter table public.contact_persons enable row level security;

drop policy if exists contact_persons_select on public.contact_persons;
create policy contact_persons_select on public.contact_persons for select to authenticated
  using (public.has_active_firm_membership(firm_id));

drop policy if exists contact_persons_insert on public.contact_persons;
create policy contact_persons_insert on public.contact_persons for insert to authenticated
  with check (
    public.has_active_firm_membership(firm_id)
    and exists (select 1 from public.contacts c where c.id = contact_id and c.firm_id = firm_id)
  );

drop policy if exists contact_persons_update on public.contact_persons;
create policy contact_persons_update on public.contact_persons for update to authenticated
  using (public.has_active_firm_membership(firm_id))
  with check (
    public.has_active_firm_membership(firm_id)
    and exists (select 1 from public.contacts c where c.id = contact_id and c.firm_id = firm_id)
  );

drop policy if exists contact_persons_delete on public.contact_persons;
create policy contact_persons_delete on public.contact_persons for delete to authenticated
  using (public.has_active_firm_membership(firm_id));

grant select, insert, update, delete on public.contact_persons to authenticated;
grant all on public.contact_persons to service_role;

-- ---------------------------------------------------------------------------
-- Invoice email recipients: contacts + their contact persons
-- ---------------------------------------------------------------------------
drop function if exists public.list_invoice_email_recipients(uuid, uuid);

create or replace function public.list_invoice_email_recipients(p_firm_id uuid, p_invoice_id uuid)
returns table (
  recipient_id uuid,
  recipient_type text,
  contact_id uuid,
  display_name text,
  email text,
  parent_contact_name text,
  job_title text,
  is_primary boolean,
  party_role text,
  default_selected boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found then
    raise exception 'invoice_not_found';
  end if;

  return query
  with base_contacts as (
    select distinct on (c.id)
      c.id as bc_contact_id,
      c.display_name as bc_name,
      c.email as bc_email,
      (c.id = v_inv.client_contact_id) as bc_is_primary,
      case
        when c.id = v_inv.client_contact_id then 'client'
        else mp.party_role::text
      end as bc_party_role
    from public.contacts c
    left join public.matter_parties mp
      on mp.contact_id = c.id
     and mp.matter_id = v_inv.matter_id
     and mp.firm_id = p_firm_id
    where c.firm_id = p_firm_id
      and c.archived_at is null
      and (c.id = v_inv.client_contact_id or mp.contact_id is not null)
    order by c.id, (c.id = v_inv.client_contact_id) desc, mp.party_role
  ),
  recipients as (
    select
      b.bc_contact_id as r_id,
      'contact'::text as r_type,
      b.bc_contact_id as r_contact_id,
      b.bc_name as r_name,
      b.bc_email as r_email,
      null::text as r_parent,
      null::text as r_job,
      b.bc_is_primary as r_primary,
      b.bc_party_role as r_role,
      b.bc_is_primary as r_default,
      0 as r_sort
    from base_contacts b
    where b.bc_email is not null and btrim(b.bc_email) <> ''
    union all
    select
      cp.id,
      'contact_person'::text,
      cp.contact_id,
      cp.full_name,
      cp.email,
      b.bc_name,
      cp.job_title,
      false,
      b.bc_party_role,
      (b.bc_is_primary and cp.receives_invoices),
      1
    from public.contact_persons cp
    join base_contacts b on b.bc_contact_id = cp.contact_id
    where cp.firm_id = p_firm_id
      and cp.email is not null and btrim(cp.email) <> ''
  ),
  ranked as (
    select
      r.*,
      row_number() over (
        partition by lower(btrim(r.r_email))
        order by r.r_default desc, r.r_sort, r.r_name
      ) as rn
    from recipients r
  )
  select
    k.r_id,
    k.r_type,
    k.r_contact_id,
    k.r_name,
    k.r_email,
    k.r_parent,
    k.r_job,
    k.r_primary,
    k.r_role,
    k.r_default
  from ranked k
  where k.rn = 1
  order by k.r_default desc, k.r_sort, k.r_name;
end;
$$;

grant execute on function public.list_invoice_email_recipients(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Notify: recipient ids may be contact ids or contact_person ids
-- ---------------------------------------------------------------------------
create or replace function public.firm_notify_client_invoice_issued(
  p_firm_id uuid,
  p_invoice_id uuid,
  p_recipient_contact_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_settings public.firm_billing_notification_settings%rowtype;
  v_firm_name text;
  v_vars jsonb;
  v_subj text;
  v_body text;
  v_key text;
  v_email_id uuid;
  v_rec record;
  v_queued int := 0;
  v_skipped int := 0;
  v_matched int := 0;
  v_use_ids uuid[];
begin
  if not public.has_permission(p_firm_id, 'billing.issue') then
    raise exception 'missing_permission';
  end if;

  select * into v_inv from public.invoices where id = p_invoice_id and firm_id = p_firm_id;
  if not found then
    raise exception 'invoice_not_found';
  end if;

  select * into v_settings from public.firm_billing_notification_settings where firm_id = p_firm_id;
  if found and not coalesce(v_settings.auto_notify_on_issue, true) then
    return jsonb_build_object('skipped', true, 'reason', 'auto_notify_disabled');
  end if;

  select name into v_firm_name from public.firms where id = p_firm_id;

  v_key := format('client_issued:%s', p_invoice_id);

  perform public.queue_notification_delivery(
    p_firm_id,
    'client_invoice_issued',
    'in_app',
    null,
    format('Invoice issued — %s', coalesce(v_inv.invoice_number, 'Invoice')),
    format(
      'Invoice %s issued. Total %s %s, due %s.',
      coalesce(v_inv.invoice_number, v_inv.id::text),
      v_inv.currency,
      to_char(v_inv.total, 'FM999,999,990.00'),
      coalesce(v_inv.due_date::text, '—')
    ),
    'invoice',
    p_invoice_id,
    v_key || ':in_app',
    jsonb_build_object('invoice_number', v_inv.invoice_number, 'total', v_inv.total)
  );

  if p_recipient_contact_ids is not null and cardinality(p_recipient_contact_ids) > 0 then
    v_use_ids := p_recipient_contact_ids;
  else
    v_use_ids := null;
  end if;

  for v_rec in
    select r.recipient_id as id, r.email, r.display_name
    from public.list_invoice_email_recipients(p_firm_id, p_invoice_id) r
    where (v_use_ids is null and r.default_selected)
       or (v_use_ids is not null and r.recipient_id = any (v_use_ids))
  loop
    v_matched := v_matched + 1;
    v_vars := jsonb_build_object(
      'client_name', coalesce(v_rec.display_name, 'Client'),
      'invoice_number', coalesce(v_inv.invoice_number, ''),
      'firm_name', coalesce(v_firm_name, 'Firm'),
      'currency', v_inv.currency,
      'total', to_char(v_inv.total, 'FM999,999,990.00'),
      'due_date', coalesce(v_inv.due_date::text, '')
    );

    select t.subject, t.body into v_subj, v_body
    from public.resolve_email_template('client_invoice_issued', p_firm_id, v_vars) t;

    v_subj := coalesce(v_subj, format('Invoice %s from %s', coalesce(v_inv.invoice_number, ''), coalesce(v_firm_name, '')));
    v_body := coalesce(v_body, format(
      E'Dear %s,\n\nPlease find your invoice %s for %s %s, due %s.\n\n%s',
      coalesce(v_rec.display_name, 'Client'),
      coalesce(v_inv.invoice_number, ''),
      v_inv.currency,
      to_char(v_inv.total, 'FM999,999,990.00'),
      coalesce(v_inv.due_date::text, '—'),
      coalesce(v_firm_name, '')
    ));

    select public.queue_notification_delivery(
      p_firm_id,
      'client_invoice_issued',
      'email',
      v_rec.email,
      v_subj,
      v_body,
      'invoice',
      p_invoice_id,
      v_key || ':email:' || v_rec.id::text,
      jsonb_build_object('to', v_rec.email, 'recipient_id', v_rec.id, 'invoice_id', p_invoice_id)
    ) into v_email_id;

    if v_email_id is not null then
      v_queued := v_queued + 1;
    else
      v_skipped := v_skipped + 1;
    end if;
  end loop;

  if v_matched = 0 then
    return jsonb_build_object('skipped_email', true, 'reason', 'no_recipients');
  end if;

  return jsonb_build_object('queued_email_count', v_queued, 'skipped', v_skipped);
end;
$$;

grant execute on function public.firm_notify_client_invoice_issued(uuid, uuid, uuid[]) to authenticated;

-- Allow any active firm member (regardless of firm role) to create/view/edit
-- firm matters, matter parties/members, and firm contacts.

-- 1. Backfill core matter + contact permissions onto every non-platform role
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code <> 'platform_admin'
  and p.code in (
    'matter.read',
    'matter.create',
    'matter.edit',
    'contact.read',
    'contact.create',
    'contact.edit'
  )
on conflict do nothing;

-- 2. Matter access helper: any active firm member can read non-restricted matters
--    or restricted matters they created / are assigned to / can manage.
create or replace function public.user_can_access_matter(p_firm_id uuid, p_matter_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.matters m
    where m.id = p_matter_id
      and m.firm_id = p_firm_id
      and public.has_active_firm_membership(p_firm_id)
      and (
        not m.is_restricted
        or m.created_by = auth.uid()
        or public.has_permission(p_firm_id, 'matter.manage')
        or exists (
          select 1 from public.matter_members mm
          where mm.matter_id = m.id and mm.user_id = auth.uid()
        )
      )
  );
$$;

-- 3. Reference generator: any active firm member can generate a matter number
create or replace function public.next_matter_reference(p_firm_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year text;
  v_seq int;
begin
  if not public.has_active_firm_membership(p_firm_id) then
    raise exception 'Unauthorized';
  end if;
  v_year := to_char(current_date, 'YYYY');
  select count(*) + 1 into v_seq
  from public.matters
  where firm_id = p_firm_id
    and reference_number like 'M-' || v_year || '-%';
  return 'M-' || v_year || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

-- 4. Matters RLS: any active firm member can insert and update accessible matters
drop policy if exists matters_insert on public.matters;
create policy matters_insert on public.matters for insert to authenticated
  with check (public.has_active_firm_membership(firm_id));

drop policy if exists matters_update on public.matters;
create policy matters_update on public.matters for update to authenticated
  using (public.user_can_access_matter(firm_id, id));

-- 5. Matter parties & members insert: any active firm member for matters in their firm
drop policy if exists matter_parties_insert on public.matter_parties;
create policy matter_parties_insert on public.matter_parties for insert to authenticated
  with check (
    public.has_active_firm_membership(firm_id)
    and exists (select 1 from public.matters m where m.id = matter_id and m.firm_id = firm_id)
  );

drop policy if exists matter_members_insert on public.matter_members;
create policy matter_members_insert on public.matter_members for insert to authenticated
  with check (
    public.has_active_firm_membership(firm_id)
    and exists (select 1 from public.matters m where m.id = matter_id and m.firm_id = firm_id)
  );

-- 6. Contacts RLS: any active firm member can read, create, and edit firm contacts
drop policy if exists contacts_select on public.contacts;
create policy contacts_select on public.contacts for select to authenticated
  using (public.has_active_firm_membership(firm_id));

drop policy if exists contacts_insert on public.contacts;
create policy contacts_insert on public.contacts for insert to authenticated
  with check (public.has_active_firm_membership(firm_id));

drop policy if exists contacts_update on public.contacts;
create policy contacts_update on public.contacts for update to authenticated
  using (public.has_active_firm_membership(firm_id));

-- CounselOne — Matter (case) intake fields for create workflow

create type public.matter_category as enum ('litigation', 'non_litigation');
create type public.matter_client_role as enum ('unknown', 'respondent', 'petitioner');

alter table public.matters
  add column if not exists matter_category public.matter_category not null default 'litigation',
  add column if not exists client_role public.matter_client_role not null default 'unknown',
  add column if not exists case_type text,
  add column if not exists court_type text,
  add column if not exists court_city text,
  add column if not exists court_province text;
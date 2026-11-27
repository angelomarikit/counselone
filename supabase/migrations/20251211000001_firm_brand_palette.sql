-- Firm workspace branding — curated color palette + existing logo_url

alter table public.firms
  add column if not exists brand_palette_id text not null default 'counselone';

alter table public.firms
  add constraint firms_brand_palette_id_check
  check (brand_palette_id ~ '^[a-z0-9_]+$' and char_length(brand_palette_id) <= 40);

comment on column public.firms.brand_palette_id is 'Key into app-defined firm brand palettes (CounselOne default: counselone)';
-- Run in Supabase SQL editor (same project as the deployed app).

-- 1) Column required for client standard rate
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'contacts'
  AND column_name IN ('default_hourly_rate', 'billing_currency');

-- 2) RPCs for draft billing
SELECT routine_name
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN ('get_matter_client_billing_defaults', 'resolve_billing_rate');

-- 3) Sample contact (adjust name)
SELECT id, display_name, is_client, default_hourly_rate, billing_currency
FROM public.contacts
WHERE archived_at IS NULL
ORDER BY updated_at DESC
LIMIT 10;

-- 4) Matter client link (adjust reference)
SELECT m.id, m.reference_number, m.client_contact_id, m.billing_currency, c.display_name, c.default_hourly_rate
FROM public.matters m
LEFT JOIN public.contacts c ON c.id = m.client_contact_id
WHERE m.archived_at IS NULL
ORDER BY m.created_at DESC
LIMIT 10;

-- 5) Acceptance scenario (therese + M-2026-0003)
SELECT id, display_name, is_client, default_hourly_rate, billing_currency
FROM public.contacts
WHERE display_name ILIKE '%therese%' AND archived_at IS NULL;

SELECT m.reference_number, m.client_contact_id, m.billing_currency
FROM public.matters m
WHERE m.reference_number = 'M-2026-0003';

SELECT * FROM public.get_matter_client_billing_defaults(
  (SELECT firm_id FROM public.matters WHERE reference_number = 'M-2026-0003' LIMIT 1),
  (SELECT id FROM public.matters WHERE reference_number = 'M-2026-0003' LIMIT 1)
);
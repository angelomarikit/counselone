-- Must be separate from data/RPC changes (PG: new enum labels need commit before use).

alter type public.invoice_status add value if not exists 'pending' after 'draft';
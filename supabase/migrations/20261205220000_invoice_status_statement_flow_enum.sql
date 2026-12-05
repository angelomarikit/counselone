alter type public.invoice_status add value if not exists 'pending_payment' after 'pending';
alter type public.invoice_status add value if not exists 'statement_paid' after 'pending_payment';
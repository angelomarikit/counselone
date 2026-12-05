-- Billing statement client emails use notification_kind `client_billing_statement_issued`.
alter type public.notification_kind add value if not exists 'client_billing_statement_issued';
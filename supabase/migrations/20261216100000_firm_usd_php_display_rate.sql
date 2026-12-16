-- Optional USD→PHP multiplier for showing PHP equivalents beside USD billing amounts (display only).

alter table public.firms
  add column if not exists usd_to_php_display_rate numeric(18, 6)
    check (usd_to_php_display_rate is null or usd_to_php_display_rate > 0);

comment on column public.firms.usd_to_php_display_rate is
  'Multiply USD amounts by this rate to show an indicative PHP equivalent in billing UI (not used for ledger posting).';
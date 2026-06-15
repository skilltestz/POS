-- ============================================================================
-- Security migration 03 — RLS: financial / transactional / job-order tables
-- Strategy: SELECT open to authenticated (reports/67 client files keep working);
-- WRITES restricted. Two groups:
--   GROUP 1 (service-role only): no authenticated write policy → client writes
--     denied; the API admin (service-role) client bypasses RLS and still writes.
--     PRECONDITION: API direct writes were moved to the admin client
--     (approvals/confirm, approvals/reject, approvals/edit-date, auth/log-login,
--      admin/users insert+update+change-logs).
--   GROUP 2 (job_order*): written by the job-orders API via the SSR user client →
--     gate write with app_has('frontend_job_order').
-- Requires 00_helpers.sql.
-- ============================================================================

do $$
declare r record; t text;
  deny_tables text[] := array[
    'transactions','transaction_items','transaction_payments','transaction_branches',
    'transaction_consult','transaction_item_staff','transaction_date_edit_logs',
    'deposit_wallets','deposit_transactions','service_balance','invoices','receipts',
    'contracts','contract_sellers','contract_branches','contract_items','contract_item_details',
    'discount_approvals','users','commission_rates','commission_settings'
  ];
  jo_tables text[] := array[
    'job_orders','job_order_items','job_order_doctors','job_order_therapists',
    'job_order_item_tasks','job_order_commissions'
  ];
begin
  -- GROUP 1: read open, no write policy (service_role bypasses)
  foreach t in array deny_tables loop
    for r in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', r.policyname, t); end loop;
    execute format(
      'create policy %I on public.%I for select to authenticated using (true)',
      t||'_read', t);
  end loop;

  -- GROUP 2: read open + write gated by frontend_job_order
  foreach t in array jo_tables loop
    for r in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', r.policyname, t); end loop;
    execute format(
      'create policy %I on public.%I for select to authenticated using (true)',
      t||'_read', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.app_has(''frontend_job_order'')) with check (public.app_has(''frontend_job_order''))',
      t||'_write', t);
  end loop;
end $$;

-- ROLLBACK: drop *_read / *_write policies above and recreate per table a
--   permissive "for all to authenticated using (true) with check (true)".

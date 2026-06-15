-- ============================================================================
-- Security migration 05 — close the last always-true write policies
--   sequences        : written only by next_doc_no/next_sequence (SECURITY
--                       DEFINER, bypass RLS) → client read-only
--   user_login_logs  : written only by API (admin client) → client read-only
--                       (also closes audit-tampering, advisor item 1d)
--   payment_methods  : master data → write gated by backend_pos_settings
--   user_discount_tiers : write gated by backend_sales_staff
-- Requires 00_helpers.sql.
-- ============================================================================

do $$
declare p record; t text;
begin
  foreach t in array array['sequences','user_login_logs'] loop
    for p in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', p.policyname, t); end loop;
    execute format('create policy %I on public.%I for select to authenticated using (true)', t||'_read', t);
  end loop;

  for p in select policyname from pg_policies where schemaname='public' and tablename='payment_methods'
  loop execute format('drop policy %I on public.payment_methods', p.policyname); end loop;
  create policy payment_methods_read  on public.payment_methods for select to authenticated using (true);
  create policy payment_methods_write on public.payment_methods for all to authenticated
    using (public.app_has('backend_pos_settings')) with check (public.app_has('backend_pos_settings'));

  for p in select policyname from pg_policies where schemaname='public' and tablename='user_discount_tiers'
  loop execute format('drop policy %I on public.user_discount_tiers', p.policyname); end loop;
  create policy user_discount_tiers_read  on public.user_discount_tiers for select to authenticated using (true);
  create policy user_discount_tiers_write on public.user_discount_tiers for all to authenticated
    using (public.app_has('backend_sales_staff')) with check (public.app_has('backend_sales_staff'));
end $$;

-- ROLLBACK: drop the policies above and recreate "authenticated_all" ALL using(true).

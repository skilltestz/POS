-- ============================================================================
-- Security migration 04 — RLS: config/master (D) + customer/PII (E)
-- SELECT open to authenticated; WRITE gated by the backend/frontend permission
-- that matches the page(s) which write each table (verified via code grep).
-- OR-lists where a table is written from more than one surface (e.g. skus from
-- both the SKU pages and the Import pages; members from member-create, customer-
-- edit, and import/hn). Requires 00_helpers.sql.
-- ============================================================================

-- multi-feature helper (single query, null-safe via app_is_super)
create or replace function public.app_has_any(p_features text[])
returns boolean language sql stable security definer set search_path = public as $$
  select public.app_is_super() or exists (
    select 1 from public.user_permissions
    where user_id = auth.uid() and feature = any(p_features) and granted = true
  );
$$;
revoke execute on function public.app_has_any(text[]) from public, anon;
grant  execute on function public.app_has_any(text[]) to authenticated, service_role;

do $$
declare
  r record; t text; expr text;
begin
  -- group → (tables, write-expr). Read is always `using(true)`.
  for r in
    select * from (values
      -- ===== Batch D: config / master =====
      (array['skus','sku_categories','sku_groups','sku_types','sku_units','sku_service_tasks','service_tasks','service_task_groups'],
       'public.app_has_any(array[''backend_sku_service'',''backend_sku_product'',''backend_sku_amount'',''backend_import_service'',''backend_import_product'',''backend_import_amount''])'),
      (array['bundles','bundle_items','bundle_types','bundle_groups','bundle_categories'],
       'public.app_has(''backend_bundle'')'),
      (array['clinic_staff','doctor_groups','doctor_group_category_rates','agencies'],
       'public.app_has(''backend_sales_staff'')'),
      (array['payment_channels','payment_channel_sub_types','complimentary_types','dropdown_configs','receipt_settings'],
       'public.app_has(''backend_pos_settings'')'),
      (array['branches'],
       'public.app_has(''backend_branches'')'),
      (array['dashboards'],
       'public.app_has(''backend_sales_staff'')'),
      -- ===== Batch E: customer / PII =====
      (array['members'],
       'public.app_has_any(array[''frontend_create_member'',''frontend_customers_edit'',''backend_import_hn''])'),
      (array['customer_edit_logs'],
       'public.app_has(''frontend_customers_edit'')'),
      (array['member_storage_albums','member_storage_files'],
       'public.app_has(''frontend_customers_storage'')'),
      (array['opd_visits','opd_visit_notes','opd_records','opd_visit_transactions','opd_visit_invoices','opd_visit_purposes','opd_visit_job_orders'],
       'public.app_has(''frontend_opd'')')
    ) as g(tables, wexpr)
  loop
    expr := r.wexpr;
    foreach t in array r.tables loop
      declare p record;
      begin
        for p in select policyname from pg_policies where schemaname='public' and tablename=t
        loop execute format('drop policy %I on public.%I', p.policyname, t); end loop;
      end;
      execute format('create policy %I on public.%I for select to authenticated using (true)', t||'_read', t);
      execute format('create policy %I on public.%I for all to authenticated using (%s) with check (%s)', t||'_write', t, expr, expr);
    end loop;
  end loop;
end $$;

-- ROLLBACK: drop *_read/*_write on the tables above and recreate a permissive
--   "for all to authenticated using (true) with check (true)" per table.

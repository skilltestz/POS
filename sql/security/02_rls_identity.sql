-- ============================================================================
-- Security migration 02 — RLS: identity / authorization tables
-- Strategy: keep SELECT open to authenticated (reads must not break the 67
-- client files / reports); restrict WRITES to the correct backend permission
-- via app_has(). Requires 00_helpers.sql.
--
-- PRECONDITION (code): /api/admin/users POST must insert the bootstrap
-- user_permissions row via the ADMIN (service-role) client, not the SSR user
-- client — otherwise a sales-staff admin without backend_users can't create
-- users. (service_role bypasses RLS.)
-- ============================================================================

-- helper: drop every existing policy on a table (so we don't need their names)
do $$
declare r record; t text;
begin
  foreach t in array array[
    'user_permissions','roles','role_dashboards',
    'user_dashboard_overrides','user_dashboard_layouts','user_change_logs'
  ]
  loop
    for r in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', r.policyname, t); end loop;
  end loop;
end $$;

-- user_permissions: read open; write only with backend_users (kills priv-esc)
create policy up_read  on public.user_permissions for select to authenticated using (true);
create policy up_write on public.user_permissions for all to authenticated
  using (public.app_has('backend_users')) with check (public.app_has('backend_users'));

-- roles / role_dashboards: managed from sales-staff/userrole page (authenticated)
create policy roles_read  on public.roles for select to authenticated using (true);
create policy roles_write on public.roles for all to authenticated
  using (public.app_has('backend_sales_staff')) with check (public.app_has('backend_sales_staff'));

create policy rd_read  on public.role_dashboards for select to authenticated using (true);
create policy rd_write on public.role_dashboards for all to authenticated
  using (public.app_has('backend_sales_staff')) with check (public.app_has('backend_sales_staff'));

-- user_dashboard_* : written only by /api/admin/dashboard-config (service_role).
-- Read open; no authenticated write policy => client writes denied, API still works.
create policy udo_read on public.user_dashboard_overrides for select to authenticated using (true);
create policy udl_read on public.user_dashboard_layouts  for select to authenticated using (true);

-- audit log: read open; no authenticated write (written via admin in API)
create policy ucl_read on public.user_change_logs for select to authenticated using (true);

-- NOTE: public.users intentionally NOT locked here — /api/auth/log-login still
-- writes users.last_login_at via the SSR user client. Lock users in migration
-- 03 AFTER log-login is switched to the admin client.

-- ROLLBACK: drop the policies above and recreate a permissive
--   "for all to authenticated using (true) with check (true)" per table.

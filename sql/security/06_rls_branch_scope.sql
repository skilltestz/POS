-- ============================================================================
-- Security migration 06 — Batch F: branch-scoped SELECT (item 1c)
-- Cross-branch read allowed for: super admin (zero-perm), backoffice report,
-- special report, customer management/convert/void (cross-branch by design).
-- Everyone else: own branch only (default_branch_id). Matches the product rule
-- (General Report / Approval = own branch; Backoffice / Special = cross-branch).
--
-- Only WRITE-locked tables that carry a branch are scoped. members is LEFT OPEN
-- on purpose — POS member-picker and convert need cross-branch member lookup.
-- Replaces the `*_read using(true)` policies from migrations 03/04; *_write
-- policies are untouched.
-- ============================================================================

create or replace function public.app_can_see_branch(b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.app_is_super()
      or public.app_has_any(array[
           'backend_report_backoffice','backend_report_special',
           'backend_customer_management','backend_customer_convert',
           'backend_customer_void'
         ])
      or b = public.app_branch();
$$;
revoke execute on function public.app_can_see_branch(uuid) from public, anon;
grant  execute on function public.app_can_see_branch(uuid) to authenticated, service_role;

do $$
declare t text;
begin
  -- (1) tables with a direct branch_id
  foreach t in array array['transactions','transaction_branches','contracts','job_orders','opd_visits'] loop
    execute format('drop policy if exists %I on public.%I', t||'_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.app_can_see_branch(branch_id))', t||'_read', t);
  end loop;

  -- (2) children scoped via parent transaction
  foreach t in array array['transaction_items','transaction_payments','transaction_consult'] loop
    execute format('drop policy if exists %I on public.%I', t||'_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (exists (select 1 from public.transactions p where p.id = transaction_id and public.app_can_see_branch(p.branch_id)))', t||'_read', t);
  end loop;

  -- (3) children scoped via parent job_order
  foreach t in array array['job_order_items','job_order_doctors','job_order_therapists','job_order_item_tasks','job_order_commissions'] loop
    execute format('drop policy if exists %I on public.%I', t||'_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (exists (select 1 from public.job_orders p where p.id = job_order_id and public.app_can_see_branch(p.branch_id)))', t||'_read', t);
  end loop;

  -- (4) children scoped via parent opd_visit
  foreach t in array array['opd_records','opd_visit_invoices','opd_visit_notes','opd_visit_job_orders','opd_visit_transactions'] loop
    execute format('drop policy if exists %I on public.%I', t||'_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (exists (select 1 from public.opd_visits p where p.id = opd_visit_id and public.app_can_see_branch(p.branch_id)))', t||'_read', t);
  end loop;
end $$;

-- ROLLBACK: drop the *_read policies above and recreate
--   "for select to authenticated using (true)" per table;
--   drop function public.app_can_see_branch(uuid);

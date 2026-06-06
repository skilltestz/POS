-- ============================================================
-- RESET TEST DATA — Clinic CRM Dev/Staging
-- ============================================================
-- Clears all transaction, OPD, Job Order, wallet, and service
-- balance data for a clean testing cycle.
--
-- SAFE TO RE-RUN: uses TRUNCATE ... CASCADE
-- PRESERVES: members, skus, clinic_staff, branches, bundles,
--            payment_channels, users, permissions, contracts,
--            invoices, receipts
--
-- USE CASE: Reset before each POS → approval → OPD → Job Order
--           logic test cycle.
-- ============================================================

-- Job Order (children first)
TRUNCATE TABLE
  job_order_commissions,
  job_order_doctors,
  job_order_item_tasks,
  job_order_therapists,
  job_order_items,
  job_orders
CASCADE;

-- OPD
TRUNCATE TABLE
  opd_visit_invoices,
  opd_visit_job_orders,
  opd_visit_notes,
  opd_visit_purposes,
  opd_visit_transactions,
  opd_visits,
  opd_records
CASCADE;

-- Transaction (children before parent)
TRUNCATE TABLE
  transaction_date_edit_logs,
  transaction_item_staff,
  transaction_branches,
  transaction_consult,
  transaction_payments,
  transaction_items,
  transactions
CASCADE;

-- Wallet & service balance
TRUNCATE TABLE
  deposit_transactions,
  deposit_wallets,
  service_balance
CASCADE;

-- Reset document number sequences (IV, RE, PI, CC, CP, CU prefix counters)
DELETE FROM sequences;

-- ============================================================
-- Done. All test data cleared. Members/SKUs/Staff preserved.
-- ============================================================

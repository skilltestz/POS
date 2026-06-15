-- ============================================================================
-- Security migration 01 — lock RPC EXECUTE grants (fixes advisor item 2)
-- Root cause: every function had ACL `=X/postgres` (PUBLIC has EXECUTE),
-- so the `anon` role could call financial RPCs via /rest/v1/rpc/ with no login.
-- Fix: REVOKE from PUBLIC, then GRANT narrowly per real caller.
--
-- Caller analysis (verified in code):
--   service_role only  → called from API routes via the admin (service-role) client
--   authenticated      → called from client/server with the SSR anon-key (user) client
--   nobody (triggers/legacy/utility) → revoke from all, leave to owner only
-- ============================================================================

-- ---- Trigger / utility functions: nobody calls these directly via RPC --------
revoke execute on function public.cascade_unlink_opd_on_tx_cancel()        from public, anon, authenticated;
revoke execute on function public.guard_transactions_financial()           from public, anon, authenticated;
revoke execute on function public.guard_transaction_items_financial()      from public, anon, authenticated;
revoke execute on function public.update_updated_at()                      from public, anon, authenticated;
revoke execute on function public.rls_auto_enable()                        from public, anon, authenticated;

-- ---- Legacy numbering fns (unused in current code) --------------------------
revoke execute on function public.create_pos_transaction(jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.generate_contract_no()                   from public, anon, authenticated;
revoke execute on function public.generate_invoice_no()                    from public, anon, authenticated;
revoke execute on function public.generate_job_order_no()                  from public, anon, authenticated;
revoke execute on function public.generate_receipt_no()                    from public, anon, authenticated;

-- ---- Financial RPCs: SERVICE ROLE ONLY (API admin client) -------------------
-- pos/save, customer/void, customer/convert, approvals/confirm all use the
-- admin (service-role) client → revoking authenticated/anon does NOT break them.
revoke execute on function public.rpc_pos_save(text, text, boolean, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant  execute on function public.rpc_pos_save(text, text, boolean, jsonb, jsonb, jsonb, jsonb, jsonb) to service_role;

revoke execute on function public.rpc_populate_service_balance(uuid, uuid) from public, anon, authenticated;
grant  execute on function public.rpc_populate_service_balance(uuid, uuid) to service_role;

revoke execute on function public.rpc_void_transaction(uuid, uuid, text, text) from public, anon, authenticated;
grant  execute on function public.rpc_void_transaction(uuid, uuid, text, text) to service_role;

revoke execute on function public.rpc_convert_transaction(uuid, uuid, text, text) from public, anon, authenticated;
grant  execute on function public.rpc_convert_transaction(uuid, uuid, text, text) to service_role;

-- wallet RPCs have two overloads each — lock both
revoke execute on function public.rpc_wallet_topup(uuid, uuid, numeric)        from public, anon, authenticated;
revoke execute on function public.rpc_wallet_topup(uuid, uuid, numeric, text)  from public, anon, authenticated;
grant  execute on function public.rpc_wallet_topup(uuid, uuid, numeric)        to service_role;
grant  execute on function public.rpc_wallet_topup(uuid, uuid, numeric, text)  to service_role;

revoke execute on function public.rpc_wallet_deduct(uuid, uuid, numeric)       from public, anon, authenticated;
revoke execute on function public.rpc_wallet_deduct(uuid, uuid, numeric, text) from public, anon, authenticated;
grant  execute on function public.rpc_wallet_deduct(uuid, uuid, numeric)       to service_role;
grant  execute on function public.rpc_wallet_deduct(uuid, uuid, numeric, text) to service_role;

-- ---- Numbering / quota RPCs still called by the authenticated client ---------
-- next_doc_no  : job-orders API (server, SSR user client)
-- next_sequence: frontend/opd/page.tsx (client)
-- rpc_service_balance_lock / _qty_update : job-orders API (server, SSR user client)
-- Keep authenticated; drop anon (these are never called pre-login).
revoke execute on function public.next_doc_no(text, text, text)                from public, anon;
grant  execute on function public.next_doc_no(text, text, text)                to authenticated, service_role;

revoke execute on function public.next_sequence(text)                          from public, anon;
grant  execute on function public.next_sequence(text)                          to authenticated, service_role;

revoke execute on function public.rpc_service_balance_lock(uuid, integer)       from public, anon;
grant  execute on function public.rpc_service_balance_lock(uuid, integer)       to authenticated, service_role;

revoke execute on function public.rpc_service_balance_qty_update(uuid, integer, integer) from public, anon;
grant  execute on function public.rpc_service_balance_qty_update(uuid, integer, integer) to authenticated, service_role;

-- ROLLBACK (restore open access):
--   grant execute on all functions in schema public to public;

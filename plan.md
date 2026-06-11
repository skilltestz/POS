# Plan — Clinic-CRM: Completed

## ✅ Session Deliverables

### Phase 0: Shared Report Infrastructure
- `report-utils.ts` → `useTableSort` hook (generic sorting)
- `ReportShell.tsx` → `SortableTh` component + `filters` slot

### Phase 1: Sale-Counselor Report
- Filter CC contracts only (exclude CP complimentary)
- Sortable columns with chevron indicators
- Staff dropdown filter (AND logic)

### Phase 2: Complimentary Report
- New page `/backend/reports/backoffice/complimentary`
- Nav entry in Backoffice Report group
- Filter CP contracts + 3 dropdown filters (approver, keyed-by, comp-type)
- Row granularity = per transaction_item

### Database (P0 POS Atomicity)
- `idempotency_keys` table (idempotency guard + TTL)
- `uq_service_balance_tx_sku_bundle` unique index (duplicate prevention)
- `rpc_pos_save()` — atomic 6-table insert + sequence generation
- `rpc_populate_service_balance()` — ON CONFLICT DO NOTHING (idempotent)

### API & Frontend
- `/api/pos/save` route (auth + admin RPC call)
- POS `handleConfirm` → single atomic fetch (no 6 scattered inserts)
- Approvals `service_balance` loop → `rpc_populate_service_balance` RPC
- Approvals page: Refresh button (manual data refresh)

---

## 📌 Pending Actions

### RISK-5: Permission `frontend_customers_storage`
**Status:** Choose **A (manual)**
- Go to Backend > Manage Users
- Tick `frontend_customers_storage` per user
- No bulk SQL needed

### Future Backlog (P3+)
| Feature | Status | Note |
|---|---|---|
| Real-time subscriptions | 📋 Backlog | Supabase `.on('*')` for transaction/wallet push. **Alert if requested.** |
| Optimistic lock (approval) | 📋 Backlog | `updated_at` version check. Low priority (workflow safe as-is). |
| TypeScript types sync | 📋 Optional | Run `generate_typescript_types` if needed. |

---

## ✨ Ready to Deploy
Build ✅ | Tests: manual verification in browser | Monitoring: checklist in code comments

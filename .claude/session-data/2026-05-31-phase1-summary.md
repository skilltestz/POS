# Session Summary — 2026-05-31 (Phase 1 Frontend Fixes)

**Branch:** `fix/frontend-bugs-phase1` (uncommitted)
**Scope:** Frontend bug fixes from manual testing feedback

---

## Bugs Fixed

| # | Bug | Root Cause | Fix |
|---|---|---|---|
| 1 | OPD เปิดซ้ำ 2 รายการ เมื่อเข้าจาก `customers?member_id=` | React StrictMode dev → effect run 2× → race insert | `autoTriggeredRef` guard in `opd/page.tsx:742` |
| 2 | JO หลายแพทย์ แสดงแค่ Doctor_1 | `job_order_doctors` RLS=on, **0 policies** → INSERT blocked silent | (a) Migration: `authenticated_all` policy. (b) API `job-orders/route.ts` adds error checks on items/doctors/therapists inserts |
| 3 | Commission default = "รายคน (ตามอัตรา)" + lock เมื่อ 1 คน | Hard-coded `therapistIds.length <= 1 ? 'per_person' : 'equal'` | Default `'equal'` always; removed auto-lock UI in `CommissionModal.tsx` |
| 4 | DOB validate แค่ปี > 2100 | Single shallow check in `members/new/page.tsx:362` | Added `validateDOB()` — day/month/year + days-per-month (leap year aware) + range 1926-2050 |
| 5 | POS Fail → tx orphan ส่งไป approval | Sequential inserts; partial failure left `pending_approval` rows | RPC `create_pos_transaction` (atomic SQL transaction) + loading overlay popup in `pos/page.tsx` |
| A | JOCard pending list ไม่โชว์ Doctor_2 | Used legacy `jo.doctor_id` (single) | Map from `jo.job_order_doctors` junction; fallback `doctor_id` for legacy JOs |
| B | Confirm JO ปิดไม่ได้ (silent fail) | `doctor_group_category_rates.df_unit='pct'` ↯ constraint `task_unit ∈ {'baht','percent'}` | (a) Normalize `'pct'→'percent'` in `[id]/route.ts` PATCH. (b) Frontend `handleConfirm` alerts error on `!res.ok` |

---

## DB Migrations Applied (Supabase `zyvcxjtdzunswefdzfvh`)

1. `add_job_order_doctors_rls_policy` — RLS policy for `job_order_doctors`
2. `create_pos_transaction_rpc` — Atomic POS transaction function (security invoker, granted to authenticated)

---

## Files Changed

```
app/(frontend)/frontend/opd/page.tsx              (+ autoTriggeredRef)
app/(frontend)/frontend/job-orders/page.tsx       (JOCard multi-doctor, handleConfirm alert)
app/(frontend)/frontend/job-orders/CommissionModal.tsx  (default equal, unlock single therapist)
app/(frontend)/frontend/members/new/page.tsx      (validateDOB)
app/(frontend)/frontend/pos/page.tsx              (RPC atomic + saving overlay)
app/api/job-orders/route.ts                       (error checks on inserts)
app/api/job-orders/[id]/route.ts                  (normalize df_unit pct→percent)
```

---

## Current Architecture State

### POS Save Flow (Bug 5 result)
```
handleConfirm → build full payload (transaction + items[].staff + branches + consult + payments)
             → sb.rpc('create_pos_transaction', {...})
             → atomic insert OR full rollback
             → no orphan in approvals queue
```
- Verified with synthetic payload: ROLLBACK_OK leaves 0 leftover rows
- Loading overlay shows "กำลังบันทึกการขาย..." during save

### JO Multi-Doctor (Bug 2 + A + B)
```
POST /api/job-orders  → insert job_orders (primary doctor_id) + job_order_doctors junction + therapists
GET  /api/job-orders  → returns job_order_doctors junction
PATCH .../[id] confirm → builds doctor_entries from junction (fallback doctor_id legacy)
                       → normalizes df_unit pct→percent
                       → inserts job_order_item_tasks (NxM rows)
                       → status='finish'
```

### Schema Notes (discovered)
- `doctor_groups.df_unit` uses `'pct'`/`'baht'`
- `doctor_group_category_rates.df_unit` uses `'pct'`/`'baht'`
- `service_tasks.unit` uses `'baht'` only (so far)
- `job_order_item_tasks.task_unit` constraint = `'baht'|'percent'` ← **mismatch with above; only normalized in JO confirm path**
- `transactions.status` = `'pending_approval'|'confirmed'|'cancelled'`
- `transaction_item_staff.staff_id` is always NULL; seller link is `staff_name = users.username`

---

## Not Yet Done

### Immediate (before commit)
- [ ] Browser test: confirm JO end-to-end after Bug B fix → verify no more constraint error
- [ ] Browser test: POS fail path (kill network mid-save) → verify no orphan in approvals
- [ ] `git commit` Phase 1 with conventional message

### Phase 2 — Backend Reports (planned, not started)
- **B1:** `reports/general/sales/page.tsx`
  - Add "มูลค่าที่ฉันได้รับ" column (SUM `transaction_item_staff.amount_thb` where `staff_name=myUsername`)
  - Keep total_amount column for reference
  - Filter `status='confirmed'`, payment channels ∈ {cash,credit,transfer}
  - For mixed pay: prorate by (qualifying_payment / total_payment)
  - Rows = tx where current user has share (NOT `created_by=userId`)
  - Fix `StatusBadge` map → `confirmed/pending_approval/cancelled`
- **B2:** `reports/general/daily/page.tsx`
  - Filter `status='confirmed'`, payment ∈ {cash,credit,transfer}
  - net_amount = SUM qualifying payment lines only
  - Fix status counts (currently nonexistent `'approved'/'pending'`)
  - Target: 31/5/2026 BKK < ฿90,625.50
- **B3:** Void/Convert future-proof — design-only
  - Void → `cancelled` → auto-excluded by `confirmed` filter ✓
  - Convert→Wallet feature was deleted (commit 88641b2); skip until rebuilt

### Tech Debt / Pre-existing
- TypeScript errors in unrelated files (`user_dashboard_layouts`, `roles`, `branchAllocData` missing) — `next.config.ts` has `ignoreBuildErrors: true`; types out of sync with DB
- Generated DB types missing tables: `job_order_doctors`, `roles`, `user_dashboard_layouts` → regen recommended later
- `df_unit` mismatch (`pct` vs `percent`) only patched at JO confirm path; if other code paths insert into `job_order_item_tasks` they need same normalization (consider DB-level CHECK update or trigger normalization)

---

## Session Cost Note
Final session cost: **~$112** (cost-critical threshold hit twice). Next session: load this summary, skip re-exploration.

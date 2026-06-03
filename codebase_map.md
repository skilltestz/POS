# Clinic-CRM — Detailed Codebase Map
Updated: 2026-06-02 (rev 6)

---

## Root Files

### `middleware.ts`
Runs on every request. Refreshes the Supabase session cookie so SSR pages always have a valid auth context.

### `lib/supabase-browser.ts`
Creates a browser-side Supabase client using `createBrowserClient` from `@supabase/ssr`.  
Used by all `'use client'` components and pages.

### `lib/supabase-server.ts`
Creates a server-side Supabase client using `createServerClient` + Next.js cookies.  
Used by Server Components and API routes.

### `lib/supabase.ts`
Thin re-export of `createClient` from `supabase-browser`. Kept for backward compat.

### `lib/permissions.ts`
Single source of truth for the permission system.

| Export | Type | Description |
|--------|------|-------------|
| `BACKEND_FEATURES` | const object | Feature keys for backend routes |
| `FRONTEND_FEATURES` | const object | Feature keys for frontend routes |
| `AnyFeature` | union type | `BackendFeature \| FrontendFeature` |
| `ALL_FEATURES` | array | All feature keys combined |
| `FEATURE_LABELS` | Record | Thai display labels per feature |
| `FEATURE_CHILDREN` | Record | Parent → child permission cascading |
| `FEATURE_PARENT` | Record | Reverse map of FEATURE_CHILDREN (child → parent) |
| `FEATURE_GROUPS` | array | Groups for permissions UI (section: backend/frontend) |
| `loadUserPermissions()` | async fn | Loads from `user_permissions`; 0 rows = super-admin |
| `can()` | fn | Checks `Set<AnyFeature>` for a given feature |
| `canAccessBackend()` | fn | Returns true if user has any `BACKEND_FEATURES` key |

**Super-admin rule:** user with zero rows in `user_permissions` receives all features automatically.  
**Bidirectional cascade:** checking a child auto-checks all ancestors; unchecking a child with no checked siblings auto-unchecks parent up the tree.

### `lib/branch-context.tsx`
React context + provider for the currently selected branch.

| Export | Description |
|--------|-------------|
| `BranchProvider` | Wraps layout; loads branches from DB, restores selection from localStorage |
| `useBranch()` | Hook: `{ branches, selectedBranchId, selectedBranch, setSelectedBranchId }` |

Selection priority: localStorage → user's `default_branch_id` → first branch.

### `lib/sku-helpers.ts`
Utility functions for SKU display. No DB calls.

| Export | Description |
|--------|-------------|
| `formatPrice` | Format numeric price Thai locale |
| `KIND_TITLES` | `{ service, product, deposit }` display names |
| `KIND_DB` | Maps kind param → `sku_kind` DB value |
| `KIND_LABEL` | Display labels per kind |
| `isValidKind()` | Guard for `[kind]` dynamic route param |
| `SkuKind` | `'service' \| 'product' \| 'deposit'` |

### `types/database.ts`
Supabase-generated types (~2000 lines). Source of truth for all table shapes.  
Use `Tables<'table_name'>` for row types, `Insert<'table_name'>` for insert shapes.

### `types/index.ts`
Legacy domain types (`User`, `Patient`, `Appointment`). Predates the generated types.

---

## `app/(auth)` — Authentication

### `app/(auth)/layout.tsx`
Centered card wrapper. No auth logic — just layout.

### `app/(auth)/login/page.tsx`
- Email + password form
- On success: calls `POST /api/auth/log-login`, then redirects to `/select-portal`
- DB: `user_login_logs`(w), `users`(w last_login_at)

### `app/(auth)/select-portal/page.tsx`
- Shows Frontend / Backend buttons
- Uses `canAccessBackend(perms)` — grants access if user has any backend feature
- DB: `user_permissions`(r)

---

## `app/(backend)` — Backend Admin

### `app/(backend)/layout.tsx`
- Sidebar navigation with all backend routes
- Guards with `canAccessBackend()` — redirects to `/frontend` if no backend feature
- Wraps children in `BranchProvider`
- DB: `users`(r), `user_permissions`(r)

### `app/(backend)/backend/approvals/page.tsx`
Lists transactions by status tab: รออนุมัติ / อนุมัติแล้ว / ปฏิเสธ.
- **อนุมัติแล้ว**: date range on `approved_at`, default today BKK
- **ปฏิเสธ**: date range on `created_at`, default today BKK
- Approve: calls `POST /api/approvals/confirm`
- Reject: direct DB update → status `cancelled`
- DB: `transactions`(r,w)

### `app/(backend)/backend/branches/page.tsx`
Full CRUD for branches.
- `branch_no` auto = MAX+1; `code` 3-char forced uppercase, locked after create
- DB: `branches`(r,w), `users`(r)

### `app/(backend)/backend/sales-staff/page.tsx`
CRUD for sales staff accounts. Delegates to `/api/admin/users`.
- Fields: full_name, username, password (create only), staff_no, default_branch_id, is_active
- DB (via API): `users`(r,w), `user_permissions`(r,w), `user_change_logs`(w)
- Direct: `branches`(r) for branch dropdown

### `app/(backend)/backend/users/page.tsx`
User list + permission tree grid with bidirectional cascade.
- Check child → auto-check ancestors; uncheck child with no checked siblings → auto-uncheck ancestors
- Super-admin: 0 rows in `user_permissions` = amber banner, all checked read-only
- Buttons: เลือก Backend / เลือก Frontend / ล้างทั้งหมด + Save
- DB: `users`(r), `user_permissions`(r,w)

---

## `app/(backend)` — Reports

Permission gate: `backend_reports` (parent) → `backend_report_backoffice` or `backend_report_special`.

### `app/(backend)/backend/reports/backoffice/branch-sale/page.tsx`
ยอดขายแยกตามสาขา. Filter: date range + branch. Permission: `backend_report_backoffice`.
- DB: `transactions`(r) + `transaction_items`(r) + `transaction_branches`(r)

### `app/(backend)/backend/reports/backoffice/sale-counselor/page.tsx`
ผลงานพนักงานขาย (Performance). Filter: date range. Permission: `backend_report_backoffice`.
- DB: `transactions`(r) + `transaction_item_staff`(r)
- Performance แยก Cash vs Deposit โดยใช้ `payment_cash` / `payment_deposit` จาก `transaction_items`

### `app/(backend)/backend/reports/backoffice/doctor-consult/page.tsx`
ค่ามือแพทย์ Consult. Per-item rows from `transaction_consult`. Filter: date range. Permission: `backend_report_backoffice`.
- Formula: `consultAmount = netAmount × doctor_share_pct × consult_rate`
- Rate resolution: `doctor_group_category_rates` (special) → `doctor_groups.consult_pct` (default)
- DB: `transactions`(r) + `transaction_items`(r) + `transaction_consult`(r) + `skus`(r) + `sku_categories`(r) + `clinic_staff`(r) + `doctor_groups`(r) + `doctor_group_category_rates`(r)

### `app/(backend)/backend/reports/backoffice/doctor-df/page.tsx`
ค่า DF แพทย์. Per-JO-item rows from `job_order_item_tasks`. Filter: date range. Permission: `backend_report_backoffice`.
- Formula: `dfAmount = netAmount × df_rate`
- Rate resolution: `doctor_group_category_rates` (special) → `doctor_groups.df_pct` (default)
- DB: `transactions`(r) + `job_orders`(r) + `job_order_items`(r) + `job_order_item_tasks`(r) + `service_balance`(r) + `skus`(r) + `sku_categories`(r) + `clinic_staff`(r) + `doctor_groups`(r) + `doctor_group_category_rates`(r)

### `app/(backend)/backend/reports/backoffice/doctor-consult-df/page.tsx`
ค่ามือแพทย์ Consult & DF รวม (legacy). Filter: date range. Permission: `backend_report_backoffice`.
- DB: `transactions`(r) + `job_orders`(r) + `job_order_item_tasks`(r) + `job_order_items`(r) + `service_balance`(r) + `skus`(r) + `clinic_staff`(r) + `doctor_groups`(r) + `doctor_group_category_rates`(r) + `sku_categories`(r)

### `app/(backend)/backend/reports/backoffice/daily-payment/page.tsx`
รับชำระเงินรายวัน. Filter: date range. Permission: `backend_report_backoffice`.
- DB: `transactions`(r) + `transaction_payments`(r)

### `app/(backend)/backend/reports/customize/page.tsx`
Report Builder (custom query tool). Permission: `backend_reports`.

### `app/(backend)/backend/reports/special/customers/page.tsx`
ข้อมูลลูกค้า. Permission: `backend_report_special_customers`. DB: `members`(r)

---

## `app/(backend)` — SKU Management

Route param `kind` = `service` | `product` | `deposit`

### `app/(backend)/backend/skus/[kind]/page.tsx`
SKU list with filters. Service kind adds TaskLinkPopup (🔗 per row).
- TaskLinkPopup: link/unlink `service_tasks` to SKU
- DB: `skus`(r), `sku_categories`(r), `sku_groups`(r), `sku_types`(r), `service_tasks`(r), `service_task_groups`(r), `sku_service_tasks`(r,w)

### `app/(backend)/backend/skus/[kind]/new/page.tsx`
Create / edit SKU form.
DB: `skus`(w), `sku_categories`(r), `sku_groups`(r), `sku_types`(r), `sku_units`(r)

### `app/(backend)/backend/skus/[kind]/categories/page.tsx`
CRUD SKU categories. DB: `sku_categories`(r,w)

### `app/(backend)/backend/skus/[kind]/groups/page.tsx`
CRUD SKU groups. DB: `sku_groups`(r,w), `sku_categories`(r)

### `app/(backend)/backend/skus/[kind]/types/page.tsx`
CRUD SKU types. DB: `sku_types`(r,w), `sku_categories`(r), `sku_groups`(r)

### `app/(backend)/backend/skus/[kind]/units/page.tsx`
CRUD SKU units. DB: `sku_units`(r,w)

### `app/(backend)/backend/skus/service/task-groups/page.tsx`
CRUD service task groups. Sort A-Z/Z-A; inline edit; status radio.
DB: `service_task_groups`(r,w)

### `app/(backend)/backend/skus/service/tasks/page.tsx`
CRUD service tasks. Live search; pagination 10/25/50/100.
- Cols: Task Code, Group, ชื่อ Task, จำนวน, หน่วย, สถานะ
- Add modal: group, name, amount, unit (บาท/%), calc_by_qty_doctor, calc_by_qty_therapist, is_active
- DB: `service_tasks`(r,w), `service_task_groups`(r)

---

## `app/(backend)` — Settings

### `app/(backend)/backend/settings/clinic-staff/therapist/page.tsx`
CRUD therapists (`role = 'therapist'`). DB: `clinic_staff`(r,w)

### `app/(backend)/backend/settings/clinic-staff/doctor/doctormanagement/page.tsx`
CRUD doctors (`role = 'doctor'`). Assign `doctor_group_id` per doctor.
DB: `clinic_staff`(r,w), `doctor_groups`(r)

### `app/(backend)/backend/settings/clinic-staff/doctor/doctorgroup/page.tsx`
CRUD doctor groups. Two modes: `fix_rate` (single consult%+DF%) or `by_category` (per-category override table).
- `fix_rate`: group default `consult_pct`/`df_pct` applies to all SKU categories
- `by_category`: per-row overrides in `doctor_group_category_rates`; unset categories fall back to group default
DB: `doctor_groups`(r,w), `doctor_group_category_rates`(r,w), `sku_categories`(r)

### `app/(backend)/backend/settings/clinic-staff/agency/page.tsx`
Full CRUD agencies. Sectioned form: general, contact, contract, bank, address.
DB: `agencies`(r,w)

### `app/(backend)/backend/settings/complimentary-types/page.tsx`
CRUD complimentary types. DB: `complimentary_types`(r,w)

### `app/(backend)/backend/settings/payment-channels/page.tsx`
CRUD payment channels. DB: `payment_channels`(r,w)

---

## `app/(frontend)` — Frontend

### `app/(frontend)/layout.tsx`
Top nav; permission guard; BranchProvider.
DB: `users`(r), `user_permissions`(r)

### `app/(frontend)/frontend/page.tsx`
Dashboard — branch card selector via `useBranch()`.

### `app/(frontend)/frontend/members/new/page.tsx`
Multi-step new member form (ข้อมูลส่วนตัว → ติดต่อ → ที่อยู่ → ยืนยัน).
DB: `members`(r,w), `users`(r), `dropdown_configs`(r)

### `app/(frontend)/frontend/customers/page.tsx`
Member list + detail panel + edit modal + change log tab.
DB: `members`(r,w), `users`(r), `customer_edit_logs`(w)

### `app/(frontend)/frontend/job-orders/page.tsx`
Job Order — ตัดใช้บริการจาก service_balance.

**Flow:**
1. เลือก Branch (default = `users.default_branch_id`)
2. ค้นหา Member → load service_balance
3. สร้าง JO → `POST /api/job-orders` → status `pending`, lock qty
4. Confirm JO → `PATCH /api/job-orders/[id]` → status `confirmed`, deduct qty
5. JO ค้างเกิน 24 ชม. = Auto-void (ไม่แสดง)

DB direct: `branches`(r), `members`(r), `service_balance`(r), `skus`(r), `clinic_staff`(r), `bundles`(r)  
DB via API: `job_orders`(r,w), `job_order_items`(w), `job_order_therapists`(w), `service_balance`(r,w), `job_order_item_tasks`(w)

CommissionModal: `sku_service_tasks`(r), `service_tasks`(r)

### `app/(frontend)/frontend/opd/page.tsx`
OPD visit management.
- สร้าง Visit: เลือก member + visit_purpose → INSERT opd_visits
- Link TX: เลือก confirmed transactions → INSERT opd_visit_transactions
- Void: status → `void` + void_reason + cancelled_at
- DB: `members`(r), `transactions`(r), `opd_visits`(r,w), `opd_visit_transactions`(r,w), `users`(r)

### `app/(frontend)/frontend/pos/page.tsx`
Full POS. Most complex file.

**State highlights:**
- `userDefaultBranchId: string|null|undefined` — `undefined` = not yet loaded sentinel
- `selectedBranch` = station branch (BranchProvider)
- `branchSplits` = revenue branch (defaults to `userDefaultBranchId` after load)

**Save inserts:**
1. `transactions` (branch_id = station branch, status = `pending_approval`)
2. `transaction_items`
3. `transaction_item_staff`
4. `transaction_payments`
5. `transaction_branches` (revenue split)
6. `transaction_consult` (if set)

DB read: `skus`, `sku_categories`, `sku_groups`, `sku_types`, `branches`, `clinic_staff`, `payment_channels`, `complimentary_types`, `agencies`, `users`, `user_permissions`, `members`

---

## POS Sub-components

### `pos/pos-types.ts`
Shared TS interfaces. `BranchSplit: { branchId, branchName, branchCode, sharePct }`.

### `pos/components/BranchModal.tsx`
Revenue branch split modal. Output: `BranchSplit[]`.

### `pos/components/ConsultModal.tsx`
Doctor consult modal. DB: `clinic_staff`(r role=doctor).

### `pos/components/MemberPickerModal.tsx`
Member search modal. DB: `members`(r).

### `pos/components/PaymentModal.tsx`
Multi-channel payment modal. Output: `PaymentLine[]`.

### `pos/components/SalesAgencyModal.tsx`
Sales staff + agency modal. Exports: `SalesAssignment`.

### `pos/components/StaffModal.tsx`
Per-item staff assignment modal.

### `job-orders/CommissionModal.tsx`
Task picker per JO item. DB: `sku_service_tasks`(r), `service_tasks`(r).

---

## `app/api/` — API Routes

### `app/api/auth/log-login/route.ts`
`POST` — log login + update `last_login_at`.
DB: `user_login_logs`(w), `users`(w)

### `app/api/auth/login-attempt/route.ts`
`POST` — brute-force guard. Actions:
- `check`: returns 429 if IP or account exceeded 5 failures in 15 min
- `record`: inserts a failed-attempt row
DB: `login_attempts`(r,w) via Supabase Admin client

### `app/api/auth/change-password/route.ts`
`POST` — change own password via Supabase Admin client.
DB: Supabase Auth only

### `app/api/admin/users/route.ts`
`GET/POST/PATCH/DELETE` — CRUD sales staff.
- POST: create Supabase auth user + `users` row + `user_permissions`
- PATCH: update `users` incl. `default_branch_id`; log diffs to `user_change_logs`
- DELETE: soft delete only (`is_active = false`)
- DB: `users`(r,w), `user_permissions`(r,w), `user_change_logs`(w)

### `app/api/approvals/confirm/route.ts`
`POST` — confirm pending transaction. Most complex API.

1. Verify `backend_approvals` permission
2. Fetch TX + items + payments
3. Generate `invoice_no` (INV-YYYYMM-XXXX) + `receipt_no` (RCP-YYYYMM-XXXX) from branch sequences
4. Update `transactions` → `confirmed`
5. Per item:
   - `service`: INSERT `service_balance` (unit_value = weighted net after discount pro-ration)
   - `deposit`: upsert `deposit_wallets` + INSERT `deposit_transactions`
   - `product`: no balance record

**Discount pro-ration:** `transactions.discount` split proportionally by item `net_amount`; rounding remainder assigned to highest-value item.

DB: `user_permissions`(r), `transactions`(r,w), `transaction_payments`(r), `transaction_items`(r), `users`(r), `service_balance`(w), `bundle_items`(r), `deposit_wallets`(r,w), `deposit_transactions`(w)

### `app/api/job-orders/route.ts`
`GET` — list pending JOs for branch.  
`POST` — create JO, lock `service_balance.qty_locked`.
DB: `user_permissions`(r), `job_orders`(r,w), `job_order_items`(w), `service_balance`(r,w), `branches`(r), `job_order_therapists`(w)

### `app/api/job-orders/[id]/route.ts`
`GET` — single JO.  
`PATCH` — confirm: deduct qty, insert `job_order_item_tasks`, status → `confirmed`.  
`DELETE` — cancel: release qty_locked, status → `cancelled`.
DB: `user_permissions`(r), `job_orders`(r,w), `service_balance`(r,w), `job_order_item_tasks`(w)

---

## DB Schema Notes

### Key Tables Added Since Rev 1

| Table | Description |
|-------|-------------|
| `service_task_groups` | กลุ่มงาน (id, name, is_active) |
| `service_tasks` | งาน (id, group_id, name, amount, unit, calc_by_qty_doctor, calc_by_qty_therapist, is_active) |
| `sku_service_tasks` | Junction SKU↔Task; UNIQUE(sku_id, task_id) |
| `job_orders` | JO header (id, job_order_no, member_id, branch_id, status, confirmed_at) |
| `job_order_items` | JO line (id, job_order_id, service_balance_id, qty_used) |
| `job_order_therapists` | Therapists per JO (id, job_order_id, staff_id) |
| `job_order_item_tasks` | Commission records (id, job_order_id, item_id, staff_id, task_id, staff_role, task_amount, task_unit) |
| `service_balance` | บริการคงเหลือ per member/SKU (id, member_id, sku_id, qty_total, qty_used, qty_locked, unit_value) |
| `deposit_wallets` | กระเป๋าเงิน per member (id, member_id, balance) |
| `deposit_transactions` | เครดิต/เดบิต wallet (id, wallet_id, member_id, amount, type) |
| `opd_visits` | OPD visit (id, opd_id, member_id, branch_id, status, visit_purpose, void_reason) |
| `opd_visit_transactions` | OPD↔TX link (id, opd_visit_id, transaction_id) |
| `dropdown_configs` | config values for member form dropdowns |
| `bundle_items` | Bundle contents (id, bundle_id, sku_id, qty) |

---

## Permission Notes

| Rule | Detail |
|------|--------|
| Super-admin | 0 rows in `user_permissions` = all features |
| Backend access | any backend feature = granted |
| FEATURE_PARENT | reverse map from FEATURE_CHILDREN; used for bottom-up cascade |
| Bidirectional | check child → auto-check ancestors; uncheck with no siblings → auto-uncheck ancestors |

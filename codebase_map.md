# Clinic-CRM — Codebase Map
Updated: 2026-06-15 (rev 8)

> **Usage:** Ctrl+F the path or table name. Compact table = quick lookup. Detailed Notes = complex flows.
> For import chains, see `codebase_graph.md`.

---

## Quick Lookup
Format: `PATH | PURPOSE | KEY EXPORTS | DB TABLES TOUCHED`

```
ROOT
middleware.ts                     | Supabase session refresh on every request            | updateSession()                           | —
next.config.ts                    | Next.js build config                                 | —                                         | —
tsconfig.json                     | TS config (path alias @/ → root)                     | —                                         | —
package.json                      | deps: next, supabase, react-hook-form, lucide, xlsx  | —                                         | —

APP — ROOT
app/layout.tsx                    | Root HTML shell; wraps <AlertProvider>               | RootLayout                                | —
app/page.tsx                      | Redirect / → /login                                  | —                                         | —
app/globals.css                   | Tailwind base + global CSS tokens                    | —                                         | —

APP — AUTH
app/(auth)/layout.tsx             | Centered card wrapper for auth pages                 | AuthLayout                                | —
app/(auth)/login/page.tsx         | Email+password login; calls /api/auth/log-login      | LoginPage                                 | user_login_logs(w), users(w)
app/(auth)/select-portal/page.tsx | Choose portal; canAccessBackend() gates backend      | SelectPortalPage                          | user_permissions(r)

APP — BACKEND (layout)
app/(backend)/layout.tsx          | Sidebar nav, permission guard, BranchProvider        | BackendLayout                             | users(r), user_permissions(r)

APP — BACKEND (core pages)
app/(backend)/backend/page.tsx                                  | Redirect stub → /backend/approvals                          | —             | —
app/(backend)/backend/approvals/page.tsx                        | Approve/reject transactions; tabs: pending/approved/rejected | ApprovalsPage | transactions(r,w)
app/(backend)/backend/branches/page.tsx                         | CRUD branches                                               | BranchesPage  | branches(r,w), users(r)
app/(backend)/backend/bundle/categories/page.tsx                | CRUD bundle_categories                                      | —             | bundle_categories(r,w)
app/(backend)/backend/bundle/groups/page.tsx                    | CRUD bundle_groups                                          | —             | bundle_groups(r,w)
app/(backend)/backend/bundle/types/page.tsx                     | CRUD bundle_types                                           | —             | bundle_types(r,w)
app/(backend)/backend/sales-staff/usermanagement/page.tsx       | CRUD sales staff + per-user dashboard canvas                | UserMgmtPage  | branches(r), users(r) [API→users,user_permissions,user_change_logs]
app/(backend)/backend/sales-staff/userrole/page.tsx             | CRUD roles + assign dashboards per role                     | UserRolePage  | roles(r,w), dashboards(r), role_dashboards(r,w), users(r,w)
app/(backend)/backend/users/page.tsx                            | User list + permission tree (bidirectional cascade)         | UsersPage     | users(r), user_permissions(r,w)

APP — BACKEND (import — rev 7)
app/(backend)/backend/import/hn/page.tsx              | Bulk import members from .xlsx; validate-then-insert  | ImportHNPage      | branches(r), members(r,w)
app/(backend)/backend/import/service-type/page.tsx    | Bulk import SKU service types from .xlsx              | ImportServicePage | sku_categories(r,w), sku_groups(r,w), sku_types(r,w), skus(w)

APP — BACKEND (reports)
app/(backend)/backend/reports/backoffice/agent/page.tsx             | ผลงาน Agent/Agency; cash perf × share%               | AgentReportPage     | transactions(r)+transaction_items(r)+transaction_item_staff(r)+transaction_payments(r)+agencies(r)
app/(backend)/backend/reports/backoffice/branch-sale/page.tsx       | ยอดขายแยกตามสาขา; date range + branch filter         | BranchSalePage      | transactions(r)+transaction_items(r)+transaction_branches(r)
app/(backend)/backend/reports/backoffice/complimentary/page.tsx     | รายงาน Complimentary (CP contracts); dropdown approver/keyedBy/compType filter | ComplimentaryReportPage | transactions(r)+transaction_payments(r)+transaction_items(r)+transaction_item_staff(r)+members(r)
app/(backend)/backend/reports/backoffice/convert-history/page.tsx   | ประวัติ Convert; ธุรกรรมที่ถูก convert               | ConvertHistoryPage  | transactions(r)+transaction_items(r)+transaction_payments(r)+members(r)
app/(backend)/backend/reports/backoffice/daily-payment/page.tsx     | รับชำระเงินรายวัน; date range filter                 | DailyPaymentPage    | transactions(r)+transaction_payments(r)
app/(backend)/backend/reports/backoffice/doctor-consult/page.tsx    | ค่ามือแพทย์ Consult; consult_rate×net; doctor pill filter | DoctorConsultPage | transactions(r)+transaction_consult(r)+skus(r)+sku_categories(r)+clinic_staff(r)+doctor_groups(r)+doctor_group_category_rates(r)
app/(backend)/backend/reports/backoffice/doctor-consult-df/page.tsx | ค่ามือแพทย์ Consult & DF รวม                         | DoctorConsultDFPage | transactions(r)+job_orders(r)+job_order_item_tasks(r)+job_order_items(r)+service_balance(r)+skus(r)+clinic_staff(r)+doctor_groups(r)+doctor_group_category_rates(r)+sku_categories(r)
app/(backend)/backend/reports/backoffice/doctor-df/page.tsx         | ค่า DF แพทย์; df_rate×net; doctor pill filter        | DoctorDfPage        | transactions(r)+job_orders(r)+job_order_item_tasks(r)+job_order_items(r)+service_balance(r)+skus(r)+sku_categories(r)+clinic_staff(r)+doctor_groups(r)+doctor_group_category_rates(r)
app/(backend)/backend/reports/backoffice/receipt-void-history/page.tsx | ประวัติ Void ใบเสร็จ                              | ReceiptVoidHistoryPage | transactions(r)+users(r)
app/(backend)/backend/reports/backoffice/sale-counselor/page.tsx    | ผลงานพนักงานขาย; cash/deposit split                  | SaleCounselorPage   | transactions(r)+transaction_item_staff(r)+transaction_payments(r)+agencies(r)
app/(backend)/backend/reports/customize/page.tsx                    | Report Builder (custom query tool)                   | CustomizePage       | —
app/(backend)/backend/reports/special/customers/page.tsx            | ข้อมูลลูกค้า; 15 cols incl. MemberID                 | CustomerRptPage     | members(r)
app/(backend)/backend/reports/special/servicebalance/page.tsx       | คงเหลือบริการ (Service Balance); qty_remaining > 0   | ServiceBalanceReportPage | service_balance(r)+members(r)+skus(r)+bundles(r)

APP — BACKEND (SKU management)
app/(backend)/backend/skus/[kind]/page.tsx            | SKU list; TaskLinkPopup (service only)       | SkuListPage    | skus(r), sku_categories(r), sku_groups(r), sku_types(r), service_tasks(r), sku_service_tasks(r,w)
app/(backend)/backend/skus/[kind]/new/page.tsx         | Create/edit SKU form                         | SkuFormPage    | skus(w), sku_categories(r), sku_groups(r), sku_types(r), sku_units(r)
app/(backend)/backend/skus/[kind]/categories/page.tsx  | CRUD SKU categories                          | CategoriesPage | sku_categories(r,w)
app/(backend)/backend/skus/[kind]/groups/page.tsx      | CRUD SKU groups                              | GroupsPage     | sku_groups(r,w), sku_categories(r)
app/(backend)/backend/skus/[kind]/types/page.tsx       | CRUD SKU types                               | TypesPage      | sku_types(r,w), sku_categories(r), sku_groups(r)
app/(backend)/backend/skus/[kind]/units/page.tsx       | CRUD SKU units                               | UnitsPage      | sku_units(r,w)
app/(backend)/backend/skus/service/task-groups/page.tsx| CRUD service task groups                     | TaskGroupsPage | service_task_groups(r,w)
app/(backend)/backend/skus/service/tasks/page.tsx      | CRUD service tasks; assign to group          | TasksPage      | service_tasks(r,w), service_task_groups(r)

APP — BACKEND (settings)
app/(backend)/backend/settings/clinic-staff/therapist/page.tsx               | CRUD therapist (role=therapist)                 | TherapistPage   | clinic_staff(r,w)
app/(backend)/backend/settings/clinic-staff/doctor/doctormanagement/page.tsx | CRUD doctor; assign doctor_group                | DoctorPage      | clinic_staff(r,w), doctor_groups(r)
app/(backend)/backend/settings/clinic-staff/doctor/doctorgroup/page.tsx      | CRUD doctor_groups + per-category rates         | DoctorGroupPage | doctor_groups(r,w), doctor_group_category_rates(r,w), sku_categories(r)
app/(backend)/backend/settings/clinic-staff/agency/page.tsx                  | CRUD agency — full form                         | AgencyPage      | agencies(r,w)
app/(backend)/backend/settings/complimentary-types/page.tsx                  | CRUD complimentary types                        | ComplTypesPage  | complimentary_types(r,w)
app/(backend)/backend/settings/payment-channels/page.tsx                     | CRUD payment channels                           | PayChanPage     | payment_channels(r,w)

APP — FRONTEND (layout)
app/(frontend)/layout.tsx          | Top nav, permission guard, BranchProvider          | FrontendLayout   | users(r), user_permissions(r)

APP — FRONTEND (pages)
app/(frontend)/frontend/page.tsx              | Dashboard: BranchCard branch selector                          | DashboardPage   | branches(r via ctx)
app/(frontend)/frontend/members/new/page.tsx  | Multi-step create member form; uses member-helpers + member-form-shared | NewMemberPage | members(r,w), users(r), dropdown_configs(r)
app/(frontend)/frontend/customers/page.tsx    | Member list + detail + edit + Transaction History + audit      | CustomersPage   | members(r,w), users(r), customer_edit_logs(w), transactions(r), job_orders(r), opd_visits(r), clinic_staff(r), member_storage_albums(r)
app/(frontend)/frontend/customers/StorageDataModal.tsx | Layer-2 modal; album/file manager (portal z-[70])    | StorageDataModal | member_storage_albums(r,w), member_storage_files(r,w), storage:member-storage
app/(frontend)/frontend/job-orders/page.tsx   | Job Order: ตัดบริการ, assign therapist, confirm               | JobOrderPage    | branches(r), users(r), clinic_staff(r), members(r), service_balance(r), bundles(r) [API→job_orders,job_order_items,job_order_therapists,service_balance,job_order_item_tasks]
app/(frontend)/frontend/opd/page.tsx          | OPD visit: สร้าง/void, link transactions                      | OpdPage         | members(r), transactions(r), opd_visits(r,w), opd_visit_transactions(r,w), users(r)
app/(frontend)/frontend/pos/page.tsx          | POS: SKU browser, cart, checkout, save                        | POSPage         | skus(r), branches(r), clinic_staff(r), payment_channels(r), complimentary_types(r), agencies(r), users(r), members(r), transactions(w), transaction_items(w), transaction_item_staff(w), transaction_branches(w), transaction_consult(w), transaction_payments(w)

APP — FRONTEND (POS sub-components)
app/(frontend)/frontend/pos/pos-types.ts                      | Shared TS interfaces (no DB)           | CartItem, BranchSplit, PaymentLine | —
app/(frontend)/frontend/pos/components/MemberPickerModal.tsx  | Search & select member                 | MemberPickerModal                  | members(r)
app/(frontend)/frontend/pos/components/BranchModal.tsx        | Branch revenue split modal             | BranchModal                        | —
app/(frontend)/frontend/pos/components/ConsultModal.tsx       | Doctor consult referral modal          | ConsultModal                       | —
app/(frontend)/frontend/pos/components/PaymentModal.tsx       | Multi-channel payment modal            | PaymentModal                       | —
app/(frontend)/frontend/pos/components/SalesAgencyModal.tsx   | Sales staff + agency assignment        | SalesAgencyModal, SalesAssignment  | —
app/(frontend)/frontend/pos/components/StaffModal.tsx         | Per-item staff/agency/doctor modal     | StaffModal                         | —
app/(frontend)/frontend/job-orders/CommissionModal.tsx        | Commission task picker per JO item     | CommissionModal                    | sku_service_tasks(r), service_tasks(r)

APP — API ROUTES
app/api/auth/log-login/route.ts            | POST: log login + update last_login_at                      | POST handler  | user_login_logs(w), users(w)
app/api/auth/login-attempt/route.ts        | POST: brute-force guard check/record (IP+account, 5/15min)  | POST handler  | login_attempts(r,w)
app/api/auth/change-password/route.ts      | POST: change own password (admin client)                    | POST handler  | — (Supabase Auth only)
app/api/admin/users/route.ts               | GET/POST/PATCH/DELETE: manage sales staff accounts          | CRUD handlers | users(r,w), user_permissions(r,w), user_change_logs(w)
app/api/approvals/confirm/route.ts         | POST: confirm TX → invoice/receipt + service_balance/wallet | POST handler  | transactions(r,w), transaction_payments(r), users(r), service_balance(w), bundle_items(r), deposit_wallets(r,w), deposit_transactions(w)
app/api/job-orders/route.ts                | GET: list pending JOs; POST: create JO + lock balance       | CRUD handlers | job_orders(r,w), job_order_items(w), service_balance(r,w), branches(r), job_order_therapists(w)
app/api/job-orders/[id]/route.ts           | GET: single JO; PATCH: confirm; DELETE: cancel              | handlers      | job_orders(r,w), service_balance(r,w), job_order_item_tasks(w)
app/api/wallet/balance/route.ts            | GET: read deposit_wallets.balance (admin client)            | GET handler   | deposit_wallets(r)

COMPONENTS (shared)
components/BFCacheGuard.tsx               | bfcache guard → router.refresh() on pageshow restore    | BFCacheGuard                | —
components/DashboardCanvasConfigurator.tsx| Per-user dashboard canvas modal (role-aware)            | DashboardCanvasConfigurator | users(r,w), roles(r), dashboards(r), role_dashboards(r), user_dashboard_overrides(r,w), user_dashboard_layouts(r,w)

LIB
lib/alert-context.tsx      | AlertProvider + useAlert; showError/showWarning + handleDbError() global popup | AlertProvider, useAlert          | —
lib/branch-context.tsx     | BranchProvider + useBranch; priority: localStorage → default_branch_id → first | BranchProvider, useBranch        | branches(r), users(r)
lib/dashboard-registry.tsx | dashboard_key → React widget (recharts); DashboardContext shape               | DashboardRegistry                | —
lib/import-helpers.ts      | xlsx helpers: downloadTemplate, parseXlsx, isValidDate, parseThaiOrISODate     | downloadTemplate, parseXlsx, isValidDate, parseThaiOrISODate | —
lib/member-form-shared.tsx | Shared constants + components for new/edit member forms                        | MONTHS, TagInput, Field, inputCls, selectCls, buildDOB | —
lib/member-helpers.ts      | Shared member code gen; used by members/new + import/hn                        | buildDatePrefix, generateMemberCode | members(r via RPC next_doc_no)
lib/permissions.ts         | Feature flags; FEATURE_CHILDREN/PARENT tree; loadUserPermissions; can          | BACKEND_FEATURES, FRONTEND_FEATURES, ALL_FEATURES, FEATURE_LABELS, FEATURE_CHILDREN, FEATURE_PARENT, FEATURE_GROUPS | user_permissions(r)
lib/sku-helpers.ts         | Price formatting; KIND_TITLES/DB/LABEL; isValidKind; code generators           | formatPrice, KIND_TITLES, KIND_DB, isValidKind, generateCategoryCode, generateGroupCode, generateTypeCode, generateSkuInternalId | sku_categories(r), sku_groups(r), sku_types(r), skus(r)
lib/report-queue.ts        | Concurrency limiter for report fetches; max 3 concurrent                       | enqueueReport<T>()               | —
lib/supabase.ts            | Re-export createClient from supabase-browser                                   | createClient                     | —
lib/supabase-browser.ts    | Client-side Supabase (createBrowserClient)                                     | createClient                     | —
lib/supabase-server.ts     | Server-side Supabase (cookies-based)                                           | createClient                     | —

TYPES
types/database.ts          | Supabase-generated DB types (~2000 lines)   | Database, Tables<T>, Insert<T>  | ALL
types/index.ts             | Legacy domain types                         | User, Patient, Appointment      | —
```

---

## DB Schema Reference
`r=read  w=write`

```
-- USERS & AUTH
branches            | id, branch_no, code(3char), name, address, tax_id, is_active, created_by_username, updated_at
users               | id, username, full_name, email, staff_no, is_active, default_branch_id, role_id(→roles), last_login_at, created_at
user_permissions    | user_id, feature, granted  (zero rows = super-admin bypass)
roles               | id, name, description, created_at
dashboards          | id, name, dashboard_key(unique→DashboardRegistry), is_active, sort_order
role_dashboards     | role_id(→roles), dashboard_id(→dashboards)  UNIQUE(role_id,dashboard_id)
user_dashboard_overrides | user_id, dashboard_id
user_dashboard_layouts   | user_id, dashboard_id, sort_order
user_login_logs     | id, user_id, logged_at
login_attempts      | id, username, ip, success, created_at
user_change_logs    | id, user_id, changed_by, field_name, old_value, new_value, created_at
dropdown_configs    | id, name, is_active, sort_order

-- MEMBERS
members             | id, member_code, member_type('thai'|'foreign'), first_name, middle_name, last_name, nickname, gender, nationality, phone, date_of_birth, id_number, medical_conditions, allergies, branch_id, ...
customer_edit_logs  | id, member_id, changed_by, field_name, old_value, new_value, created_at

-- MEMBER STORAGE (rev 7)
member_storage_albums | id, member_id(→members), category('pdpa'|'before_after'|'opd'), name, created_by_username, created_at
member_storage_files  | id, album_id(→member_storage_albums), member_id(→members), file_name, file_path, mime_type, size_bytes, uploaded_by_username, created_at
-- Storage bucket: member-storage (private); signed URLs (3600s); 1MB/file; ext: pdf/png/jpg/jpeg

-- CLINIC STAFF
clinic_staff        | id, name, code, role('therapist'|'doctor'), doctor_group_id(→doctor_groups), sort_order, is_active
doctor_groups       | id, name, mode('fix_rate'|'by_category'), consult_pct, consult_unit('pct'|'baht'), df_pct, df_unit('pct'|'baht')
doctor_group_category_rates | id, doctor_group_id(→doctor_groups), category_id(→sku_categories), consult_value, consult_unit, df_value, df_unit
agencies            | id, agency_code, first_name, last_name, tax_id, address, is_active, ...

-- SKU
skus                | id, internal_id, service_id, name, display_name, sku_kind('service'|'product'|'deposit'), unit, price, price_type('fixed'|'open'), price_max, is_active, is_visible, category_id, group_id, type_id
sku_categories      | id, name, unique_code, kind, is_active
sku_groups          | id, name, unique_code, kind, category_id(→sku_categories), is_active, sort_order
sku_types           | id, name, unique_code, kind, group_id(→sku_groups), is_active
sku_units           | id, name, kind, sort_order, is_active
service_task_groups | id, name, is_active, created_at
service_tasks       | id, group_id(→service_task_groups), name, amount, unit('baht'|'percent'), calc_by_qty_doctor, calc_by_qty_therapist, is_active, created_at
sku_service_tasks   | id, sku_id(→skus), task_id(→service_tasks)  UNIQUE(sku_id,task_id)

-- TRANSACTIONS
transactions        | id, transaction_no, contract_no, invoice_no, receipt_no, branch_id, member_id, subtotal, discount, total, payment_method, notes, status('pending_approval'|'confirmed'|'cancelled'), created_by, created_by_username, approved_by, approved_by_username, approved_at, created_at
transaction_items   | id, transaction_id, sku_id, service_id, sku_name, display_name, unit, sku_kind, unit_price, qty, subtotal, net_amount, payment_cash, payment_deposit
transaction_item_staff | id, transaction_item_id, staff_id(nullable), agency_id(nullable), staff_name, role, share_pct
transaction_payments   | id, transaction_id, payment_channel_id, channel_name, channel_type, sub_type, amount, is_complimentary, complimentary_type_id, complimentary_type_name
transaction_branches   | id, transaction_id, branch_id, share_pct
transaction_consult    | id, transaction_id, staff_id, share_pct
payment_channels    | id, name, type('cash'|'credit'|'transfer'|'wallet'), sub_type, sort_order, is_active
complimentary_types | id, name, sort_order, is_active

-- SERVICE BALANCE & WALLET (created on Approval)
service_balance     | id, member_id, sku_id, transaction_item_id, qty_total, qty_used, qty_locked, unit_value, created_at
deposit_wallets     | id, member_id, balance, created_at
deposit_transactions| id, wallet_id, member_id, amount, type('credit'|'debit'), ref_id, created_at

-- BUNDLES
bundles             | id, name, bundle_code, category_id, group_id, type_id, is_active
bundle_items        | id, bundle_id, sku_id, qty
bundle_categories   | id, name, code, is_active
bundle_groups       | id, name, code, category_id, is_active
bundle_types        | id, name, code, group_id, is_active

-- JOB ORDERS
job_orders          | id, job_order_no, member_id, branch_id, doctor_id, transaction_id, status('pending'|'confirmed'|'cancelled'|'finish'), confirmed_at, confirmed_by, created_at
job_order_items     | id, job_order_id, service_balance_id, sku_id, sku_name, category_name, group_name, type_name, qty_used, unit_value
job_order_therapists| id, job_order_id, therapist_id(→clinic_staff)
job_order_item_tasks| id, job_order_id, job_order_item_id, staff_id, task_id(→service_tasks), staff_role('doctor'|'therapist'), task_amount, task_unit, commission_mode

-- OPD
opd_visits          | id, opd_id, member_id, branch_id, notes, status('active'|'void'), void_reason, cancelled_at, created_by_username, created_at
opd_visit_purposes  | id, opd_visit_id(→opd_visits), purpose('consult'|'joborder'|'purchase')
opd_visit_transactions | id, opd_visit_id(→opd_visits), transaction_id
opd_visit_job_orders   | id, opd_visit_id(→opd_visits), job_order_id
```

---

## Detailed Notes

### Permission System (`lib/permissions.ts`)

| Export | Description |
|--------|-------------|
| `BACKEND_FEATURES` | Keys: `IMPORT`, `IMPORT_HN`, `IMPORT_SERVICE`, `APPROVALS`, `REPORTS_*`, … |
| `FRONTEND_FEATURES` | Keys: `CUSTOMERS_EDIT`, `CUSTOMERS_STORAGE`, … |
| `FEATURE_CHILDREN` | Parent → child cascading |
| `FEATURE_PARENT` | Reverse: child → parent |
| `loadUserPermissions()` | async; 0 rows in `user_permissions` = super-admin |
| `can(perms, feature)` | Check `Set<AnyFeature>` |
| `canAccessBackend(perms)` | true if any backend feature |

**Super-admin:** 0 rows in `user_permissions` = all features.  
**Cascade:** check child → auto-check ancestors; uncheck child (no siblings) → auto-uncheck parent.

Rev 8 additions (2026-06-15 — Wave 17):
- `lib/report-queue.ts`: `enqueueReport<T>()` — max 3 concurrent report fetches (queue-based)
- `report-utils.ts`: added `todayRange()` (date default Today-Today) + `useReportPage<T>()` hook (global search + pagination, default 10/page)
- `ReportShell.tsx`: new props `searchText`, `onSearchTextChange`, `pageSize`, `onPageSizeChange`, `page`, `onPageChange`, `totalPages`; Export button now `bg-emerald-600`
- All 13 report pages updated: `todayRange` default, `enqueueReport` wrap, `useReportPage` (search+page), export/total from `searchFiltered`, table body from `paged`
- Added 6 previously-undocumented report pages: agent, complimentary, convert-history, receipt-void-history, servicebalance (+ agent was also missing)
- `special/customers` Task 1.1: MemberID column added (15 cols total)
- `app/(backend)/layout.tsx`: sidebar labels + permission grouping cleaned (Tasks 2/3/4)

Rev 7 additions:
- `backend_import → [backend_import_hn, backend_import_service]`
- `frontend_customers → [frontend_customers_edit, frontend_customers_storage]`

---

### POS Save Flow (`pos/page.tsx`)

Inserts in order: `transactions` → `transaction_items` → `transaction_item_staff` → `transaction_payments` → `transaction_branches` → `transaction_consult` (if set).  
`userDefaultBranchId: undefined` = not loaded yet (sentinel). `selectedBranch` = station; `branchSplits` = revenue branches.

---

### Approval Confirm Flow (`api/approvals/confirm`)

1. Verify `backend_approvals` permission
2. Fetch TX + items + payments
3. Generate `invoice_no` (INV-YYYYMM-XXXX) + `receipt_no` (RCP-YYYYMM-XXXX) from branch sequences
4. `transactions` → `confirmed`
5. Per item: `service` → INSERT `service_balance`; `deposit` → upsert `deposit_wallets` + INSERT `deposit_transactions`; `product` → nothing

**Discount pro-ration:** `discount` split by item `net_amount`; remainder to highest-value item.

---

### Job Order Flow (`api/job-orders`)

- POST create: lock `service_balance.qty_locked`
- PATCH confirm: deduct qty, insert `job_order_item_tasks`, status → `confirmed`
- DELETE cancel: release `qty_locked`, status → `cancelled`

---

### Import HN Flow (`import/hn/page.tsx`)

1. Parse .xlsx → validate ALL rows first (block entire file on any error)
2. Validate: branch match, date format (yyyy-mm-dd), id_number unique in-file + in DB
3. Insert sequential for-loop: HN blank → `generateMemberCode`; HN filled → use as-is
4. Progress counter + summary

**Critical:** `generateMemberCode` → RPC `next_doc_no`. MUST be sequential (no Promise.all).

---

### Import Service Type Flow (`import/service-type/page.tsx`)

1. Preload existing cat/group/type maps (Promise.all OK — read-only)
2. Validate ALL rows first (block on error)
3. Process sequential: find-or-create Category → Group → Type → insert SKU
4. Code gen: `generateCategoryCode/GroupCode/TypeCode/SkuInternalId` — all sequential await

---

### Transaction History (`customers/page.tsx`)

Three tabs: Purchase / Job Order / OPD. Default: last 7 days. All date filters use `+07:00`.

- **Purchase:** `transactions` (confirmed + receipt_no) + `transaction_items`
- **Job Order:** `job_orders` (finish) + items + therapists + tasks + staff name map from `clinic_staff`
  - Doctor count = distinct(`job_orders.doctor_id` ∪ `item_tasks.staff_id` where role=doctor)
  - Therapist count = distinct(`job_order_therapists` ∪ `item_tasks.staff_id` where role=therapist)
- **OPD:** `opd_visits` + `opd_visit_purposes` + `opd_visit_transactions` + `opd_visit_job_orders`; expandable → lazy-fetch receipt_no + job_order_no

---

### Storage Data Modal (`StorageDataModal.tsx`)

- `createPortal(…, document.body)` at z-[70]; SSR guard `typeof document === 'undefined'`
- Upload: ext ∈ {pdf,png,jpg,jpeg} + size ≤ 1MB; `Promise.all` OK (no code gen)
- Orphan protection: DB insert fail → `storage.remove([path])` rollback
- Delete album: `storage.remove(all paths)` first → delete album row (FK cascade files)
- All queries: `.eq('member_id', member.id)`

---

### Unique Code Generation — sequential rule

**MUST await sequentially. No Promise.all when generating multiple codes.**  
All generators read MAX from DB then +1.

| Function | lib | Prefix | Table |
|---|---|---|---|
| `generateCategoryCode(sb, kind)` | sku-helpers | CSV{n} | sku_categories |
| `generateGroupCode(sb, kind)` | sku-helpers | GSV{n} | sku_groups |
| `generateTypeCode(sb, kind)` | sku-helpers | TSV{n} | sku_types |
| `generateSkuInternalId(sb, kind)` | sku-helpers | SV{n} | skus.internal_id |
| `generateMemberCode(sb, branchCode)` | member-helpers | CU{branch}{yymmdd}NNNNN | members via RPC next_doc_no |

---

### Global Error UX
`AlertProvider` in `app/layout.tsx`. Every DB op must call `useAlert().handleDbError(error, 'context')`. Never silent fail.

---

### RBAC + Dashboards
```
roles ── role_dashboards ──> dashboards (key → DashboardRegistry widget)
users.role_id ──> roles
user_dashboard_overrides : per-user opt-in subset of role's dashboards
user_dashboard_layouts   : per-user canvas order (sort_order)
```

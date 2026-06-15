# Clinic-CRM — Import Dependency Graph
Updated: 2026-06-15 (rev 8)

## New in rev 8 (2026-06-15 — Wave 17)
```
lib/report-queue.ts
  → (no internal deps — pure JS concurrency queue, MAX_CONCURRENT=3)

-- All 13 report pages now also import:
  → lib/report-queue.ts (enqueueReport)
  → reports/_components/report-utils.ts (useReportPage, todayRange)

-- Previously undocumented report pages (now added):
app/(backend)/backend/reports/backoffice/agent/page.tsx
  → react [ext]
  → lib/supabase-browser.ts, lib/alert-context.tsx, lib/branch-context.tsx
  → lib/report-queue.ts
  → reports/_components/ReportShell, reports/_components/report-utils.ts
  → xlsx [ext]

app/(backend)/backend/reports/backoffice/complimentary/page.tsx
  → react [ext]
  → lib/supabase-browser.ts, lib/alert-context.tsx, lib/branch-context.tsx
  → lib/report-queue.ts
  → reports/_components/ReportShell, reports/_components/report-utils.ts
  → xlsx [ext]

app/(backend)/backend/reports/backoffice/convert-history/page.tsx
  → react [ext]
  → lib/supabase-browser.ts, lib/alert-context.tsx, lib/branch-context.tsx
  → lib/report-queue.ts
  → reports/_components/ReportShell, reports/_components/report-utils.ts
  → xlsx [ext]

app/(backend)/backend/reports/backoffice/receipt-void-history/page.tsx
  → react [ext]
  → lib/supabase-browser.ts, lib/alert-context.tsx, lib/branch-context.tsx
  → lib/report-queue.ts
  → reports/_components/ReportShell, reports/_components/report-utils.ts
  → xlsx [ext]

app/(backend)/backend/reports/special/servicebalance/page.tsx
  → react [ext]
  → lib/supabase-browser.ts, lib/alert-context.tsx
  → lib/report-queue.ts
  → reports/_components/ReportShell, reports/_components/report-utils.ts
  → xlsx [ext]
```
Fan-out update: `lib/report-queue.ts` imported by all 13 report pages.

## New in rev 7 (2026-06-10)
```
lib/member-helpers.ts
  → @supabase/supabase-js [ext]

lib/member-form-shared.tsx
  → react [ext]

lib/import-helpers.ts
  → xlsx [ext]

app/(backend)/backend/import/hn/page.tsx
  → react [ext]
  → lib/supabase-browser.ts, lib/alert-context.tsx
  → lib/member-helpers.ts
  → lib/import-helpers.ts

app/(backend)/backend/import/service-type/page.tsx
  → react [ext]
  → lib/supabase-browser.ts, lib/alert-context.tsx
  → lib/sku-helpers.ts
  → lib/import-helpers.ts

app/(frontend)/frontend/customers/StorageDataModal.tsx
  → react [ext]
  → lib/supabase-browser.ts, lib/alert-context.tsx
  → types/database.ts

app/(frontend)/frontend/customers/page.tsx (updated)
  → app/(frontend)/frontend/customers/StorageDataModal.tsx (added)
  → lib/permissions.ts (CUSTOMERS_STORAGE added)

app/(frontend)/frontend/members/new/page.tsx (updated)
  → lib/member-helpers.ts (replaces local buildDatePrefix + generateMemberCode)
  → lib/member-form-shared.tsx
```
Backend layout updated: `buildImportNav` section added.

## New in rev 6 (2026-06-02)
```
app/(backend)/backend/reports/backoffice/doctor-consult/page.tsx
  → lib/supabase-browser.ts, lib/alert-context.tsx, lib/branch-context.tsx
  → reports/_components/ReportShell, reports/_components/report-utils.ts
app/(backend)/backend/reports/backoffice/doctor-df/page.tsx
  → lib/supabase-browser.ts, lib/alert-context.tsx, lib/branch-context.tsx
  → reports/_components/ReportShell, reports/_components/report-utils.ts
app/(backend)/backend/bundle/categories/page.tsx
  → lib/supabase-browser.ts, lib/alert-context.tsx
app/(backend)/backend/bundle/groups/page.tsx
  → lib/supabase-browser.ts, lib/alert-context.tsx
app/(backend)/backend/bundle/types/page.tsx
  → lib/supabase-browser.ts, lib/alert-context.tsx
app/(backend)/backend/settings/clinic-staff/doctor/doctormanagement/page.tsx
  → lib/supabase-browser.ts, types/database.ts
app/(backend)/backend/settings/clinic-staff/doctor/doctorgroup/page.tsx
  → lib/supabase-browser.ts, types/database.ts
app/api/auth/login-attempt/route.ts
  → @supabase/supabase-js [ext]
components/BFCacheGuard.tsx
  → react [ext], next/navigation [ext]
```
Doctor settings restructured: `clinic-staff/doctor/page.tsx` → split into
  `doctor/doctormanagement/page.tsx` + `doctor/doctorgroup/page.tsx`

## New in rev 5 (2026-06-01)
```
app/(backend)/backend/reports/backoffice/branch-sale/page.tsx
  → lib/supabase-browser.ts, lib/alert-context.tsx, lib/branch-context.tsx
  → reports/_components/report-utils.ts
app/(backend)/backend/reports/backoffice/sale-counselor/page.tsx
  → lib/supabase-browser.ts, lib/alert-context.tsx
  → reports/_components/report-utils.ts
app/(backend)/backend/reports/backoffice/doctor-consult-df/page.tsx
  → lib/supabase-browser.ts, lib/alert-context.tsx
  → reports/_components/report-utils.ts
app/(backend)/backend/reports/backoffice/daily-payment/page.tsx
  → lib/supabase-browser.ts, lib/alert-context.tsx
  → reports/_components/report-utils.ts
```
Removed (pages deleted): general/*, backoffice/{summary,daily,dailypayment,services,commission,staffcommission,doctordf}, accounting/*
Permissions pruned in lib/permissions.ts: REPORT_GENERAL*, REPORT_BACKOFFICE_* sub-perms, REPORT_ACCOUNTING*

## New in rev 4
```
lib/alert-context.tsx        → react [ext], lucide-react [ext]
lib/dashboard-registry.tsx   → react [ext], recharts [ext]
components/DashboardCanvasConfigurator.tsx
  → react [ext], lucide-react [ext]
  → lib/supabase-browser.ts
  → lib/alert-context.tsx
app/layout.tsx               → lib/alert-context.tsx (AlertProvider)
app/(backend)/backend/sales-staff/usermanagement/page.tsx
  → lib/supabase-browser.ts, lib/permissions.ts, lib/alert-context.tsx
  → components/DashboardCanvasConfigurator.tsx
app/(backend)/backend/sales-staff/userrole/page.tsx
  → lib/supabase-browser.ts, lib/dashboard-registry.tsx, lib/alert-context.tsx
app/api/wallet/balance/route.ts
  → lib/supabase-server.ts, @supabase/supabase-js [ext]
```

Convention (rev 4+): every page/route doing DB ops imports `useAlert` and calls
`handleDbError(err, 'context')` on failure paths.


## Legend
```
A → B   A imports from B
[ext]   external package (node_modules)
```

---

## Infrastructure Layer (no internal deps)

```
lib/supabase-browser.ts       → @supabase/ssr [ext]
lib/supabase-server.ts        → @supabase/ssr [ext], next/headers [ext]
lib/supabase.ts               → lib/supabase-browser.ts
lib/permissions.ts            → lib/supabase-browser.ts
lib/sku-helpers.ts            → (none — pure utils)
types/database.ts             → (none — generated types)
types/index.ts                → (none — legacy types)
```

---

## Context / State Layer

```
lib/branch-context.tsx
  → react [ext]
  → lib/supabase-browser.ts
  → types/database.ts  (Tables<'branches'>)
```

---

## Middleware

```
middleware.ts
  → lib/supabase-server.ts
```

---

## App Shell

```
app/layout.tsx
  → next/font/google [ext]
  → app/globals.css

app/page.tsx
  → next/navigation [ext]  (redirect)
```

---

## Auth Route Group

```
app/(auth)/layout.tsx
  → (no internal imports)

app/(auth)/login/page.tsx
  → react [ext]
  → next/navigation [ext]
  → lib/supabase-browser.ts

app/(auth)/select-portal/page.tsx
  → react [ext]
  → next/navigation [ext]
  → lib/supabase-browser.ts
  → lib/permissions.ts
```

---

## Backend Route Group

```
app/(backend)/layout.tsx
  → react [ext]
  → next/navigation [ext]
  → lib/supabase-browser.ts
  → lib/permissions.ts
  → lib/branch-context.tsx

app/(backend)/backend/page.tsx
  → next/navigation [ext]

app/(backend)/backend/approvals/page.tsx
  → react [ext]
  → lib/supabase-browser.ts
  → lib/branch-context.tsx

app/(backend)/backend/branches/page.tsx
  → react [ext]
  → lib/supabase-browser.ts

app/(backend)/backend/sales-staff/page.tsx
  → react [ext]
  → lib/supabase-browser.ts

app/(backend)/backend/users/page.tsx
  → react [ext]
  → lib/supabase-browser.ts
  → lib/permissions.ts

-- Reports
app/(backend)/backend/reports/general/sales/page.tsx
app/(backend)/backend/reports/general/daily/page.tsx
app/(backend)/backend/reports/backoffice/summary/page.tsx
app/(backend)/backend/reports/backoffice/daily/page.tsx
app/(backend)/backend/reports/backoffice/services/page.tsx
app/(backend)/backend/reports/accounting/payments/page.tsx
app/(backend)/backend/reports/special/customers/page.tsx
  → react [ext]
  → lib/supabase-browser.ts

app/(backend)/backend/reports/backoffice/staffcommission/page.tsx
app/(backend)/backend/reports/backoffice/doctordf/page.tsx
  → react [ext]
  → lib/supabase-browser.ts
  → xlsx [ext]

-- SKU pages
app/(backend)/backend/skus/[kind]/page.tsx
  → react [ext]
  → lib/supabase-browser.ts
  → lib/sku-helpers.ts

app/(backend)/backend/skus/[kind]/new/page.tsx
  → react [ext]
  → lib/supabase-browser.ts
  → lib/sku-helpers.ts

app/(backend)/backend/skus/[kind]/categories/page.tsx
app/(backend)/backend/skus/[kind]/groups/page.tsx
app/(backend)/backend/skus/[kind]/types/page.tsx
app/(backend)/backend/skus/[kind]/units/page.tsx
app/(backend)/backend/skus/service/task-groups/page.tsx
app/(backend)/backend/skus/service/tasks/page.tsx
  → react [ext]
  → lib/supabase-browser.ts

-- Settings
app/(backend)/backend/settings/clinic-staff/therapist/page.tsx
app/(backend)/backend/settings/clinic-staff/doctor/page.tsx
app/(backend)/backend/settings/clinic-staff/agency/page.tsx
app/(backend)/backend/settings/complimentary-types/page.tsx
app/(backend)/backend/settings/payment-channels/page.tsx
  → react [ext]
  → lib/supabase-browser.ts
```

---

## Frontend Route Group

```
app/(frontend)/layout.tsx
  → react [ext]
  → next/navigation [ext]
  → lib/supabase-browser.ts
  → lib/permissions.ts
  → lib/branch-context.tsx

app/(frontend)/frontend/page.tsx
  → lib/branch-context.tsx

app/(frontend)/frontend/members/new/page.tsx
  → react [ext]
  → lib/supabase-browser.ts

app/(frontend)/frontend/customers/page.tsx
  → react [ext]
  → lib/supabase-browser.ts
  → lib/branch-context.tsx

app/(frontend)/frontend/opd/page.tsx
  → react [ext]
  → lib/supabase-browser.ts

app/(frontend)/frontend/job-orders/page.tsx
  → react [ext]
  → lib/supabase-browser.ts
  → lib/branch-context.tsx
  → lib/permissions.ts
  → app/(frontend)/frontend/job-orders/CommissionModal.tsx

app/(frontend)/frontend/job-orders/CommissionModal.tsx
  → react [ext]
  → lib/supabase-browser.ts

-- POS
app/(frontend)/frontend/pos/pos-types.ts
  → types/database.ts

app/(frontend)/frontend/pos/page.tsx
  → react [ext]
  → lucide-react [ext]
  → lib/supabase-browser.ts
  → lib/branch-context.tsx
  → lib/permissions.ts
  → app/(frontend)/frontend/pos/pos-types.ts
  → app/(frontend)/frontend/pos/components/MemberPickerModal.tsx
  → app/(frontend)/frontend/pos/components/StaffModal.tsx
  → app/(frontend)/frontend/pos/components/BranchModal.tsx
  → app/(frontend)/frontend/pos/components/ConsultModal.tsx
  → app/(frontend)/frontend/pos/components/PaymentModal.tsx
  → app/(frontend)/frontend/pos/components/SalesAgencyModal.tsx

app/(frontend)/frontend/pos/components/BranchModal.tsx
  → react [ext]
  → app/(frontend)/frontend/pos/pos-types.ts

app/(frontend)/frontend/pos/components/ConsultModal.tsx
  → react [ext]
  → lib/supabase-browser.ts
  → app/(frontend)/frontend/pos/pos-types.ts

app/(frontend)/frontend/pos/components/MemberPickerModal.tsx
  → react [ext]
  → lib/supabase-browser.ts
  → app/(frontend)/frontend/pos/pos-types.ts

app/(frontend)/frontend/pos/components/PaymentModal.tsx
  → react [ext]
  → app/(frontend)/frontend/pos/pos-types.ts

app/(frontend)/frontend/pos/components/SalesAgencyModal.tsx
  → react [ext]
  → lucide-react [ext]
  → app/(frontend)/frontend/pos/pos-types.ts

app/(frontend)/frontend/pos/components/StaffModal.tsx
  → react [ext]
  → lucide-react [ext]
  → app/(frontend)/frontend/pos/pos-types.ts
```

---

## API Routes

```
app/api/auth/log-login/route.ts
  → lib/supabase-server.ts
  → next/headers [ext]

app/api/auth/change-password/route.ts
  → lib/supabase-server.ts
  → next/headers [ext]

app/api/admin/users/route.ts
  → lib/supabase-server.ts
  → next/headers [ext]

app/api/approvals/confirm/route.ts
  → lib/supabase-server.ts
  → next/headers [ext]
  → lib/permissions.ts

app/api/job-orders/route.ts
  → lib/supabase-server.ts
  → next/headers [ext]
  → lib/permissions.ts

app/api/job-orders/[id]/route.ts
  → lib/supabase-server.ts
  → next/headers [ext]
  → lib/permissions.ts
```

---

## Dependency Fan-out (most imported → least)

| File | Imported by |
|------|-------------|
| `lib/supabase-browser.ts` | All page files, all POS modals, branch-context, CommissionModal, import pages, StorageDataModal (~40+) |
| `lib/supabase-server.ts` | All API routes (7) |
| `app/(frontend)/frontend/pos/pos-types.ts` | pos/page.tsx + 6 POS components (7) |
| `lib/permissions.ts` | (backend)/layout, (frontend)/layout, users/page, select-portal, job-orders/page, customers/page, API routes → 9 |
| `lib/branch-context.tsx` | (backend)/layout, (frontend)/layout, dashboard, customers, job-orders, pos/page → 6 |
| `lib/sku-helpers.ts` | skus/[kind]/page, skus/[kind]/new/page, import/service-type → 3 |
| `lib/alert-context.tsx` | All pages that do DB ops (~40+) |
| `lib/report-queue.ts` | All 13 report pages (13) |
| `lib/import-helpers.ts` | import/hn, import/service-type → 2 |
| `lib/member-helpers.ts` | members/new, import/hn → 2 |
| `lib/member-form-shared.tsx` | members/new → 1 |
| `types/database.ts` | pos-types.ts, branch-context.tsx, StorageDataModal → 3 |

---

## Circular Dependency Check
None detected. All imports flow: pages → lib → external packages.

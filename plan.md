# Plan — Clinic-CRM

## ✅ Completed (Previous Sessions)

### Phase 0–2: Report Infrastructure + Sale-Counselor + Complimentary Reports
### Database P0: POS Atomicity (idempotency_keys, RPC, approvals)
### API & Frontend: /api/pos/save, approvals page Refresh button
### Feature C: Import Template Redesign — 16-col structure, reference sheets, date parser, validation, confirm modal + cascade, product-type & amount-type pages, barcode_id migration

---

## ⚙️ Setup: User Permissions

### `frontend_customers_storage` (Required for Upload button)
- Backend > Manage Users → tick `frontend_customers_storage` ต่อ user
- User จึงเห็นปุ่ม Upload ในการจัดการ Customers ได้

---

## 🔧 Wave 5 — SKU & Bundle Management Overhaul

### Feature A: Category / Group / Type CRUD Enhancement
Scope: `app/(backend)/backend/skus/[kind]/categories/page.tsx` + groups + types (same files for bundle)

**A1 — Edit Modal** (all 6 files: 3 SKU [kind] + 3 Bundle)
- Add Edit button next to status badge
- Modal form: name, parent selector, status toggle
- Save → DB update → reload

**A2 — Dropdown Label Fix**
- Groups dropdown: show category name only → `Injection` (remove code prefix)
  - Currently: `BC001 — Injection`
- Types dropdown: show `Category - Group` format → `Injection - Botox`
  - Currently: `ST001 · Botox (Injection)`
- Bundle Groups dropdown: same fix (`code — name` → name only)
- Bundle Types dropdown: must also load categories to build `Category - Group` label

**A3 — Table Column Update**
- Groups table: reorder → Unique ID | Category | Group | Status (already done in Bundle Groups ✓)
- Types table: Unique ID | Group | Type | Status (already done in Bundle Types ✓)
- SKU [kind] groups table: confirm Category column shows name only (not `unique_code · name`)

**A4 — Bulk Create** (textarea, no limit on rows)
- Textarea: one item name per line (unlimited rows — no 10-item cap)
- Category bulk: no parent needed, just names
- Group bulk: select Category first, then paste N group names
- Type bulk: select Group first, then paste N type names
- Auto-generate codes sequentially per existing pattern
- Submit → parse → validate → batch insert → reload

**A5 — Pagination** (10 items/page)
- Reasoning: performance + readability for large lists
- State: `page`, `pageSize = 10`, `totalCount`
- Query: client-side slice (data already loaded) or `.range()` if list is large
- UI: "Page X / Y (Z items)" + Prev / Next buttons
- All 9 pages: 3 SKU [kind] (categories/groups/types) + 3 Bundle + (units if applicable)

---

### Feature B: Bundle Navigation Restructure
Scope: `app/(backend)/backend/bundle/page.tsx`, `app/(backend)/layout.tsx`

**B1** — Move Bundle Management: create `/bundle/management/page.tsx` (move from current `/bundle/page.tsx`)
**B2** — Create new `/bundle/page.tsx` wrapper with 4 nav buttons:
  - Bundle Category → `/backend/bundle/categories`
  - Bundle Group → `/backend/bundle/groups`
  - Bundle Type → `/backend/bundle/types`
  - Bundle Management → `/backend/bundle/management`
**B3** — Update sidebar nav: "Bundle" link → `/backend/bundle` (wrapper), show 4 sub-items on expand

---

---

## 📋 Implementation Order

1. **A5** Pagination (simple, unblocks all pages)
2. **A2** Dropdown labels (pure UI, no DB change)
3. **B1–B3** Bundle navigation (small, isolated)
4. **A1** Edit modal (6 files, medium)
5. **A4** Bulk create (6 files, medium)
6. **A3** Table column cleanup (verify/fix)
7. **C3** Date parser utility
8. **C1** Template headers + sample rows
9. **C2** Reference sheets (needs DB fetch at download)
10. **C4** Validation updates
11. **C5** Confirmation modal + cascade logic
12. **C6** Product + Amount import

---

## 🐛 Issues Found in Junior's Code (fix during implementation)

| File | Issue | Fix |
|---|---|---|
| `bundle/groups/page.tsx:72` | Dropdown shows `code — name` (`BC001 — Injection`) | Show name only |
| `bundle/types/page.tsx:72` | Dropdown shows `code — name` for groups; no category context | Load cats, show `Category - Group` |
| `bundle/types/page.tsx:9` | `BundleGroup` type missing `category_id` field | Add `category_id` for join |
| All bundle pages | `(sb as any)` cast — bypasses TS type safety | Use typed Supabase client |
| `import/service-type` | `doImport()` runs immediately — no confirmation | Add C5 modal |
| `import/service-type` | Only 10 columns — missing date/status/visibility/remark | C1 expansion |
| `[kind]/categories` | Single-item create only, no bulk | Add A4 bulk textarea |
| All CRUD pages | No pagination — loads full list | Add A5 pagination |

---

## ✅ Acceptance Checklist

### Feature A
- [ ] Edit modal works on all 6 pages (3 SKU + 3 Bundle)
- [ ] Group dropdown shows category name only
- [ ] Type dropdown shows "Category - Group"
- [ ] Bulk create: unlimited rows, auto-generates codes
- [ ] Pagination: 10/page, Prev/Next, shows page count

### Feature B
- [ ] Bundle wrapper page with 4 buttons
- [ ] Sidebar links correctly
- [ ] Management page at new path `/backend/bundle/management`

### Feature C
- [ ] Template has 16 columns (A–P), order correct
- [ ] Reference sheets downloaded with template (live DB data)
- [ ] Date parser: all 4 input formats handled
- [ ] All columns trimmed before validation
- [ ] Confirmation modal shows new Cat/Group/Type with checkboxes
- [ ] Cascade skip works (uncheck Category → children skipped)
- [ ] Product-type + Amount-type updated

### General
- [ ] Build passes (`npm run build`)
- [ ] No new `(sb as any)` casts added

---

## 🔧 Wave 6 — User Management + Dashboard Config Fixes — ✅ DONE

> ✅ D1 dashboard-config API (RLS fix) + D2 password ≥6 + red border (page+API) + E1 เลือก/เอาออกทั้งหมด + E2 เพิ่มทั้งหมด/ล้าง Canvas + F1 ลบ HN/OPD ออกจาก Dashboard children

### Feature D: Fix RLS + Password Validation (usermanagement)
Scope: `app/api/admin/dashboard-config/route.ts` (CREATE), `components/DashboardCanvasConfigurator.tsx`, `app/(backend)/backend/sales-staff/usermanagement/page.tsx`

**D1 — Fix RLS on `user_dashboard_overrides`**
- Root cause: `DashboardCanvasConfigurator` ใช้ browser Supabase client (JWT ของ user ที่ login) → insert rows ที่มี `user_id` = คนอื่น → RLS block
- สร้าง `POST /api/admin/dashboard-config` ใช้ `createAdminClient()` (service role, bypass RLS)
- Body: `{ userId, roleId, allowedDashboardIds: string[], canvas: { dashboardId, sortOrder }[] }`
- ทำ 3 steps: update `users.role_id` → delete+insert `user_dashboard_overrides` → delete+insert `user_dashboard_layouts`
- Mirror pattern: `/api/admin/users/route.ts` (createAdminClient)
- Update `DashboardCanvasConfigurator.save()` → เรียก fetch API แทน direct sb.from(...)

**D2 — Password Validation + Red Border (Create User modal)**
- เปลี่ยน minimum password: 7 → 6 ตัว (label + validation)
- เพิ่ม `touched: boolean` state — false จนกว่ากดปุ่มสร้าง
- เปลี่ยนปุ่มสร้าง: ไม่ disabled → กดได้ตลอด → ถ้า `!createValid` → set `touched=true` แล้ว return
- `inpCls(invalid: boolean)` helper: ถ้า invalid + touched → `border-red-500 bg-red-50`
- Fields ที่ validate: full_name, username (≥5), password (≥6), default_branch_id

---

### Feature E: Dashboard Configurator — Bulk Select/Clear
Scope: `components/DashboardCanvasConfigurator.tsx`

**E1 — Phase A: Select All / Deselect All**
- ปุ่ม "เลือกทั้งหมด" → set `allowedDashboardIds` = `new Set(poolDashboards.map(d => d.id))`
- ปุ่ม "เอาออกทั้งหมด" → set `allowedDashboardIds` = `new Set()` + clear canvas
- วางไว้ใน header ของ checkbox list (Phase A section)

**E2 — Phase B: Add All / Clear Canvas**
- ปุ่ม "เพิ่มทั้งหมด" → เพิ่ม `availableToAdd` ทั้งหมดเข้า canvas
- ปุ่ม "ล้าง Canvas" → `setCanvas([])`
- วางไว้ใน header ของ Phase B panel

---

### Feature F: ลบ Dashboard Sub-permissions จาก Users Page
Scope: `lib/permissions.ts`

**F1 — Remove `backend_dashboard_hn` + `backend_dashboard_opd` from FEATURE_CHILDREN**
- `FEATURE_CHILDREN.backend_dashboard` เปลี่ยนเป็น: `['backend_dashboard_revenue_branch', 'backend_dashboard_revenue_seller']`
- ลบ `backend_dashboard_hn: 'backend_dashboard'` และ `backend_dashboard_opd: 'backend_dashboard'` ออกจาก `FEATURE_PARENT`
- คง constants + labels ไว้ (ไม่กระทบ code อื่น) — ลบแค่ mapping
- เหตุผล: Dashboard ที่ user เห็นกำหนดผ่าน usermanagement แล้ว ไม่ต้องตั้งที่ users page

---

## 🔧 Wave 7 — Approvals Stability Audit (Multi-User) — ✅ DONE ทั้งหมด

> ✅ G1 reject API + G2 RPC error checks + G3 CC/CP scope + G4 claim-first (ไม่เผาเลขเอกสารแล้ว) + G5 wallet balance guard (DB migration) + G6 badge event + refresh strip + G7 409 handling + G8 useAlert + G9 load gen counter + G10 confirm dialog

> Audit โดยไล่ code: `approvals/page.tsx`, `api/approvals/confirm/route.ts`, `api/approvals/pending-count/route.ts`, `layout.tsx`

### 🔴 CRITICAL

**G1 — reject() ไม่มี status guard + ไม่ผ่าน API**
- `approvals/page.tsx:284-290`: reject ยิง `supabase.from('transactions').update({status:'cancelled'}).eq('id', id)` ตรงจาก browser
- ไม่มี `.eq('status','pending_approval')` → race: ถ้า user A กดอนุมัติ + user B กดปฏิเสธพร้อมกัน รายการที่ confirmed แล้ว (wallet หัก/top-up แล้ว) จะถูกเปลี่ยนเป็น cancelled → เงินหายแต่รายการถูกยกเลิก
- ไม่เช็ค branch isolation, ไม่เช็ค CC/CP scope, ไม่บันทึก rejected_by, error ไม่ถูกเช็ค
- **Fix**: สร้าง `POST /api/approvals/reject` — mirror pattern จาก confirm/route.ts: requireApprover + branch check + atomic claim `.eq('status','pending_approval').select('id')` → 409 ถ้าแพ้ race + บันทึก rejected_by/rejected_at

**G2 — RPC errors ถูกกลืนเงียบใน confirm**
- `confirm/route.ts:163,183,194`: `rpc_populate_service_balance`, `rpc_wallet_topup`, `rpc_wallet_deduct` — ไม่เช็ค error เลย
- ถ้า wallet deduct fail → transaction confirmed แต่เงินมัดจำไม่ถูกหัก (เงินรั่ว)
- **Fix**: เช็ค error ทุก RPC; ถ้า fail หลัง claim แล้ว → log + return error พร้อม flag ให้รู้ว่า partial (รายการ confirmed แล้วแต่ step หลังพัง) — อย่างน้อยต้องไม่เงียบ

**G3 — CC/CP scope ไม่ถูกบังคับฝั่ง confirm API**
- `requireApprover()` เช็คแค่ "มี CC หรือ CP อย่างใดอย่างหนึ่ง" — ไม่เช็คว่า contract_no ของ transaction ตรงกับสิทธิ์
- User ที่มีแค่ CP ยิง API ตรงก็อนุมัติ CC ได้
- **Fix**: ใน confirm (+ reject ใหม่) เช็ค prefix `contract_no` กับสิทธิ์ CC/CP ของ approver

### 🟡 HIGH

**G4 — Doc number รั่วเมื่อแพ้ race**
- `confirm/route.ts:132-136`: `generateNo` (invoice + receipt) รันก่อน atomic claim
- 2 คนกดอนุมัติพร้อมกัน → คนแพ้เผาเลขไป 2 เลข → เลขกระโดด (invoice/receipt เป็นเอกสารภาษี เลขข้ามไม่ดี)
- **Fix**: ย้าย claim ขึ้นก่อน (claim ด้วย placeholder หรือ claim → generate → update เลข) หรือยอมรับ gap แล้ว document ไว้

**G5 — Wallet TOCTOU**
- เช็ค balance (line 122-130) ก่อน claim — 2 transactions ของ member เดียวกันอนุมัติพร้อมกัน ผ่านเช็คทั้งคู่
- ปลอดภัยจริงต่อเมื่อ `rpc_wallet_deduct` เช็ค balance ภายใต้ FOR UPDATE lock อีกชั้น — **ต้อง verify RPC ใน DB ว่า re-check + reject ถ้าติดลบ**

**G6 — Badge "รออนุมัติ" ค้าง (poll 60s)**
- `layout.tsx:325`: `setInterval(fetchCount, 60_000)` — อนุมัติแล้ว badge ค้างนานสุด 60s
- **Fix** (จากแผนก่อนหน้า): CustomEvent `approvals-refresh` — page dispatch หลัง approve/reject, layout listen แล้ว fetchCount ทันที + refetch ตอน window focus (`visibilitychange`)

### 🟢 MEDIUM

**G7 — รายการ stale ระหว่าง 2 approvers**
- A อนุมัติแล้ว B ยังเห็นรายการค้าง → B กดอนุมัติ → ได้ 409 alert
- **Fix**: เมื่อได้ 409 → auto `load()` refresh list ทันที (ตอนนี้ load() ถูกเรียกอยู่แล้ว แต่ message ควรเป็น "รายการนี้ถูกดำเนินการแล้ว กำลังรีเฟรช")

**G8 — `alert()` browser dialog**
- `approvals/page.tsx:278`: ใช้ native `alert()` — block UI thread, ไม่ตรง pattern `useAlert` ที่มีอยู่
- **Fix**: เปลี่ยนเป็น `useAlert` context

**G9 — load() ไม่มี request cancellation**
- สลับ tab/filter เร็วๆ → responses กลับ out-of-order → data เก่าทับใหม่
- **Fix**: ใช้ generation counter (`const gen = ++loadGen.current; ... if (gen !== loadGen.current) return`)

**G10 — reject ไม่มี confirmation dialog**
- กดปุ่ม "ปฏิเสธ" ทำงานทันที ไม่มี confirm — กดพลาด = ยกเลิกรายการขาย
- **Fix**: เพิ่ม confirm modal ก่อน reject

### Implementation Order (Wave 7)
1. **G1** reject API (critical, data integrity)
2. **G2** RPC error checks ใน confirm
3. **G3** CC/CP scope ใน confirm + reject
4. **G5** verify `rpc_wallet_deduct` balance re-check ใน DB
5. **G6** badge event-driven refresh (รวมกับ plan รีเฟรชปุ่ม approvals เดิม)
6. **G7+G8+G10** UX: 409 handling, useAlert, confirm dialog
7. **G4** doc number gap (ตัดสินใจ: ยอมรับ gap หรือ restructure)
8. **G9** load generation counter

### Acceptance (Wave 7)
- [ ] Reject ผ่าน API + atomic claim + audit fields
- [ ] กดอนุมัติ+ปฏิเสธพร้อมกัน → ฝั่งแพ้ได้ 409, data ไม่พัง
- [ ] RPC fail → error ขึ้น ไม่เงียบ
- [ ] CP-only user อนุมัติ/ปฏิเสธ CC ไม่ได้ (ทดสอบยิง API ตรง)
- [ ] Badge sidebar อัปเดตทันทีหลัง approve/reject
- [ ] Build ผ่าน

---

## 🔧 Wave 8 — Report Builder: Group-By / Summary Mode — ✅ IMPLEMENTED (รอ user ทดสอบ UI)

> ✅ H1 `lib/report-aggregation.ts` (aggregateRows + bkkDateKey + compositeKey, ทดสอบผ่าน 3 เคส) + H2 mode toggle + dimension picker (max 3, เรียงตามลำดับเลือก) + summary table + Grand Total + H3 SavedConfig v2 (mode/groupBy, backward compatible) + H4 export XLSX ตาม mode
> ⚠️ Deviation จากแผน: H1 "caller must dedupe" ขัดแย้งตัวเอง (perf_value หาย ถ้า dedupe) → แก้ด้วย dual aggregation: perf_value sum จาก full rows, measures อื่น sum จาก deduped rows แล้ว merge ด้วย compositeKey — บันทึกใน memory แล้ว
> Build ผ่าน; ยังไม่ได้ทดสอบ UI ใน browser (ต้อง login)

Scope: `app/(backend)/backend/reports/customize/page.tsx` (480 บรรทัด, มี FIELDS 23 คอลัมน์ + SavedConfig localStorage อยู่แล้ว)

### Current Structure
- **FIELDS** (บรรทัด 55-79): 23 fields grouped เป็น 6 groups (ธุรกรรม, สินค้า, มูลค่า, พนักงาน, การคำนวณ, การชำระ)
- **Numeric columns** (auto-sum): subtotal, discount, net_amount, payment_cash, payment_deposit, perf_value
- **Cash Ratio** (percentage): แสดงเป็น % (ไม่ต้อง sum)
- **SavedConfig** (บรรทัด 96): `{ name, columns, roleFilter }` — ไม่มี `mode`, `groupBy` ยัง
- **V4Row type** (บรรทัด 16-42): แต่ละ row = 1 staff ของ 1 item (duplicate rows per item × staff)
- **getDisplayRows()** (บรรทัด 85-93): dedupe rows ตาม item_id ถ้า columns ไม่มี STAFF_KEYS
  - `STAFF_KEYS` = role, staff_name, share_pct, cash_ratio, perf_value
  - ถ้า groupBy มี staff_keys → use full rows; ถ้าไม่มี → dedupe

### Concept
เพิ่มโหมด **"สรุป (Group By)"** ข้างโหมดรายละเอียดเดิม — aggregate ฝั่ง client จาก rows ที่ fetch แล้ว (ไม่ต้องแก้ query)

- **Dimensions** (เลือกได้ 1–3 ตามลำดับ): วันที่คีย์ (รายวัน), Role, พนักงาน, ช่องทางชำระ, Category, Group, Type
- **Measures**: numeric columns auto-SUM + COUNT รายการ
  - SUM: perf_value, net_amount, payment_cash, payment_deposit, subtotal, discount
  - COUNT: display rows
  - ⚠️ ถ้า groupBy ไม่มี staff_keys → ต้อง dedupe ก่อน sum (ไม่งั้น staff duplicate นับซ้ำ)
- **Data flow**:
  1. User เลือก dimensions → set `groupBy: string[]`
  2. Click "Run Query" → fetch rows เหมือนเดิม
  3. useMemo aggregate: `aggregateRows(getDisplayRows(rows, showColumns), groupBy)`
  4. Render summary table: dims ซ้าย + sums ขวา
  5. Footer: Grand Total แถวสุดท้าย

### H1 — Aggregation Engine (Phase 1)
**File:** `lib/report-aggregation.ts` (new)

```typescript
interface AggregatedRow {
  dims: Record<string, string>  // { created_at: "2026-06-13", role: "Sales" }
  sums: Record<string, number>  // { perf_value: 5000, net_amount: 10000, ... }
  count: number                 // จำนวน display rows
}
function aggregateRows(rows: V4Row[], groupKeys: string[]): AggregatedRow[]
```

**Logic:**
- Iterate rows, build composite key จาก groupKeys values (delimiter: `|`)
  - `created_at` → format `YYYY-MM-DD` (BKT timezone)
  - Others → string value ตรงๆ
- For each key: accumulate `FIELD_MAP[k]?.numeric === true` columns
- Return sorted by dims (order: first-seen)

**Caller must dedupe:**
- ถ้า `groupBy` ไม่มี staff_keys → pass `getDisplayRows(rows, columns)` เป็น input
- ถ้า `groupBy` มี staff_keys (role/staff_name) → pass raw `rows` (ไม่ dedupe, perf_value ต้องใช้ staff rows)

**Edge cases:**
- Empty groupKeys → Grand Total (single row, all dims empty string)
- Null dims → key `""`
- Empty rows → return `[]`

### H2 — UI: Mode Toggle + Dimension Picker (Phase 1)
**State additions:**
```typescript
const [mode, setMode] = useState<'detail' | 'summary'>('detail')
const [groupBy, setGroupBy] = useState<string[]>([])
```

**UI Changes:**
1. **Mode toggle** (ข้างปุ่ม "Run Query"):
   - Radio/buttons: `รายละเอียด | สรุป`
   - ซ่อน/แสดง dimension picker ตาม mode

2. **Dimension picker** (ปรากฏเมื่อ mode='summary'):
   - Dropdown/chips เลือก dimension 1–3 ตัว
   - Available: created_at, role, staff_name, payment_channel, category_name, group_name, type_name
   - UI: chips (add/remove buttons) เรียงตามลำดับที่เลือก

3. **Summary table** (ปรากฏเมื่อ mode='summary' + searched):
   - Left columns: dims (ตามลำดับ groupBy)
   - Right columns: numeric sums (auto จาก columns picker ของ detail mode)
   - Footer: Grand Total row (ถ้า groupBy.length > 0)
   - useMemo: `aggregateRows(getDisplayRows(rows, columns), groupBy)`

4. **Export button**: show ตาม mode ที่ active

### H3 — SavedConfig v2 (Phase 2)
**Update SavedConfig interface:**
```typescript
interface SavedConfig {
  name: string
  columns: string[]
  roleFilter: string
  mode?: 'detail' | 'summary'      // NEW — optional, default 'detail'
  groupBy?: string[]                // NEW — optional, default []
}
```

**Backward compatible:**
- Load old config (ไม่มี mode, groupBy) → default `mode='detail', groupBy=[]`
- Persist on save → include all 5 fields

### H4 — Export CSV ของ Summary view (Phase 2)
- Summary export: aggregate data table (dims + sums)
- Detail export: current logic (unchanged)
- ปุ่ม export เดิม → check mode → call appropriate export function

### Implementation Order
1. **H1** `lib/report-aggregation.ts` — write aggregateRows() + unit test (3 cases)
2. **H2** customize/page.tsx UI (mode toggle + dimension picker + summary table)
3. **H3** SavedConfig v2 (update interface + load/persist logic)
4. **H4** Export CSV for summary mode

### Acceptance
- [ ] aggregateRows([], []) → Grand Total row
- [ ] aggregateRows(rows, ['created_at']) → ยอดต่อวัน ไม่ duplicate จาก staff duplication
- [ ] aggregateRows(rows, ['created_at', 'role']) → perf_value + net_amount แยก role ถูกต้อง
- [ ] UI: Toggle detail/summary ทำงาน
- [ ] UI: Dimension picker เลือก 1–3 ตัว, reorder ตามลำดับ
- [ ] Config เก่า (ไม่มี mode/groupBy) load → default detail mode
- [ ] Export detail → XLSX row detail
- [ ] Export summary → XLSX aggregated table
- [ ] Build ผ่าน

---

## 🔧 Wave 9 — Receipt Printing (ใบเสร็จรับเงิน) — ✅ DONE (I1–I5)

> ✅ I1 ตาราง receipt_settings + bucket receipt-assets (migration) + I2 หน้าตั้งค่าใบเสร็จ (upload/URL logo) + I3 lib/baht-text.ts (ทดสอบผ่าน 6 เคส) + I4 หน้า print A4 + I5 ปุ่ม Print Receipt (ซ่อน CP)
> ที่อยู่: trim ทุกส่วนก่อน join ด้วย space ตามที่กำหนด
> ✅ J1 A4 live preview ในหน้าตั้งค่า + J2 ลบ logo เก่าจาก storage เมื่อ upload ใหม่/ลบ (เพิ่ม DELETE policy) + J3 รับชำระเป็น/Receive : ... รวม cell ชิดซ้าย + J4 บาทถ้วน 2 ภาษา (bahtTextEN ทดสอบผ่าน) + J5 ลด font ตาราง text-xs

> Template อ้างอิง: ภาพใบเสร็จ SLC (logo บน → ข้อมูลบริษัท → หัว "ใบเสร็จรับเงิน (Receipt)" → ข้อมูลลูกค้า → ตารางรายการ → สรุปเงิน → รับชำระ → บาทถ้วน → ลายเซ็นล่าง)

### I1 — DB: ตาราง `receipt_settings`
- Columns: `id`, `logo_url text`, `company_name text`, `company_address text`, `phone text`, `tax_id text`, `branch_label text` (เช่น "สำนักงานใหญ่"), `updated_at`
- Single-row settings (global) — migration ผ่าน Supabase MCP
- Logo: รองรับ 2 ทาง — upload เข้า Supabase Storage (bucket `receipt-assets`, public) หรือวาง external URL ตรงๆ

### I2 — หน้าตั้งค่าใบเสร็จ: `app/(backend)/backend/settings/receipt/page.tsx`
- อยู่ใต้หมวด ตั้งค่า POS (sidebar เดียวกับ payment-channels) — permission `BACKEND_FEATURES.POS_SETTINGS`
- Form: Logo (upload file → Storage หรือกรอก URL + preview), ชื่อบริษัท, ที่อยู่บริษัท, เบอร์โทร, เลขผู้เสียภาษีอากร, สาขา
- Save → upsert `receipt_settings`
- Mirror pattern: `settings/payment-channels/page.tsx`

### I3 — `lib/baht-text.ts` — แปลงตัวเลขเป็นข้อความไทย
- `bahtText(4995) → 'สี่พันเก้าร้อยเก้าสิบห้าบาทถ้วน'` รองรับสตางค์ 2 ตำแหน่ง
- Pure function + unit-testable

### I4 — หน้า Print: `app/(backend)/backend/approvals/receipt/[id]/page.tsx`
- เปิด new tab → render ใบเสร็จ → ปุ่ม Print (`window.print()`) + print CSS (`@media print` ซ่อนปุ่ม, A4)
- **Data mapping:**
  | ช่องในใบเสร็จ | Source |
  |---|---|
  | Logo + บริษัท + ที่อยู่ + โทร + Tax ID + สาขา | `receipt_settings` |
  | รหัส/ID | `members.member_code` |
  | ชื่อ-สกุล/Name | `members.first_name + last_name` |
  | เลขที่/No. | `transactions.receipt_no` |
  | ที่อยู่/Address | ประกอบจาก `members.address_no/moo/lane/road/tambon/amphoe/province/zip` — ว่างถ้าไม่มี |
  | เบอร์ติดต่อ | `members.phone` → fallback `phone_alt` → ว่าง |
  | Tax ID ลูกค้า | `members.id_number` (เลขบัตร 13 หลัก หรือ Passport) |
  | วันที่ | `transactions.created_at` (วันที่ขาย, รูปแบบ DD/MM/YY พ.ศ.) |
  | ตาราง: Code | `transaction_items.sku_id` → `skus.service_id` (ดึง join) |
  | ตาราง: Description | `transaction_items.sku_name` |
  | ตาราง: Unit | `qty` |
  | ตาราง: Price/หน่วย | `unit_price` |
  | ตาราง: Amount | `subtotal` |
  | รวมเป็นเงิน/Total | SUM(subtotal) |
  | ส่วนลด (Discount) | `transactions.discount` |
  | เงินมัดจำ (Deposit) | SUM(`transaction_payments.amount` where `channel_type='wallet'`) |
  | จำนวนเงินรวมทั้งสิ้น/Net | Total − Discount − เงินมัดจำ |
  | รับชำระเป็น/Receive | `transaction_payments.channel_name` (non-wallet, join ', ') |
  | บาทถ้วน/Baht | `bahtText(Net)` + รวม/Total = Net ช่องเดียวกัน |
  | พนักงานขาย/Salesperson | `transactions.created_by` → `users.full_name` |
  | แคชเชียร์/Cashier | `transactions.approved_by` → `users.full_name` |
- หมายเหตุคงที่: ข้อความ refund policy ตาม template (hardcode ได้ก่อน)

### I5 — ปุ่ม Print Receipt ใน approvals
- `approvals/page.tsx` แท็บ "อนุมัติแล้ว" expanded section — ปุ่ม "🖨 Print Receipt" ขวาของ "แก้ไขวันทำรายการ"
- `window.open('/backend/approvals/receipt/' + tx.id)`
- **ซ่อนปุ่มถ้า `contract_no` ขึ้นต้น 'CP'** (Complimentary ไม่มีใบเสร็จ)

### Implementation Order
1. I1 migration + I3 bahtText (อิสระ ทำพร้อมกันได้)
2. I2 settings page
3. I4 print page
4. I5 ปุ่มใน approvals

### Acceptance
- [ ] ตั้งค่า logo (upload + URL), บริษัท, ที่อยู่, โทร, Tax ID, สาขา ได้
- [ ] ใบเสร็จแสดงครบทุกช่องตาม mapping + layout ตรง template
- [ ] เงินมัดจำแสดงเฉพาะเมื่อจ่ายด้วย wallet
- [ ] บาทถ้วนภาษาไทยถูกต้อง (รวมสตางค์)
- [ ] CP ไม่มีปุ่ม Print
- [ ] พิมพ์ A4 สวยงาม ปุ่มไม่ติดออกมา
- [ ] Build ผ่าน

---

## 📋 Future Backlog (P3+)

| Feature | Status | Note |
|---|---|---|
| Real-time subscriptions | 📋 Backlog | Supabase `.on('*')` for transaction/wallet push. **Alert if requested.** |
| Optimistic lock (approval) | 📋 Backlog | `updated_at` version check. Low priority. |
| TypeScript types sync | 📋 Optional | Run `generate_typescript_types` if needed. |

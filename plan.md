# Plan — Security & Bug Audit (Clinic-CRM)

> สถานะ: **AUDIT / รวบรวมช่องโหว่ — ยังไม่แก้** (รอคุยกันก่อนว่าจะแก้อะไร ลำดับไหน)
> วันที่: 2026-06-15 · ตรวจจาก source + Supabase live advisor (project `zyvcxjtdzunswefdzfvh`)
> (Wave 1–18 features เสร็จ + commit แล้ว — ดู git log)

---

## ส่วนที่ 1 — ลำดับการตรวจสอบ (จัดเป็นส่วนๆ)

ไล่จากผลกระทบสูง→ต่ำ:

1. **Database authorization (RLS + RPC grants)** — ฐานความปลอดภัยทั้งระบบ client ใช้ anon key ตรงจาก browser
2. **API routes (auth/permission gate)** — `app/api/**` 14 routes
3. **Auth flow** — login, change-password, brute-force guard, session
4. **Client-side direct DB writes** — 67 client files, 114 insert/update/delete
5. **Secrets & config** — env, next.config, security headers
6. **File storage** — Supabase Storage buckets
7. **Dependencies** — known CVE
8. **Performance** — middleware, query waterfalls, bundle

---

## ส่วนที่ 2 — ช่องโหว่ที่พบ (ลิสต์เป็นข้อ)

### [CRITICAL] 1. RLS policy เป็น `true` ทั้งระบบ
หลักฐาน: Supabase security advisor → **69 ตาราง** ติด `rls_policy_always_true` (USING/WITH CHECK = `true`).
RLS "เปิด" แต่ policy อนุญาตทุก authenticated user → ระบบสิทธิ์ (`lib/permissions.ts`) เป็นแค่ UI gate, bypass ได้ผ่าน REST ตรงด้วย anon key ที่ฝังใน bundle.
- 1a. **Privilege escalation** — `user_permissions` เขียนได้จาก client (`app/(backend)/backend/users/page.tsx:127` upsert ตรง). user ใดก็ลบ permission rows ตัวเอง → `loadUserPermissions()` คืน set ว่าง → ระบบตีเป็น **super admin** (logic "zero rows = super admin") หรือ grant feature ใดให้ตัวเองก็ได้
- 1b. **Financial fraud** — `transactions`, `transaction_items`, `transaction_payments`, `deposit_wallets`, `service_balance`, `skus` แก้ได้ตรง → แก้ราคา/ยอด wallet/สถานะ ข้าม approval
- 1c. **PII ลูกค้า** — `members`, `customer_edit_logs`, `opd_visits` อ่าน/แก้ได้ทุก user ข้ามสาขา
- 1d. **Audit tampering** — `user_login_logs`, `user_change_logs`, `transaction_date_edit_logs` เขียน/แก้ได้จาก client

### [CRITICAL] 2. RPC การเงินเรียกได้โดย `anon` (ไม่ต้อง login)
หลักฐาน: advisor → 12 `anon_security_definer_function_executable`. SECURITY DEFINER + grant anon ผ่าน `/rest/v1/rpc/`:
- `rpc_wallet_topup`, `rpc_wallet_deduct` → เติม/หักยอด wallet โดยไม่ login
- `rpc_void_transaction`, `rpc_convert_transaction` → void/convert ข้าม API gate ทั้งหมด
- `rpc_service_balance_lock`, `rpc_service_balance_qty_update`, `next_doc_no`, `next_sequence`
→ คนมีแค่ public anon key (เปิด JS ดูได้) ยิง RPC ตรงได้ ข้าม auth + branch isolation + permission ทุกชั้น

### [HIGH] 3. next.config ปิด type/lint check ตอน build
`next.config.ts`: `typescript.ignoreBuildErrors: true` + `eslint.ignoreDuringBuilds: true` → bug type error / lint หลุดขึ้น prod เงียบๆ

### [HIGH] 4. ไม่มี security headers / CSP
`next.config.ts` ว่าง ไม่มี `headers()` → ไม่มี CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy → เสี่ยง clickjacking/XSS pivot

### [HIGH] 5. xlsx 0.18.5 — dependency CVE
`xlsx@0.18.5` มี Prototype Pollution + ReDoS (GHSA) ไม่มี fix ใน npm registry version → ย้าย CDN build หรือเปลี่ยน lib

### [MEDIUM] 6. login-attempt — PostgREST `.or()` filter injection
`app/api/auth/login-attempt/route.ts:54` `.or(\`email.eq.${email},ip_address.eq.${ip}\`)` ต่อ string จาก input (username) เข้า filter ตรง → username แต่งอักขระ (`,` `)` `*`) ทำ filter เพี้ยน/ข้าม brute-force counter

### [MEDIUM] 7. POS save ไม่เช็ค permission
`app/api/pos/save/route.ts` เช็คแค่ "login แล้ว" ไม่เช็ค `frontend_pos` → authenticated user ใดก็สร้าง transaction ได้

### [MEDIUM] 8. wallet/balance — IDOR
`app/api/wallet/balance/route.ts` รับ `member_id` ตรง ไม่เช็คสิทธิ์เห็น member นั้น → ดู wallet ของ member ใดก็ได้

### [MEDIUM] 9. public bucket `receipt-assets` list ได้
advisor → `public_bucket_allows_listing`. bucket public + policy SELECT กว้าง → list/โหลดไฟล์ใบเสร็จทั้งหมด (member-storage เป็น private + signed URL — OK)

### [MEDIUM] 10. Rate limit เป็น in-memory ต่อ instance
`middleware.ts` rate bucket เก็บใน Map → บน Vercel serverless แต่ละ invocation แยก instance → กันได้ไม่จริง

### [LOW] 11. function_search_path_mutable (11 ฟังก์ชัน)
SECURITY DEFINER ไม่ pin `search_path` (รวม `rpc_pos_save`) → เสี่ยง search_path hijack

### [LOW] 12. leaked-password protection ปิด
Supabase Auth ไม่เช็ค HaveIBeenPwned

### [LOW] 13. idempotency_keys RLS เปิดแต่ไม่มี policy
client อ่านไม่ได้ (server ใช้ service role — ใช้งานปกติ) แค่ inconsistent

### [LOW] 14. edit-date เขียนทับ `transactions.created_at`
`app/api/approvals/edit-date/route.ts` overwrite created_at จริง (มี log) — by design แต่วันที่ key-in เดิมหายจากตัว row

---

## ส่วนที่ 3 — Performance

- **P1.** `middleware.ts` ยิง `auth.getUser()` + query `users.last_login_at` ทุก request → latency + DB load ทุกหน้า
- **P2.** Client components 67 ไฟล์ query Supabase ตรง หลายจุดเป็น sequential waterfall (`approvals/confirm` loop ยิง query ราย item)
- **P3.** `ignoreBuildErrors` ทำให้ dead/แตก code หลุด bundle
- **P4.** ไม่มี security headers → ตั้ง caching ปลอดภัยไม่ได้
- **P5.** bundle: `xlsx`, `recharts` โหลดเต็ม — ควร dynamic import เฉพาะหน้าที่ใช้

---

## ===== EXEC: ข้อ 1+2 ซอยย่อย (กำลังทำ) =====

**หลักการกันพัง:** เฟสนี้ล็อกเฉพาะ **WRITE** — `SELECT` เปิด `to authenticated using(true)` ไว้ทั้งหมด
→ reads/reports/67 ไฟล์ไม่พัง · service_role (admin client ใน API) bypass RLS เสมอ → API ไม่พัง
สิทธิ์อ้างอิงจาก `user_permissions` จริงผ่าน SQL helper `app_has(feature)` (mirror `lib/permissions.ts`)

ข้อเท็จจริงจาก mapping: client **ไม่เขียน** transactions/transaction_*/deposit_*/service_balance/invoices/receipts/users เลย
client เขียนแค่: config (sku/bundle/staff/payment/branch), customer (members/opd/storage), `user_permissions`(1), `role*`(sales page)

### Batch A — RPC grants + helpers (breakage ~0) ✅ APPLIED 2026-06-15
- [x] A1. `00_helpers.sql` + `00b` — `app_is_super()` (null-safe), `app_has()`, `app_branch()` · revoke anon
- [x] A2. `01_rpc_grants.sql` — REVOKE PUBLIC/anon + grant ตาม role: financial RPC = service_role only; numbering/quota = authenticated+service_role → **ปิดรูข้อ 2 (anon เรียก wallet/void)** ✅ verified
- [x] A3. helpers pin `search_path = public` (definer fns) — ข้อ 11 บางส่วน

### Batch B — RLS identity/authz (breakage ต่ำ) ✅ APPLIED 2026-06-15
- [x] B0. (code) `/api/admin/users` POST: bootstrap `user_permissions` insert → admin client
- [x] B1. `02_rls_identity.sql` — `user_permissions` write=`backend_users` (**ปิด privilege escalation ข้อ 1a**) ✅ verified · `roles`/`role_dashboards` write=`backend_sales_staff` · `user_dashboard_*`/`user_change_logs` read-only client
- [ ] B2. ทดสอบบน UI: หน้า users ตั้งสิทธิ์ได้ / login ปกติ (ยังไม่รัน — รอผู้ใช้ทดสอบหรือ start preview)

### Batch C — RLS financial ✅ APPLIED 2026-06-15
- [x] C0. (code) ย้าย direct write → admin client:
      `approvals/confirm` (transactions claim+stamp, transaction_consult), `approvals/reject` (transactions),
      `approvals/edit-date` (transactions), `auth/log-login` (users, user_login_logs),
      `admin/users` (users insert+update, user_change_logs insert, bootstrap user_permissions)
- [x] C1. `03_rls_financial.sql` — deny client write (read open): transactions, transaction_*, deposit_wallets, deposit_transactions, service_balance, invoices, receipts, contracts*, discount_approvals, users, commission_* ✅ verified
- [x] C2. `job_order*` write=`app_has('frontend_job_order')` ✅ verified
- [ ] C3. ทดสอบ (ดู section "วิธีทดสอบ" ล่างสุด)

### Batch D — RLS config/master ✅ APPLIED 2026-06-15 (`04_rls_config_customer.sql`)
- [x] D1. sku*, sku_units, sku_service_tasks, service_task* → sku **OR** import perms (`app_has_any`) — กัน import page พัง
- [x] D2. bundle* → `backend_bundle`
- [x] D3. clinic_staff, doctor_group*, agencies → `backend_sales_staff`
- [x] D4. payment_channel*, complimentary_types, dropdown_configs, receipt_settings, payment_methods → `backend_pos_settings`
- [x] D5. branches → `backend_branches`
- [x] D6. dashboards → `backend_sales_staff` · user_discount_tiers → `backend_sales_staff` (`05`)

### Batch E — RLS customer/PII ✅ APPLIED 2026-06-15 (`04`)
- [x] E1. members → create **OR** edit **OR** import_hn ; customer_edit_logs → `frontend_customers_edit`
- [x] E2. member_storage_* → `frontend_customers_storage`
- [x] E3. opd_visits, opd_visit_*, opd_records → `frontend_opd`

### Batch (cleanup) — `05_rls_remaining.sql` ✅ APPLIED
- [x] sequences, user_login_logs → client read-only (ปิด audit tampering ข้อ 1d)
- [x] ตรวจ: ไม่เหลือ always-true WRITE policy แล้ว (verified)

### Batch F — SELECT scoping ตามสาขา ✅ APPLIED 2026-06-15 (`06_rls_branch_scope.sql`)
Rule (พี่ยืนยัน): cross-branch = `backend_report_backoffice` / `backend_report_special` / `backend_customer_management` / `backend_customer_convert` (+ zero-perm super) · ที่เหลือ = สาขาตัวเอง (`default_branch_id`)
- [x] helper `app_can_see_branch(branch_id)` (super OR carve-out perm OR own branch)
- [x] scope ตรง branch_id: transactions, transaction_branches, contracts, job_orders, opd_visits
- [x] scope ลูกผ่าน EXISTS→parent: transaction_items/payments/consult, job_order_items/doctors/therapists/item_tasks/commissions, opd_records/visit_invoices/visit_notes/visit_job_orders/visit_transactions
- [x] (code) edit-date อ่าน tx → admin client (กัน RLS ซ่อน cross-branch จาก editor)
- [x] verified: transactions=`app_can_see_branch`, members=`true`(เปิด)
- **residual (ตั้งใจเปิด):** `members` read เปิดทุกสาขา — POS member-picker + convert ต้องหา member ข้ามสาขา · `service_balance`/`deposit_wallets` เปิด (member-owned ไม่มี branch_id) · ถ้าต้องการปิด member PII ข้ามสาขาในอนาคต = decision แยก

> ทุก migration มี ROLLBACK comment (สร้าง policy `true` กลับ) · ยิงเข้า DB ทีละ batch + ทดสอบ

---

## 🧪 วิธีทดสอบ (บอก User ตอนจบ — ต้องทดสอบบน UI จริงหลัง deploy)

Batch A+B+C apply เข้า prod DB แล้ว + แก้โค้ด API หลายไฟล์ → **ต้อง deploy โค้ดใหม่ก่อนทดสอบ** (ไม่งั้น API เวอร์ชันเก่ายังเขียนด้วย authenticated client → จะโดน RLS block)

**Deploy ก่อน:** `git add -A && git commit && push` → รอ Vercel deploy เสร็จ

### 1. Flow การเงินหลัก ✅ TESTED 2026-06-15
- [x] **POS save**: สร้างบิล 016 (cancelled), 017 (confirmed) ✅
- [x] **Approve**: 017 approved → invoice `IVBKK20260600011`, receipt `PIBKK20260600006`, wallet deduct 3,510 ✅
- [x] **Reject**: 016 rejected by admin1234 → status `cancelled` ✅
- [x] **Void**: 011 voided by admin1234 15:27 → wallet refund 130 ✅
- [x] **Convert**: 003 converted by admin1234 → convert pool +100 ✅
- [x] **Edit date**: 017 06-15→06-14 by admin1234, log round 1 ✅
- [x] **Login**: admin1234 last_login 15:36 UTC (22:36 ไทย) ✅

### 2. Job Order / OPD (ใช้สิทธิ์ frontend_job_order)
- [x] สร้าง JO ใหม่ (user ที่มีสิทธิ์ frontend_job_order) → สำเร็จ + ตัด service balance
- [x] เปิด/complete JO + commission → บันทึก task ได้ (JOHQ20260600005) ✅ TESTED 2026-06-16
- [x] OPD: สร้าง visit + แนบ JO/transaction → ทำงานปกติ ✅ verified DB 2026-06-16

### 3. จัดการ User / สิทธิ์ (ใช้สิทธิ์ backend_users / backend_sales_staff)
- [x] หน้า Users: สร้าง user ใหม่ → สำเร็จ (celined1, irene1) ✅ TESTED 2026-06-16
- [x] ตั้ง/แก้ permission ของ user → บันทึกได้ 49 perms each ✅ verified DB
- [x] แก้โปรไฟล์ user (ชื่อ/สาขา/active) → บันทึก + มี change log ✅ verified DB
- [x] Role / Dashboard override → บันทึกได้ ✅ TESTED 2026-06-16
- [x] Privilege escalation blocked → RLS policy `app_has('backend_users')` on ALL writes ✅ verified DB

### 3.5 Config/Master + Customer (Batch D/E — ใช้สิทธิ์ backend/frontend ตรงตาราง)
- [ ] SKU: เพิ่ม/แก้ SKU + category/group/type/unit (ผู้มีสิทธิ์ `backend_sku_*`) → บันทึกได้
- [ ] **Import**: import HN (`backend_import_hn`), import service/product/amount (`backend_import_*`) → ยังทำงาน (gate เป็น OR กับ import perm)
- [ ] Bundle (`backend_bundle`), Payment channel/Complimentary (`backend_pos_settings`), Branches (`backend_branches`), Clinic staff/Doctor group/Agency (`backend_sales_staff`) → บันทึกได้
- [ ] Member: สร้างสมาชิกใหม่ (`frontend_create_member`) + แก้ข้อมูลลูกค้า (`frontend_customers_edit`) → บันทึก + มี edit log
- [ ] Storage: อัปโหลด/ลบรูปลูกค้า (`frontend_customers_storage`) → ทำได้
- [ ] OPD: สร้าง visit/แนบ purpose/JO/transaction (`frontend_opd`) → ทำได้

### 3.6 Branch scoping (Batch F — read ข้ามสาขา)
- [ ] user สาขา A (มีแค่ General Report / Approval / POS) → เห็น transaction/JO/OPD **แค่สาขา A** (เลือกสาขาอื่นใน report = ว่าง ถูกต้อง)
- [ ] user มี **Backoffice Report** หรือ **Special Report** → เห็น report **ทุกสาขา** ✅
- [x] **Convert + Void** → cross-branch ✅ FIXED 2026-06-16 (deployed `app_can_see_branch` โดน overwrite เหลือ own-branch → คืน carve-out + เพิ่ม `backend_customer_void`; ลบ branch filter ใน CustomerTxManager + void/route.ts)
- [ ] **Approve/Reject** สาขาตัวเอง → ปกติ · super admin (zero-perm) → เห็นทุกสาขา
- [ ] POS: ค้นหา member (member-picker) → ยังเจอ member ทุกสาขา (members เปิดไว้) ✅

### 4. ทดสอบความปลอดภัย (ต้อง "ทำไม่ได้") ✅ TESTED 2026-06-16
- [x] **anon RPC**: `has_function_privilege('anon', ...)` = false ทุกตัว (wallet_topup/deduct/void/convert: anon=f, auth=f, service_role only) ✅
- [x] **Privilege escalation**: user `pinkgalaxy` (ไม่มี backend_users) insert `user_permissions` ตัวเอง → `new row violates row-level security policy` ✅ BLOCKED
- [x] **Direct financial write**: user ธรรมดา `update transactions` → rows=0 (RLS USING filter) ✅ BLOCKED

### ถ้าพบ error "row violates row-level security" หลัง deploy
= ยังมี client/API ที่เขียนตารางนั้นด้วย authenticated client ที่ตกหล่น → แจ้ง path/ตาราง จะ (ก) ย้าย write นั้นไป admin client หรือ (ข) เพิ่ม write policy ตามสิทธิ์ที่เหมาะสม

### Rollback ฉุกเฉิน
ถ้าพังหนัก: รัน ROLLBACK comment ท้ายไฟล์ `sql/security/0X_*.sql` (สร้าง policy `true` กลับ) แล้ว revert commit

---

## ค้าง (ยังไม่ทำ)
- **Batch D** (config/master RLS) · **Batch E** (customer/PII RLS) · **Batch F** (SELECT branch scoping)
- ข้ออื่นจาก audit: #3 next.config, #4 CSP headers, #5 xlsx CVE, #6 filter injection, #7 pos perm, #8 wallet IDOR, #9 bucket, #10 rate-limit, #12 leaked-pw

# Data Flow Report — Clinic CRM
> จัดทำ: 2026-06-02 | อัปเดต: 2026-06-15 (Wave 17) | วัตถุประสงค์: mapping field ที่ user กรอกในแต่ละหน้า → DB table/column สำหรับ Report

---

## สารบัญ

1. [Frontend — สร้าง HN (สมาชิกใหม่)](#1-frontend--สรางhn)
2. [Frontend — ลูกค้า (แก้ไขข้อมูล)](#2-frontend--ลูกคา-แกไขขอมูล)
3. [Frontend — POS (ขาย)](#3-frontend--pos-ขาย)
4. [Frontend — Job Orders (ตัดบริการ)](#4-frontend--job-orders-ตัดบริการ)
5. [Frontend — OPD (เข้าพบ)](#5-frontend--opd-เขาพบ)
6. [Backend — อนุมัติรายการ](#6-backend--อนุมัติรายการ)
7. [Backend — สาขา](#7-backend--สาขา)
8. [Backend — SKU (บริการ/สินค้า/วงเงิน)](#8-backend--sku-บริการสินคาวงเงิน)
9. [Backend — Category / Group / Type / Unit](#9-backend--category--group--type--unit)
10. [Backend — Task Groups & Tasks](#10-backend--task-groups--tasks)
11. [Backend — คลินิกสตาฟ (หมอ/เทอราพิสต์/เอเจนซี่)](#11-backend--คลินิกสตาฟ)
12. [Backend — Doctor Groups & Rates](#12-backend--doctor-groups--rates)
13. [Backend — ช่องทางชำระเงิน & Complimentary Types](#13-backend--ชองทางชำระเงิน--complimentary-types)
14. [Backend — Sales Staff & Roles](#14-backend--sales-staff--roles)
15. [Backend — User Permissions](#15-backend--user-permissions)

---

## 1. Frontend — สร้าง HN

**URL:** `/frontend/members/new`  
**Action:** INSERT

### Table: `members`

| Field ที่กรอก | Column | ประเภท | หมายเหตุ |
|---|---|---|---|
| ประเภท (ไทย/ต่างชาติ) | `nationality_type` | `'thai'` \| `'foreign'` | |
| ชื่อ | `first_name` | text | required |
| ชื่อกลาง | `middle_name` | text | optional |
| นามสกุล | `last_name` | text | required |
| ชื่อเล่น | `nickname` | text | optional |
| เพศ | `gender` | `'male'` \| `'female'` | required |
| วัน/เดือน/ปีเกิด (ค.ศ.) | `date_of_birth` | date `YYYY-MM-DD` | optional |
| เลขบัตรประชาชน / พาสปอร์ต | `id_number` | text | required |
| สัญชาติ | `nationality` | text | required |
| เบอร์โทรหลัก | `phone` | text `+66XXXXXXXXX` | optional |
| เบอร์โทรสำรอง | `phone_alt` | text `+66XXXXXXXXX` | optional |
| Email | `email` | text | optional |
| Line ID | `line_id` | text | optional |
| Facebook | `facebook` | text | optional |
| บ้านเลขที่ | `address_no` | text | optional |
| ซอย/ตรอก | `address_lane` | text | optional |
| หมู่ | `address_moo` | text | optional |
| ถนน | `address_road` | text | optional |
| ตำบล/แขวง | `address_tambon` | text | optional |
| อำเภอ/เขต | `address_amphoe` | text | optional |
| จังหวัด | `address_province` | text | optional |
| รหัสไปรษณีย์ | `address_zip` | text 5 หลัก | optional |
| โรคประจำตัว | `medical_conditions` | text (comma-separated) | optional |
| แพ้ยา/อาหาร | `allergies` | text (comma-separated) | optional |
| รู้จักจาก | `source_channel` | text | optional |
| นัดผ่านช่องทาง | `appointment_channel` | text | optional |
| หมายเหตุ | `special_remarks` | text | optional |
| สาขา | `branch_id` | uuid → `branches.id` | required |
| — | `member_code` | text auto `CUbranchYYMMDDNNNNN` | auto-gen |
| — | `created_by` | uuid → `users.id` | auto |
| — | `created_by_username` | text | auto |

---

## 2. Frontend — ลูกค้า (แก้ไขข้อมูล)

**URL:** `/frontend/customers`  
**Action:** UPDATE + audit log INSERT

### Table: `members`
> แก้ไขได้ทุก field เดียวกับ [สร้าง HN](#1-frontend--สรางhn)

### Table: `customer_edit_logs`

| Field | Column | หมายเหตุ |
|---|---|---|
| — | `member_id` | uuid |
| — | `changed_by` | uuid → `users.id` |
| — | `field_name` | text ชื่อ column ที่แก้ |
| — | `old_value` | text ค่าก่อน |
| — | `new_value` | text ค่าหลัง |
| — | `created_at` | timestamp |

---

## 3. Frontend — POS (ขาย)

**URL:** `/frontend/pos`  
**Action:** INSERT (pending_approval)

### Table: `transactions`

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| สาขา | `branch_id` | uuid → `branches.id` |
| สมาชิก | `member_id` | uuid → `members.id` (optional) |
| ส่วนลด | `discount` | numeric |
| ยอดรวม | `subtotal` | numeric |
| ยอดสุทธิ | `total` | numeric |
| หมายเหตุ | `notes` | text |
| — | `transaction_no` | auto `TXbranchYYMMDDNNNNN` |
| — | `contract_no` | auto `CC/CPbranchYYMMNNNNN` |
| — | `status` | `'pending_approval'` |
| — | `payment_method` | text (summary) |
| — | `created_by` | uuid |
| — | `created_by_username` | text |

### Table: `transaction_items` (ต่อ 1 รายการใน cart)

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| SKU ที่เลือก | `sku_id` | uuid → `skus.id` |
| | `service_id` | text (sku service_id) |
| | `sku_name` | text |
| | `display_name` | text |
| | `unit` | text |
| | `sku_kind` | `'service'`\|`'product'`\|`'deposit'` |
| ราคา | `unit_price` | numeric |
| จำนวน | `qty` | int |
| | `subtotal` | numeric = price × qty |
| | `net_amount` | numeric (หลังส่วนลด) |
| | `transaction_id` | uuid |

### Table: `transaction_item_staff` (per item — พนักงาน/เอเจนซี่)

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| Staff / Agency | `staff_id` | uuid → `clinic_staff.id` (nullable) |
| | `agency_id` | uuid → `agencies.id` (nullable) |
| | `staff_name` | text |
| | `role` | text |
| สัดส่วน % | `share_pct` | numeric |
| | `transaction_item_id` | uuid |

### Table: `transaction_branches` (แบ่งรายได้ระหว่างสาขา)

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| สาขา | `branch_id` | uuid → `branches.id` |
| สัดส่วน % | `share_pct` | numeric |
| | `transaction_id` | uuid |

### Table: `transaction_consult` (แพทย์ที่ปรึกษา)

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| แพทย์ | `staff_id` | uuid → `clinic_staff.id` |
| สัดส่วน % | `share_pct` | numeric |
| | `transaction_id` | uuid |

### Table: `transaction_payments` (ช่องทางชำระเงิน)

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| ช่องทางชำระ | `payment_channel_id` | uuid → `payment_channels.id` |
| | `channel_name` | text |
| | `channel_type` | `'cash'`\|`'credit'`\|`'transfer'`\|`'wallet'` |
| | `sub_type` | text |
| จำนวนเงิน | `amount` | numeric |
| Complimentary | `is_complimentary` | boolean |
| | `complimentary_type_id` | uuid → `complimentary_types.id` |
| | `complimentary_type_name` | text |
| | `transaction_id` | uuid |

---

## 4. Frontend — Job Orders (ตัดบริการ)

**URL:** `/frontend/job-orders`  
**Action:** INSERT + PATCH (confirm)

### Table: `job_orders`

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| สมาชิก | `member_id` | uuid → `members.id` |
| สาขา | `branch_id` | uuid → `branches.id` |
| — | `job_order_no` | auto |
| — | `status` | `'pending'` → `'confirmed'` |
| — | `confirmed_at` | timestamp (เมื่อ confirm) |
| — | `confirmed_by` | text username |

### Table: `job_order_items` (บริการที่ตัด)

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| บริการ (service_balance) | `service_balance_id` | uuid → `service_balance.id` |
| จำนวนที่ตัด | `qty_used` | int |
| | `job_order_id` | uuid |

### Table: `job_order_therapists` (เทอราพิสต์)

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| เทอราพิสต์ | `staff_id` | uuid → `clinic_staff.id` |
| | `job_order_id` | uuid |

### Table: `job_order_item_tasks` (commission tasks)

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| Task | `task_id` | uuid → `service_tasks.id` |
| Staff | `staff_id` | uuid → `clinic_staff.id` |
| | `staff_role` | `'doctor'`\|`'therapist'` |
| | `task_amount` | numeric |
| | `task_unit` | `'baht'`\|`'percent'` |
| | `commission_mode` | text |
| | `job_order_id`, `job_order_item_id` | uuid |

### Table: `service_balance` (ถูก lock/deduct อัตโนมัติ)

| Column | หมายเหตุ |
|---|---|
| `qty_locked` | เพิ่มเมื่อสร้าง JO |
| `qty_used` | เพิ่มเมื่อ confirm JO |

---

## 5. Frontend — OPD (เข้าพบ)

**URL:** `/frontend/opd`  
**Action:** INSERT + PATCH (void)

### Table: `opd_visits`

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| สมาชิก | `member_id` | uuid → `members.id` |
| | `member_code` | text (snapshot) |
| สาขา | `branch_id` | uuid → `branches.id` |
| วัตถุประสงค์ | `visit_purpose` | `'receipt'`\|`'joborder'`\|`'consult'`\|`'followup'` |
| chief complaint | `chief_complaint` | text |
| หมายเหตุ | `notes` | text |
| เหตุผล void | `void_reason` | text (เมื่อ void) |
| — | `opd_id` | text auto |
| — | `status` | `'active'`\|`'completed'`\|`'void'` |
| — | `created_by_username` | text |
| — | `cancelled_at` | timestamp (เมื่อ void) |

### Table: `opd_visit_transactions` (เชื่อม OPD กับ Transaction)

| Column | หมายเหตุ |
|---|---|
| `opd_visit_id` | uuid |
| `transaction_id` | uuid → `transactions.id` |

---

## 6. Backend — อนุมัติรายการ

**URL:** `/backend/approvals`  
**Action:** PATCH transaction + INSERT service_balance/wallet

### Table: `transactions` (update)

| Field | Column | หมายเหตุ |
|---|---|---|
| — | `status` | `'confirmed'`\|`'cancelled'` |
| — | `invoice_no` | auto |
| — | `receipt_no` | auto (confirmed เท่านั้น) |
| — | `approved_by` | uuid |
| — | `approved_by_username` | text |
| — | `approved_at` | timestamp |

### Table: `service_balance` (สร้างเมื่อ confirm)

| Column | หมายเหตุ |
|---|---|
| `member_id` | |
| `sku_id` | |
| `transaction_item_id` | |
| `qty_total` | จาก qty ใน transaction_items |
| `qty_used` | 0 |
| `qty_locked` | 0 |
| `unit_value` | ราคาต่อหน่วย |

### Table: `deposit_wallets` + `deposit_transactions` (สำหรับ deposit SKU)

| Column | หมายเหตุ |
|---|---|
| `deposit_wallets.balance` | เพิ่มยอด |
| `deposit_transactions.amount` | |
| `deposit_transactions.type` | `'credit'` |

---

## 7. Backend — สาขา

**URL:** `/backend/branches`  
**Action:** INSERT / UPDATE

### Table: `branches`

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| รหัสสาขา | `branch_no` | text |
| Code (3 ตัว) | `code` | text 3 chars |
| ชื่อสาขา | `name` | text |
| ที่อยู่ | `address` | text |
| เลขผู้เสียภาษี | `tax_id` | text |
| เปิดใช้งาน | `is_active` | boolean |

---

## 8. Backend — SKU (บริการ/สินค้า/วงเงิน)

**URL:** `/backend/skus/[kind]/new`  
**kind:** `service` | `product` | `deposit`  
**Action:** INSERT / UPDATE

### Table: `skus`

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| Service ID | `service_id` | text (รหัสบริการ) |
| Internal ID | `internal_id` | text auto-gen |
| ชื่อ (internal) | `name` | text |
| ชื่อที่แสดง | `display_name` | text |
| ประเภทราคา | `price_type` | `'fixed'`\|`'open'` |
| ราคา | `price` | numeric |
| ราคาสูงสุด | `price_max` | numeric (open price) |
| หน่วย | `unit` | text → `sku_units.name` |
| หมวดหมู่ | `category_id` | uuid → `sku_categories.id` |
| กลุ่ม | `group_id` | uuid → `sku_groups.id` |
| ประเภท | `type_id` | uuid → `sku_types.id` |
| เปิดใช้งาน | `is_active` | boolean |
| แสดงใน POS | `is_visible` | boolean |
| แสดงตั้งแต่ | `visible_from` | timestamp |
| แสดงถึง | `visible_until` | timestamp |
| sku kind | `sku_kind` | `'service'`\|`'product'`\|`'deposit'` |

---

## 9. Backend — Category / Group / Type / Unit

### Table: `sku_categories` — `/backend/skus/[kind]/categories`

| Field | Column |
|---|---|
| ชื่อ | `name` |
| Unique Code | `unique_code` |
| Kind | `kind` |
| เปิดใช้งาน | `is_active` |

### Table: `sku_groups` — `/backend/skus/[kind]/groups`

| Field | Column |
|---|---|
| ชื่อ | `name` |
| Unique Code | `unique_code` |
| Kind | `kind` |
| หมวดหมู่ | `category_id` |
| เปิดใช้งาน | `is_active` |

### Table: `sku_types` — `/backend/skus/[kind]/types`

| Field | Column |
|---|---|
| ชื่อ | `name` |
| Unique Code | `unique_code` |
| Kind | `kind` |
| กลุ่ม | `group_id` |
| เปิดใช้งาน | `is_active` |

### Table: `sku_units` — `/backend/skus/[kind]/units`

| Field | Column |
|---|---|
| ชื่อหน่วย | `name` |
| Kind | `kind` |
| ลำดับ | `sort_order` |
| เปิดใช้งาน | `is_active` |

---

## 10. Backend — Task Groups & Tasks

### Table: `service_task_groups` — `/backend/skus/service/task-groups`

| Field | Column |
|---|---|
| ชื่อ Group | `name` |
| เปิดใช้งาน | `is_active` |

### Table: `service_tasks` — `/backend/skus/service/tasks`

| Field | Column | หมายเหตุ |
|---|---|---|
| Task Group | `group_id` | uuid → `service_task_groups.id` |
| ชื่อ Task | `name` | text |
| จำนวน | `amount` | numeric |
| หน่วย | `unit` | `'baht'`\|`'percent'` |
| คำนวณตามจำนวนหมอ | `calc_by_qty_doctor` | boolean |
| คำนวณตามจำนวนเทอราพิสต์ | `calc_by_qty_therapist` | boolean |
| เปิดใช้งาน | `is_active` | boolean |

---

## 11. Backend — คลินิกสตาฟ

### Table: `clinic_staff` — Therapist `/backend/settings/clinic-staff/therapist`

| Field | Column | หมายเหตุ |
|---|---|---|
| ชื่อ | `name` | text |
| Code | `code` | text |
| — | `role` | `'therapist'` fixed |
| ลำดับ | `sort_order` | int |
| เปิดใช้งาน | `is_active` | boolean |

### Table: `clinic_staff` — Doctor `/backend/settings/clinic-staff/doctor`

> เหมือน Therapist แต่ `role = 'doctor'`

### Table: `agencies` — Agency `/backend/settings/clinic-staff/agency`

| Field | Column |
|---|---|
| รหัสเอเจนซี่ | `agency_code` |
| ชื่อ | `first_name` |
| นามสกุล | `last_name` |
| เลขผู้เสียภาษี | `tax_id` |
| ที่อยู่ | `address` |
| เปิดใช้งาน | `is_active` |

---

## 12. Backend — Doctor Groups & Rates

**URL:** `/backend/settings/clinic-staff/doctor/doctorgroup`
**Action:** INSERT / UPDATE

### Table: `doctor_groups`

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| ชื่อกลุ่ม | `name` | text |
| โหมด | `mode` | `'fix_rate'` \| `'by_category'` |
| Consult % หรือ ฿ (default) | `consult_pct` | numeric |
| หน่วย Consult | `consult_unit` | `'pct'` \| `'baht'` |
| DF % หรือ ฿ (default) | `df_pct` | numeric |
| หน่วย DF | `df_unit` | `'pct'` \| `'baht'` |

### Table: `doctor_group_category_rates` (mode = by_category เท่านั้น)

| Field ที่กรอก | Column | หมายเหตุ |
|---|---|---|
| — | `doctor_group_id` | uuid → `doctor_groups.id` |
| หมวด SKU | `category_id` | uuid → `sku_categories.id` |
| Consult value | `consult_value` | numeric |
| หน่วย Consult | `consult_unit` | `'pct'` \| `'baht'` |
| DF value | `df_value` | numeric |
| หน่วย DF | `df_unit` | `'pct'` \| `'baht'` |

> Rate resolution logic (ใช้ในรายงาน doctor-consult / doctor-df):
> 1. มี row ใน `doctor_group_category_rates` ตรง group+category → ใช้ค่านั้น
> 2. ไม่มี → ใช้ `doctor_groups.consult_pct` / `df_pct` (group default)
> 3. unit = `'pct'` → amount = base × val/100 | unit = `'baht'` → amount = val (flat)

---

## 13. Backend — ช่องทางชำระเงิน & Complimentary Types

### Table: `payment_channels` — `/backend/settings/payment-channels`

| Field | Column | หมายเหตุ |
|---|---|---|
| ชื่อ | `name` | text |
| ประเภท | `type` | `'cash'`\|`'credit'`\|`'transfer'`\|`'wallet'` |
| Sub Type | `sub_type` | text |
| ลำดับ | `sort_order` | int |
| เปิดใช้งาน | `is_active` | boolean |

### Table: `complimentary_types` — `/backend/settings/complimentary-types`

| Field | Column |
|---|---|
| ชื่อ | `name` |
| ลำดับ | `sort_order` |
| เปิดใช้งาน | `is_active` |

---

## 14. Backend — Sales Staff & Roles

### Table: `users` — `/backend/sales-staff/usermanagement`

| Field | Column |
|---|---|
| Username | `username` |
| ชื่อ-นามสกุล | `full_name` |
| Email | `email` |
| รหัสพนักงาน | `staff_no` |
| สาขาหลัก | `default_branch_id` |
| Role | `role_id` |
| เปิดใช้งาน | `is_active` |

### Table: `user_permissions` (per user)

| Field | Column |
|---|---|
| Feature | `feature` |
| เปิด/ปิดสิทธิ์ | `granted` |
| | `user_id` |

### Table: `user_change_logs` (audit)

| Column |
|---|
| `user_id`, `changed_by`, `field_name`, `old_value`, `new_value` |

### Table: `roles` — `/backend/sales-staff/userrole`

| Field | Column |
|---|---|
| ชื่อ Role | `name` |
| คำอธิบาย | `description` |

### Table: `role_dashboards`

| Field | Column |
|---|---|
| — | `role_id` |
| Dashboard | `dashboard_id` |

---

## 15. Backend — User Permissions

**URL:** `/backend/users`  
**Action:** READ + UPDATE

### Table: `user_permissions`

| Field | Column |
|---|---|
| Feature toggle (tree) | `feature` |
| เปิด/ปิด | `granted` |
| | `user_id` |

---

## สรุป Tables ทั้งหมดที่ Report สามารถดึงได้

| Table | หน้าที่เขียน | ใช้ทำ Report |
|---|---|---|
| `members` | สร้าง HN, แก้ไขลูกค้า | ข้อมูลลูกค้า, demographics |
| `transactions` | POS, Approvals | ยอดขาย, รายรับ, convert-history, complimentary, void-history |
| `transaction_items` | POS | รายการสินค้า/บริการที่ขาย |
| `transaction_item_staff` | POS | ผลงานพนักงาน/เอเจนซี่, agent report |
| `transaction_branches` | POS | รายได้แบ่งตามสาขา |
| `transaction_consult` | POS | ค่า consult แพทย์ |
| `transaction_payments` | POS | การชำระเงินแต่ละช่องทาง, daily-payment, complimentary |
| `service_balance` | Approvals, JO | balance คงเหลือบริการ (servicebalance report) |
| `job_orders` | Job Orders | การใช้บริการ |
| `job_order_item_tasks` | Job Orders | commission tasks, doctor-df/consult-df |
| `opd_visits` | OPD | การเข้าพบ |
| `clinic_staff` | Settings | ข้อมูลหมอ/เทอราพิสต์ |
| `skus` | SKU form | ข้อมูล SKU |
| `bundles` | Bundle form | bundle code ใน servicebalance report |
| `deposit_wallets` | Approvals | วงเงิน |
| `users` | Sales Staff | ข้อมูลพนักงาน, void-history (voided_by) |
| `branches` | Branches | ข้อมูลสาขา |

## Report Infrastructure (Wave 17 — 2026-06-15)

| ไฟล์ | หน้าที่ |
|---|---|
| `lib/report-queue.ts` | `enqueueReport<T>()` — max 3 concurrent fetches (queue-based); ป้องกัน DB overload |
| `report-utils.ts: todayRange()` | Default date range = Today–Today (แทน currentMonthRange) |
| `report-utils.ts: useReportPage<T>()` | Client-side global search (substring all columns) + pagination (10/25/50/page) |
| `ReportShell.tsx` | Export button = emerald filled; sub-toolbar แสดงหลัง search; pagination footer |

**Data flow ทุก report page (Wave 17):**
```
DB fetch (all rows) → useTableSort (sort) → useReportPage (global search filter → paginate)
                                                              ↓              ↓
                                                        searchFiltered    paged
                                                    (Export + Total)  (Table body)
```

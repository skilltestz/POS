# Page → Database Mapping
Updated: 2026-05-25 (rev 3)

แต่ละหน้าอ่าน/เขียน table อะไรบ้างใน Supabase

---

## Frontend (หน้าใช้งานสำหรับพนักงาน)

### `/frontend` — Dashboard
| Action | Table | Note |
|--------|-------|------|
| โหลด branches | `branches` (r) | via BranchProvider |
| โหลด user default branch | `users` (r) | via BranchProvider |

---

### `/frontend/members/new` — สร้างสมาชิกใหม่
| Action | Table | Note |
|--------|-------|------|
| ตรวจซ้ำ member_code | `members` (r) | |
| สร้างสมาชิก | `members` (w) | INSERT |
| โหลด prefix/nationality | `dropdown_configs` (r) | |
| โหลด user info | `users` (r) | created_by |

---

### `/frontend/customers` — ข้อมูลลูกค้า
| Action | Table | Note |
|--------|-------|------|
| รายการสมาชิก | `members` (r) | search by name/code/phone |
| แก้ไขสมาชิก | `members` (w) | UPDATE |
| Log การแก้ไข | `customer_edit_logs` (w) | |
| ดู editor name | `users` (r) | |

---

### `/frontend/pos` — POS ขาย
| Action | Table | Note |
|--------|-------|------|
| โหลด SKU | `skus` (r) | filter by kind/category/group/type |
| โหลด categories | `sku_categories` (r) | |
| โหลด groups | `sku_groups` (r) | |
| โหลด types | `sku_types` (r) | |
| โหลด branches | `branches` (r) | station branch + revenue split |
| โหลด clinic staff | `clinic_staff` (r) | |
| โหลด payment channels | `payment_channels` (r) | |
| โหลด complimentary types | `complimentary_types` (r) | |
| โหลด agencies | `agencies` (r) | |
| โหลด user info | `users` (r) | default_branch_id, username |
| โหลด permissions | `user_permissions` (r) | |
| ค้นหาสมาชิก | `members` (r) | MemberPickerModal |
| บันทึกบิล | `transactions` (w) | branch_id = station branch, status = pending_approval |
| บันทึกรายการ | `transaction_items` (w) | |
| บันทึก staff per item | `transaction_item_staff` (w) | |
| บันทึกการชำระ | `transaction_payments` (w) | |
| บันทึกแบ่งสาขา | `transaction_branches` (w) | revenue split |
| บันทึก consult | `transaction_consult` (w) | if set |

> **สำคัญ:** `transactions.branch_id` = station branch; `transaction_branches` = revenue branch (อาจต่างกัน)

---

### `/frontend/opd` — OPD Visit
| Action | Table | Note |
|--------|-------|------|
| ค้นหาสมาชิก | `members` (r) | |
| โหลด confirmed TX | `transactions` (r) | status = confirmed |
| โหลด TX items | `transaction_items` (r) | join |
| สร้าง Visit | `opd_visits` (w) | INSERT |
| Void Visit | `opd_visits` (w) | UPDATE status → void |
| Link TX กับ Visit | `opd_visit_transactions` (w) | |
| ดู visits | `opd_visits` (r) | |
| ดู linked TX | `opd_visit_transactions` (r) | |
| โหลด user info | `users` (r) | created_by_username |

---

### `/frontend/job-orders` — Job Order
| Action | Table | Note |
|--------|-------|------|
| โหลด branches | `branches` (r) | dropdown; default = user's default_branch_id |
| ค้นหาสมาชิก | `members` (r) | |
| โหลด service balance | `service_balance` (r) | qty_total - qty_used - qty_locked |
| โหลด SKU names | `skus` (r) | join กับ service_balance |
| โหลด therapists | `clinic_staff` (r) | role = therapist |
| โหลด bundles | `bundles` (r) | |
| โหลด pending JOs | `job_orders` (r) | via API |
| สร้าง JO | `job_orders` (w) | POST /api/job-orders |
| สร้าง JO items | `job_order_items` (w) | |
| บันทึก therapists | `job_order_therapists` (w) | |
| Lock service balance | `service_balance` (w) | qty_locked += qty |
| Confirm JO | `job_orders` (w) | PATCH, status → confirmed |
| Deduct service balance | `service_balance` (w) | qty_used += qty, qty_locked -= qty |
| บันทึก commission tasks | `job_order_item_tasks` (w) | |
| CommissionModal tasks | `sku_service_tasks` (r) | |
| CommissionModal task details | `service_tasks` (r) | |

---

## Backend (หน้า Admin/Manager)

### `/backend/approvals` — อนุมัติบิล
| Action | Table | Note |
|--------|-------|------|
| ดูบิล pending | `transactions` (r) | status = pending_approval |
| ดูบิล confirmed | `transactions` (r) | filter by approved_at |
| ดูบิล rejected | `transactions` (r) | filter by created_at |
| Reject | `transactions` (w) | status → cancelled |
| Approve | via `POST /api/approvals/confirm` | ดู API section |

---

### `/backend/branches` — จัดการสาขา
| Action | Table | Note |
|--------|-------|------|
| รายการสาขา | `branches` (r) | |
| CRUD | `branches` (w) | |
| โหลด created_by | `users` (r) | display only |

---

### `/backend/sales-staff` — จัดการ Sales Staff
| Action | Table | Note |
|--------|-------|------|
| รายการพนักงาน | `users` (r) | via API |
| โหลด branches | `branches` (r) | dropdown |
| CRUD | via `/api/admin/users` | |

---

### `/backend/users` — จัดการสิทธิ์
| Action | Table | Note |
|--------|-------|------|
| รายการ users | `users` (r) | |
| โหลด permissions | `user_permissions` (r) | 0 rows = super-admin |
| บันทึก permissions | `user_permissions` (w) | upsert ALL_FEATURES |

---

### `/backend/reports/general/sales` — รายการขาย (ของฉัน)
| Table | Note |
|-------|------|
| `transactions` (r) | filter by created_by + date range |
| `transaction_items` (r) | join |
| `transaction_payments` (r) | join |

### `/backend/reports/general/daily` — ยอดขายรายวัน (สาขาของฉัน)
| Table | Note |
|-------|------|
| `transactions` (r) | aggregate by date |
| `users` (r) | current user's branch |

### `/backend/reports/backoffice/summary` — สรุปรายสาขา
| Table | Note |
|-------|------|
| `transactions` (r) | aggregate by branch |

### `/backend/reports/backoffice/daily` — ยอดขายรายวัน (ทุกสาขา)
| Table | Note |
|-------|------|
| `transactions` (r) | all branches |

### `/backend/reports/backoffice/services` — ยอดขายรายบริการ
| Table | Note |
|-------|------|
| `transaction_items` (r) | group by sku |
| `transactions` (r) | join |
| `skus` (r) | join |

### `/backend/reports/backoffice/staffcommission` — ค่ามือ Staff (therapist)
| Table | Note |
|-------|------|
| `job_order_item_tasks` (r) | WHERE staff_role = 'therapist' |
| `job_orders` (r) | join |
| `clinic_staff` (r) | join |
| `service_tasks` (r) | join |
| `job_order_items` (r) | join |
| `service_balance` (r) | join |
| `skus` (r) | join |

### `/backend/reports/backoffice/doctordf` — DF แพทย์ (doctor)
| Table | Note |
|-------|------|
| `job_order_item_tasks` (r) | WHERE staff_role = 'doctor' |
| `job_orders` (r) | join |
| `clinic_staff` (r) | join |
| `service_tasks` (r) | join |
| `job_order_items` (r) | join |
| `service_balance` (r) | join |
| `skus` (r) | join |

### `/backend/reports/accounting/payments` — สรุปยอดชำระ
| Table | Note |
|-------|------|
| `transactions` (r) | filter date/branch |
| `transaction_payments` (r) | join |

### `/backend/reports/special/customers` — ข้อมูลลูกค้า
| Table | Note |
|-------|------|
| `members` (r) | export |

---

### `/backend/skus/[kind]` — รายการ SKU
| Action | Table | Note |
|--------|-------|------|
| รายการ SKU | `skus` (r) | |
| โหลด lookups | `sku_categories`, `sku_groups`, `sku_types` (r) | |
| TaskLinkPopup (service only) | `service_tasks`, `service_task_groups`, `sku_service_tasks` (r) | |
| Link/Unlink task | `sku_service_tasks` (w) | INSERT / DELETE |

### `/backend/skus/[kind]/new` — สร้าง/แก้ไข SKU
| Action | Table |
|--------|-------|
| บันทึก | `skus` (w) |
| โหลด lookups | `sku_categories`, `sku_groups`, `sku_types`, `sku_units` (r) |

### `/backend/skus/[kind]/categories`
| Action | Table |
|--------|-------|
| CRUD | `sku_categories` (r,w) |

### `/backend/skus/[kind]/groups`
| Action | Table |
|--------|-------|
| CRUD | `sku_groups` (r,w) |
| Lookup | `sku_categories` (r) |

### `/backend/skus/[kind]/types`
| Action | Table |
|--------|-------|
| CRUD | `sku_types` (r,w) |
| Lookup | `sku_categories`, `sku_groups` (r) |

### `/backend/skus/[kind]/units`
| Action | Table |
|--------|-------|
| CRUD | `sku_units` (r,w) |

### `/backend/skus/service/task-groups` — กลุ่มงาน
| Action | Table |
|--------|-------|
| CRUD | `service_task_groups` (r,w) |

### `/backend/skus/service/tasks` — งาน
| Action | Table |
|--------|-------|
| CRUD | `service_tasks` (r,w) |
| Lookup groups | `service_task_groups` (r) |

---

### `/backend/settings/clinic-staff/therapist`
| Action | Table |
|--------|-------|
| CRUD | `clinic_staff` (r,w) WHERE role = therapist |

### `/backend/settings/clinic-staff/doctor`
| Action | Table |
|--------|-------|
| CRUD | `clinic_staff` (r,w) WHERE role = doctor |

### `/backend/settings/clinic-staff/agency`
| Action | Table |
|--------|-------|
| CRUD | `agencies` (r,w) |

### `/backend/settings/complimentary-types`
| Action | Table |
|--------|-------|
| CRUD | `complimentary_types` (r,w) |

### `/backend/settings/payment-channels`
| Action | Table |
|--------|-------|
| CRUD | `payment_channels` (r,w) |

---

## API Routes

### `POST /api/auth/log-login`
| Table | Action |
|-------|--------|
| `user_login_logs` (w) | INSERT |
| `users` (w) | UPDATE last_login_at |

### `POST /api/auth/change-password`
| Table | Action |
|-------|--------|
| Supabase Auth | update password (no custom tables) |

### `GET/POST/PATCH/DELETE /api/admin/users`
| Table | Action |
|-------|--------|
| `users` (r,w) | CRUD |
| `user_permissions` (r,w) | sync features |
| `user_change_logs` (w) | log field diffs on PATCH |

### `POST /api/approvals/confirm`
| Table | Action |
|-------|--------|
| `user_permissions` (r) | verify backend_approvals |
| `transactions` (r,w) | fetch + update to confirmed |
| `transaction_items` (r) | per-item processing |
| `transaction_payments` (r) | verify totals |
| `users` (r) | approved_by username |
| `service_balance` (w) | INSERT for service items |
| `bundle_items` (r) | expand bundles |
| `deposit_wallets` (r,w) | upsert for deposit items |
| `deposit_transactions` (w) | INSERT credit record |

> **Discount pro-ration:** `transactions.discount` split proportionally by item `net_amount`; remainder assigned to highest-value item → affects `service_balance.unit_value`

### `GET|POST /api/job-orders`
| Table | Action |
|-------|--------|
| `user_permissions` (r) | auth check |
| `job_orders` (r,w) | list / INSERT |
| `job_order_items` (w) | INSERT |
| `job_order_therapists` (w) | INSERT |
| `service_balance` (r,w) | check qty + lock qty_locked |
| `branches` (r) | branch code for JO number |

### `GET|PATCH|DELETE /api/job-orders/[id]`
| Table | Action |
|-------|--------|
| `user_permissions` (r) | auth check |
| `job_orders` (r,w) | fetch / confirm / cancel |
| `service_balance` (r,w) | deduct on confirm / release on cancel |
| `job_order_item_tasks` (w) | INSERT commission records on confirm |

---

## Key Rules & Notes

### Transaction status flow
```
pending_approval → confirmed   (POST /api/approvals/confirm)
pending_approval → cancelled   (Backend reject, direct DB update)
```

### Job Order status flow
```
pending → confirmed   (PATCH /api/job-orders/[id])
pending → cancelled   (DELETE /api/job-orders/[id])
```
JO ค้างเกิน 24 ชม. = ไม่แสดงใน UI (ไม่ auto-delete ใน DB)

### `transactions.branch_id` vs `transaction_branches`
- `transactions.branch_id` = **station branch** (สาขาที่คีย์บิล)  
- `transaction_branches` = **revenue branch(es)** (สาขารับรายได้, อาจต่างกัน)

### `service_balance` สร้างเมื่อไหร่
- สร้างตอน Approve TX เท่านั้น (POST /api/approvals/confirm)
- เฉพาะ `sku_kind = 'service'`
- `unit_value` = (net_amount − discount_share) / qty

### `deposit_wallets` อัปเดตเมื่อไหร่
- ตอน Approve TX ที่มี `sku_kind = 'deposit'`
- `balance += ราคาขาย`

### Super-admin bypass
- `user_permissions` มี 0 rows = user ได้สิทธิ์ทั้งหมดอัตโนมัติ
- ห้าม hard delete users — ใช้ `users.is_active = false` เท่านั้น

### DEPRECATED pages (ควรลบ)
- `app/(backend)/backend/reports/general/services/page.tsx`
- `app/(backend)/backend/reports/backoffice/commission/page.tsx`

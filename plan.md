# Plan — Clinic-CRM

## ✅ All Waves Completed

- **Wave 1–16**: All features implemented and tested

---

## Wave 18 — General Report Section

**วันที่วางแผน:** 2026-06-15  
**สถานะ:** รอตอบคำถามก่อน implement

### Scope

สร้าง report section ใหม่ "General Report" อยู่บนสุดของ sidebar reports (ก่อน Backoffice Report)  
Auto-scope ตาม `user.default_branch_id` — ไม่มี branch picker, ไม่เห็นข้ามสาขา

### รายงานที่จะสร้าง (3 รายการ)

| # | หน้า (general/) | อ้างอิงจาก | Scope Rule |
|---|---|---|---|
| 1 | `branch-sale` | `backoffice/branch-sale` | ล็อค `branch_id` = user's branch; ไม่มี dropdown สาขา |
| 2 | `sale-counselor` | `backoffice/sale-counselor` | ล็อค branch; self-filter TBD (ดูคำถามด้านล่าง) |
| 3 | `daily-payment` | `backoffice/daily-payment` | ล็อค branch เท่านั้น |

### File Structure

```
app/(backend)/backend/reports/general/
├── branch-sale/page.tsx
├── sale-counselor/page.tsx
└── daily-payment/page.tsx
```

### Sidebar (layout.tsx)

เพิ่ม group ใหม่บนสุดใน `buildReportNav()`:

```ts
groups.push({
  label: 'General Report',
  items: [
    { label: 'ยอดขายสาขา',       href: '/backend/reports/general/branch-sale' },
    { label: 'ผลงานพนักงานขาย',   href: '/backend/reports/general/sale-counselor' },
    { label: 'รับชำระเงินรายวัน', href: '/backend/reports/general/daily-payment' },
  ]
})
```

### Implementation Pattern

```
Backoffice: if (selectedBranchId) query = query.eq('branch_id', selectedBranchId)
General:    query = query.eq('branch_id', userBranchId)  ← always apply, no picker
```

All 3 pages ใช้ Wave 17 infrastructure เดิม: `enqueueReport`, `useReportPage`, `todayRange`, `ReportShell`

### Implementation Phases

1. Sidebar + `branch-sale/page.tsx` (verify pattern)
2. `daily-payment/page.tsx` (simple copy)
3. `sale-counselor/page.tsx` (depends on self-filter decision)

---

### ✅ คำตอบที่ได้ (2026-06-15)

1. **Permission**: สร้าง key ใหม่ `backend_report_general`
2. **Self-filter (sale-counselor)**: เห็นแค่ตัวเอง — filter `staff_name` ตาม `user.full_name`
3. **Doctor/Therapist**: ยืนยันตัดออก — แพทย์/therapist ไม่มี username เข้าระบบ; คนที่เข้าดู report ต้องเป็น sales user เท่านั้น

---

### Technical Decisions

**1. Permission `backend_report_general`**

ต้องแก้ไฟล์:
- `lib/permissions.ts` — เพิ่ม key + label + tree (parent: `backend_reports`)
- `app/(backend)/backend/users/page.tsx` — permission tree UI จะ auto-reflect ถ้า FEATURE_LABELS ถูกต้อง

```ts
// lib/permissions.ts
'backend_report_general'  // key ใหม่
// FEATURE_LABELS: 'backend_report_general' → 'General Report'
// FEATURE_CHILDREN: 'backend_reports' → [..., 'backend_report_general']
```

**2. sale-counselor self-filter**

`transaction_item_staff.staff_name` เทียบกับ `user.full_name` (ดึงจาก Supabase session)

```ts
const { data: { user } } = await supabase.auth.getUser()
const { data: profile } = await supabase
  .from('users').select('full_name').eq('id', user.id).single()
// then: filter rows where r.staff_name === profile.full_name
```

Filter ทำ client-side หลัง fetch (ใช้ `useMemo` หรือ filter ก่อนเข้า `useTableSort`)  
ไม่ filter ที่ DB เพราะ `staff_name` เป็น text field ไม่มี index บน user FK

**3. Branch lock pattern**

```ts
// ดึง branch จาก users table (ไม่ใช้ useBranch selector)
const { data: profile } = await supabase
  .from('users').select('default_branch_id').eq('id', user.id).single()
const branchId = profile?.default_branch_id
if (!branchId) { /* แสดง error — user ยังไม่ได้ตั้ง branch */ return }
query = query.eq('branch_id', branchId)  // always apply
```

---

### Implementation Phases (เรียงตามความง่าย)

| Phase | งาน | ไฟล์ที่แก้ |
|---|---|---|
| 1 | เพิ่ม `backend_report_general` ใน permissions | `lib/permissions.ts` |
| 2 | Sidebar — เพิ่ม General Report group | `app/(backend)/layout.tsx` |
| 3 | `general/branch-sale/page.tsx` — branch lock เท่านั้น | NEW |
| 4 | `general/daily-payment/page.tsx` — branch lock เท่านั้น | NEW |
| 5 | `general/sale-counselor/page.tsx` — branch lock + self-filter | NEW |

**รวม 5 tasks, 5 ไฟล์ที่ต้องแก้/สร้าง**

---

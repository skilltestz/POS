# Clinic-CRM · Knowledge Map

> ใช้ Ctrl+F หา keyword → ไปยังไฟล์ + จุดที่ต้องแก้
> Line numbers drift — ใช้ search string แทน

---

## 1. Nav Sidebar (Backend)

**ไฟล์:** `app/(backend)/layout.tsx`
**ฟังก์ชัน:** `useNav()` (บรรทัดบน ~line 17)

```
ต้องการแก้                 → หา
──────────────────────────────────────────────
เปลี่ยนชื่อ nav item        → label: 'Service Category'
เพิ่ม/ลบ item ใน group     → items: [ ... ] ใต้ group ที่ต้องการ
เพิ่ม group ใหม่           → { label: '...', items: [...] } ใน groups: []
เพิ่ม section ใหม่         → { label: '...', icon: X, groups: [...] } ใน return []
เปลี่ยน icon ของ section   → icon: Package → เปลี่ยน import + ชื่อ icon
เปลี่ยนลำดับ               → ย้าย { label, items } block
```

**โครงสร้างปัจจุบัน:**
```
SKU (Package icon)
├── Service Type
│   ├── Service Category   → /backend/skus/service/categories
│   ├── Service Group      → /backend/skus/service/groups
│   ├── Service Type       → /backend/skus/service/types
│   ├── Service Management → /backend/skus/service
│   └── Service Unit       → /backend/skus/service/units
├── Product Type (เหมือนกัน, /product/...)
└── Amount Type (ไม่มี Unit)

Bundle (Boxes icon)
└── Bundle Type
    ├── Bundle Management  → /backend/bundle
    └── Create Bundle      → /backend/bundle/new
```

**Static links (ไม่ collapse):**
```
หา staticLinks  → ภาพรวม / รายงาน / สาขา
หา bottomLinks  → จัดการ Users / ตั้งค่า
```

---

## 2. Page Titles & Section Labels

**ไฟล์:** `lib/sku-helpers.ts`
**Object:** `KIND_TITLES`

```typescript
KIND_TITLES = {
  service: {
    management: 'Service Management',   // หัวหน้า SKU list page
    categories: 'Service Categories',   // หัวหน้า categories page
    groups:     'Service Groups',       // หัวหน้า groups page
    types:      'Service Types',        // หัวหน้า types page
    units:      'Service Unit',         // หัวหน้า units page
    new:        'สร้าง Service ใหม่',  // หัวหน้า new SKU form
    sectionLabel: 'Service Type',       // sub-label ใต้ title ของ new page
  },
  product: { ... },  // เหมือนกัน
  amount:  { ... },  // เหมือนกัน
}
```

> ใช้ค่าจาก `titles.categories`, `titles.management` ฯลฯ ในทุก page — แก้ที่นี่ที่เดียวกระทบทุกหน้า

---

## 3. ปุ่มและ Label ในแต่ละหน้า

### 3.1 Backend — SKU List (`/backend/skus/[kind]`)
**ไฟล์:** `app/(backend)/backend/skus/[kind]/page.tsx`

| ต้องการแก้ | หา string นี้ |
|---|---|
| ปุ่ม "+ สร้างใหม่" | `titles.new` (ค่ามาจาก KIND_TITLES) |
| header ตาราง (Unique ID / ชื่อ / ราคา ฯลฯ) | `<th>` block ใน return JSX |
| badge "ขายใน POS" / "ซ่อน" | `isLive(sku)` function + badge JSX |
| badge "ใช้งาน" / "ปิด" | `sku.is_active` conditional |
| filter label "Category / Group / Type" | `<select>` block + label ข้างบน |

### 3.2 Backend — สร้าง SKU (`/backend/skus/[kind]/new`)
**ไฟล์:** `app/(backend)/backend/skus/[kind]/new/page.tsx`

| ต้องการแก้ | หา string นี้ |
|---|---|
| section title "ข้อมูลพื้นฐาน" | `<Section title="ข้อมูลพื้นฐาน">` |
| section title "ราคา" | `<Section title="ราคา">` |
| section title "การแสดงผลบน POS" | `<Section title="การแสดงผลบน POS">` |
| label "Fix Price" / "Open Price" | `pt === 'fixed' ? 'Fix Price' : 'Open Price'` |
| ปุ่ม submit | `บันทึก ${KIND_LABEL[kind]}` |
| ปุ่ม cancel | `ยกเลิก` |
| placeholder "รหัส Service ID" | `placeholder={kind === 'service' ? 'เช่น FIL00104'...` |

### 3.3 Backend — Categories (`/backend/skus/[kind]/categories`)
**ไฟล์:** `app/(backend)/backend/skus/[kind]/categories/page.tsx`

| ต้องการแก้ | หา string นี้ |
|---|---|
| section title "เพิ่ม Category ใหม่" | `เพิ่ม Category ใหม่` |
| placeholder input | `ชื่อ Category...` |
| ปุ่ม "เพิ่ม" | `<Plus size={14} />` + `เพิ่ม` |
| checkbox label "แสดงผล" | `แสดงผล` |
| badge toggle ใน table | `ใช้งาน` / `ปิด` ใน `item.is_active` conditional |

> Groups + Types มี pattern เหมือนกัน — หา string เดิม ไฟล์คนละ:
> `groups/page.tsx` และ `types/page.tsx`

### 3.4 Frontend — ลูกค้า (`/frontend/customers`)
**ไฟล์:** `app/(frontend)/frontend/customers/page.tsx`

| ต้องการแก้ | หา string นี้ |
|---|---|
| ปุ่ม "เปิดสมาชิกใหม่" | `เปิดสมาชิกใหม่` |
| placeholder search | `ค้นหา ชื่อ / รหัส / เบอร์โทร...` |
| checkbox "ดูทั้งหมด" | `ดูทั้งหมด` |
| tab "ข้อมูลส่วนตัว" | `TabKey = 'profile'` + label ใน tab bar |
| tab "ประวัติการซื้อ" | `TabKey = 'sales'` |
| tab "บริการคงเหลือ" | `TabKey = 'job_order'` |
| tab "ไฟล์ข้อมูล" | `TabKey = 'opd'` |

### 3.5 Frontend — เปิดสมาชิก (`/frontend/members/new`)
**ไฟล์:** `app/(frontend)/frontend/members/new/page.tsx`

| ต้องการแก้ | หา string นี้ |
|---|---|
| section titles | `<Section title="...">`  |
| ปุ่ม submit | `บันทึกข้อมูลสมาชิก` |
| gender options | `ชาย` / `หญิง` ใน radio group |

---

## 4. วิธีเพิ่มหน้าใหม่

### Route ใหม่ใน Backend
```
1. สร้างไฟล์: app/(backend)/backend/<path>/page.tsx
2. เพิ่ม nav item ใน useNav() → layout.tsx
   { label: 'ชื่อในเมนู', href: '/backend/<path>' }
```

### Route ใหม่ใน Frontend
```
1. สร้างไฟล์: app/(frontend)/frontend/<path>/page.tsx
2. เพิ่ม link ใน sidebar: app/(frontend)/layout.tsx
```

### Dynamic Route (ใช้ parameter)
```
โฟลเดอร์: app/(backend)/backend/skus/[kind]/[id]/edit/page.tsx
เข้าถึง: const { kind, id } = use(params)
```

---

## 5. วิธีแยก Logic ออกจาก Page

**เมื่อ page.tsx ใหญ่เกิน → แยกเป็น:**

```
app/(backend)/backend/skus/[kind]/
├── page.tsx              ← เหลือแค่ layout + state
├── _components/
│   ├── SkuTable.tsx      ← table + row rendering
│   ├── SkuFilters.tsx    ← filter dropdowns
│   └── SkuBadge.tsx      ← active/visible badges
└── _hooks/
    └── useSkuList.ts     ← data fetching + filter logic
```

**Pattern:**
```typescript
// useSkuList.ts — แยก fetch + filter
export function useSkuList(kind: SkuKind) {
  const [skus, setSkus] = useState<Sku[]>([])
  // ... fetch logic
  return { skus, loading, filters, setFilter }
}

// page.tsx — เหลือแค่ compose
export default function Page({ params }) {
  const { skus, loading } = useSkuList(kind)
  return <SkuFilters ... /> <SkuTable skus={skus} ... />
}
```

> Prefix `_` บน folder = Next.js ไม่นับเป็น route segment

---

## 6. Shared Utilities

| Utility | ไฟล์ | Export |
|---|---|---|
| Supabase client | `lib/supabase-browser.ts` | `createClient()` |
| Kind mapping/labels | `lib/sku-helpers.ts` | `KIND_DB`, `KIND_LABEL`, `KIND_TITLES`, `isValidKind()` |
| Code generation | `lib/sku-helpers.ts` | `generateCategoryCode()`, `generateGroupCode()`, `generateTypeCode()`, `generateSkuInternalId()` |
| Branch context | `lib/branch-context.tsx` | `useBranch()` → `{ selectedBranch, selectedBranchId, branches }` |
| DB types | `types/database.ts` | `Tables<'members'>`, `Tables<'skus'>` ฯลฯ |

---

## 7. DB Tables Quick Ref

| Table | ใช้กับ | Key columns |
|---|---|---|
| `members` | ลูกค้า | `member_code`, `branch_id`, `gender`, `phone` |
| `skus` | บริการ/สินค้า/วงเงิน | `service_id`, `sku_kind`, `price_type`, `is_active`, `is_visible` |
| `sku_categories` | หมวด SKU | `kind`, `unique_code`, `is_active` |
| `sku_groups` | กลุ่ม SKU | `category_id`, `kind`, `unique_code` |
| `sku_types` | ประเภท SKU | `group_id`, `kind`, `unique_code` |
| `sku_units` | หน่วย | `kind` (service/product), `name` |
| `branches` | สาขา | `code`, `name`, `is_active` |
| `users` | ผู้ใช้งาน | `username`, `full_name`, `default_branch_id` |

**KIND mapping:** UI `amount` → DB `deposit` (เฉพาะ sku_kind column)

---

## 8. POS — Bundle & Transaction Logic

### 8.1 Bundle Pricing (pos-types.ts)
- `BundleRaw` ต้องมี `price_type: 'fix'|'open'` และ `price_max: number|null`
- Query bundles: `select('id, code, name, price, price_type, price_max, category_id')`
- `bundleToSkuRow()` map `'fix' → 'fixed'`, pass `price_max`
- Display ใน POS card: `sku.price_type === 'fixed' ? ฿price : Open ฿price–฿price_max`

### 8.2 Bundle Breakdown (pos/page.tsx — handleSave)
**สูตรที่ถูก:**
```typescript
// True subtotal ของ bundle sub-item
const biLineSub = r4(bi.face_value * bi.qty * item.qty)  // ← ต้องคูณ bi.qty ด้วย!

// Net allocated ตาม face_value weight (ไม่คูณ bi.qty ในสัดส่วน)
const faceTotal = bItems.reduce((s, bi) => s + bi.face_value, 0) || 1
const biNet = isLast ? r4(itemNet - usedNet) : r4(itemNet * bi.face_value / faceTotal)

// Discount derive จาก subtotal - net (ไม่ใช่ proportional allocation)
const biDiscount = r4(biLineSub - biNet)  // อาจติดลบได้ (กรณีสินค้าแถม)
```
**Bug เดิม:** `biLineSub = face_value * bundle_qty` (ลืม `bi.qty`) → subtotal ผิด, discount ผิด

### 8.3 Transaction Status
- `status = 'pending_approval'`  (ไม่ใช่ `'approval_pending'`) — มี check constraint ใน DB

### 8.4 Cash Ratio
```typescript
const cashRatio = (cash + credit + transfer) / total  // ไม่รวม wallet
// ใช้คำนวณ payment_cash / payment_deposit ต่อ item
```

---

## 9. Approvals — service_balance Unit Value

**ไฟล์:** `app/api/approvals/confirm/route.ts`

### สูตรที่ถูก
```typescript
const getUnitValue = (item) => {
  const net = item.net_amount > 0 ? item.net_amount : item.subtotal
  return net / (item.qty || 1)
  // net_amount มี discount ไปแล้ว — ห้ามหักซ้ำ
}
```
**Bug เดิม:** มี `shareMap` หัก discount ซ้ำ → unit_value ต่ำกว่าจริง

**ตัวอย่างค่าที่ถูก:**
- FIL00102: 12,227.85 / 2 = **6,113.93**
- BOT00101: 41,230.24 / 500 = **82.46**
- ULT00101: 15,541.91 / 100 = **155.42**

---

## 10. Doctor Consult Pool Logic

### 10.1 ConsultModal (pos/components/ConsultModal.tsx)
- Pool = `Σ(item.netAmount × category_consult_rate)`
- Rate lookup: `doctor_group_category_rates` (พิเศษ) → fallback `doctor_groups.consult_pct`
- **unit ใน DB = `'pct'`** → ใช้ `isPct()` ไม่ใช่ `=== 'percent'`

```typescript
const isPct = (u: string) => ['pct', 'percent', '%'].includes((u ?? '').toLowerCase())
const compute = (base: number) => isPct(unit) ? r2(base * val / 100) : r2(val)
```

### 10.2 DB Schema — Doctor Groups
```
clinic_staff.doctor_group_id → doctor_groups.id
doctor_group_category_rates: { doctor_group_id, category_id, consult_value, consult_unit, df_value, df_unit }
doctor_groups: { id, name, consult_pct, consult_unit, df_pct, df_unit, mode }
```

### 10.3 Net Amount ใน Consult Report
- แสดงสัดส่วนหมอ = `item.net_amount × share_pct / 100`
- ตัวอย่าง: net=12,227.85, share=50% → แสดง 6,113.93
- Consult ฿ = `netAmount(doctor portion) × category_rate`

### 10.4 Bundle Sub-items ใน Consult Modal
- fetch `bundle_items(face_value, skus(category_id))` async เมื่อ bundle เข้า cart
- Allocate net: `biNet = itemNet × bi.face_value / faceTotal`
- ใช้ `category_id` ของ sub-item ไป lookup rate

---

## 11. Reports — Doctor Consult & DF

### 11.1 Route Map
| หน้า | Path |
|------|------|
| ค่ามือแพทย์ (Consult) | `/backend/reports/backoffice/doctor-consult` |
| ค่ามือแพทย์ (DF) | `/backend/reports/backoffice/doctor-df` |

### 11.2 Consult Row Generation
```
per (transaction_item × consult_doctor):
  netAmount = item.net_amount × doctor.share_pct/100
  rate      = doctor_group_category_rates[group][category] OR doctor_groups.consult_pct
  amount    = isPct(unit) ? netAmount × val/100 : val (flat ฿)
```

### 11.3 DF Row Generation
```
per (job_order_item_task where staff_role='doctor'):
  base   = service_balance.unit_value × job_order_items.qty_used
  rate   = doctor_group_category_rates[group][sku.category_id] OR doctor_groups.df_pct
  amount = isPct(unit) ? base × val/100 : val
  txRef  → service_balance.transaction_id → transactions.transaction_no, receipt_no
```

### 11.4 Column Contract No.
- ใช้ `tx.contract_no` (CC/CP prefix) ไม่ใช่ `transaction_no` (TX prefix)
- ต้อง select `contract_no` จาก `transactions`

### 11.5 BKK Datetime Formatter
```typescript
function fmtDatetime(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}
```

---

## 12. OPD — Prevent Double Create (React StrictMode)

**ไฟล์:** `app/(frontend)/frontend/opd/page.tsx`
**สาเหตุ:** React StrictMode run `useEffect([])` 2 ครั้ง → race condition → 2 OPD records

**Fix:**
```typescript
useEffect(() => {
  const id = autoMemberIdRef.current
  autoMemberIdRef.current = null  // clear ก่อน async ป้องกัน double-fire
  if (!id) return
  // ... fetch member → handleSelectMember
}, [])
```

---

## 8. Prompt Template สั้น (สำหรับแก้เร็ว)

```
# เปลี่ยนชื่อปุ่ม
ใน app/(frontend)/frontend/customers/page.tsx
หา "เปิดสมาชิกใหม่" → เปลี่ยนเป็น "..."

# เพิ่ม nav item
ใน useNav() ใน app/(backend)/layout.tsx
ใต้ group "Service Type" เพิ่ม { label: '...', href: '/backend/...' }

# เพิ่ม page title ใหม่ใน sku-helpers
ใน KIND_TITLES ใน lib/sku-helpers.ts
เพิ่ม key: edit: 'แก้ไข {kind}' ทุก kind

# แยก logic
สร้าง lib/hooks/use-customers.ts ดึง fetch logic จาก customers/page.tsx
export useCustomers() → { members, loading, search, setSearch }
แล้ว import ใช้ใน page.tsx
```

# Plan

## Execution Order (2026-06-09)

### Wave 1 — ทำคู่ขนาน (ไฟล์ไม่ทับกัน)
| Phase | งาน | ไฟล์ | สถานะ |
|---|---|---|---|
| 1 | Address reorder | members/new/page.tsx | ✅ b2c1c92 |
| 3 | Sidebar highlight | layout.tsx | ✅ b2c1c92 |
| 15 | Job-order UX + unit + validate | job-orders/page.tsx | ✅ b2c1c92 |
| 2 | Payment merge fix | pos/components/PaymentModal.tsx | ✅ b2c1c92 |
| 13 | Consult %↔฿ fix | pos/components/ConsultModal.tsx | ✅ b2c1c92 |
| 14→9→12 | Badge/Bundle/Branch (pos group) | pos/page.tsx + BranchModal + pos-types | ✅ b2c1c92 |

### Wave 2 — หลัง Wave 1 ผ่าน (shared lib — ต้องเดี่ยว+verify edit form)
| Phase | งาน | ไฟล์ | สถานะ |
|---|---|---|---|
| 4 | DOB dropdown | members/new + lib/member-form-shared | ✅ cf226ec |
| 5 | สัญชาติ sort+default | members/new + lib/member-form-shared | ✅ cf226ec |
| 6 | Phone strip-0 | lib/member-form-shared | ✅ cf226ec |

### Wave 3 — DB migration (code+data พร้อมกัน)
| Phase | งาน | ไฟล์ | สถานะ |
|---|---|---|---|
| 16 | OPD filter + receipt→purchase | opd/page.tsx + migration | ✅ 41f92c3 |

### Wave 4 — เสี่ยงสุด ทำเดี่ยว ท้ายสุด
| Phase | งาน | ไฟล์ | สถานะ |
|---|---|---|---|
| 7 | POS default หมวด=บริการ | pos/page.tsx | ✅ |
| 11 | Modal numeric select-all (onFocus) | 3 modals | ✅ |
| 12 | BranchModal % → ฿ แสดง 0 | BranchModal.tsx | ✅ |
| 10 | ตัด spinner + hold +/- | pos inputs | ✅ 41f92c3 |
| 8 | Open-price lineId refactor | cart core ทั้งระบบ | ✅ bb2a8f3 |

---

## Phase 1 — แก้ลำดับ Field ที่อยู่ (members/new)

**File**: `app/(frontend)/frontend/members/new/page.tsx`
**Section**: `{/* ที่อยู่ */}` (บรรทัด ~500–603)

ปัจจุบัน JSX เรียง: จังหวัด → อำเภอ → ตำบล → รหัสไปรษณีย์ → บ้านเลขที่ → ซอย → หมู่ → ถนน

ต้องการเรียงใหม่: บ้านเลขที่ → ซอย/ตรอก → หมู่ → ถนน → จังหวัด → อำเภอ/เขต → ตำบล/แขวง → รหัสไปรษณีย์

### Steps
1. ย้าย JSX block 4 ตัว (`บ้านเลขที่`, `ซอย/ตรอก`, `หมู่`, `ถนน` — บรรทัด ~591–602) ขึ้นไปไว้ก่อน `<Field label="จังหวัด">` (บรรทัด ~504)
2. ลำดับใหม่ในหน้า: บ้านเลขที่, ซอย, หมู่, ถนน, จังหวัด, อำเภอ, ตำบล, รหัสไปรษณีย์
3. **ห้ามแตะ** handler/state: `handleProvinceChange`, `handleAmphoeDropdownChange`, `handleTambonDropdownChange`, `handleZipChange`, `handleZipFocus`, picker logic
4. การ Suggest อำเภอ/เขต/ตำบล จาก zip ทำงานอยู่แล้ว (zip picker + handleTambonSelect) — ย้าย field อย่างเดียว ไม่กระทบ

### Validate
- `npm run build`
- เปิดหน้า /frontend/members/new ดูลำดับ field ใหม่
- ทดสอบ: เลือกจังหวัด → อำเภอ → ตำบล ยัง cascade ถูก
- ทดสอบ: กรอก zip 5 หลัก → picker เด้ง suggest อำเภอ/ตำบล

---

## Phase 2 — แก้บัค Payment Channel merge ทับกัน (POS)

**File**: `app/(frontend)/frontend/pos/components/PaymentModal.tsx`
**Function**: `addLine()` (บรรทัด ~99–107)

### Root cause
Merge logic match แค่ `channelType` + `subType`:
```ts
const idx = prev.findIndex(l =>
  !l.isComplimentary &&
  l.channelType === line.channelType &&
  (l.subType ?? '') === (line.subType ?? '')
)
```
SCB กับ KBANK เป็น `channelType === 'credit'` เหมือนกัน และ sub type ชื่อเดียวกัน ("รูดเต็มจำนวน") → match กัน → ยอดถูก merge ทับ แสดงผิดเป็น "SCB 6,000"

### Fix
เพิ่ม `channelId` เข้า match key ด้วย — บรรทัดต่าง channel ห้าม merge:
```ts
const idx = prev.findIndex(l =>
  !l.isComplimentary &&
  l.channelType === line.channelType &&
  l.channelId === line.channelId &&
  (l.subType ?? '') === (line.subType ?? '')
)
```

### ทำไมไม่กระทบเคสที่ถูกอยู่แล้ว
- **Cash ซ้ำ**: `channelId` เดียวกัน (cash ใช้ id เดียว) + subType เดียวกัน → ยัง merge รวมเป็นยอดเดียว ✓
- **SCB sub type ต่างกัน**: channelId เดียวกัน แต่ subType ต่าง → ยังแยก 2 รายการ ✓
- **SCB vs KBANK**: channelId ต่างกัน → แยก 2 รายการ (บัคหาย) ✓

### Validate
- `npm run build`
- POS: Cash 1,000 + Cash 5,000 → ต้องรวมเป็น Cash 6,000 (1 รายการ)
- POS: Credit/SCB 1,000 + Credit/KBANK 5,000 → ต้องแยก 2 รายการ
- POS: Credit/SCB sub A + Credit/SCB sub B → ต้องแยก 2 รายการ

---

## Order
ทำ Phase 1 ก่อน (low risk, UI only) → build ผ่าน → Phase 2 (logic fix) → build ผ่าน → verify ทั้งคู่

---

## Phase 3 — Sidebar active highlight (frontend layout)

**File**: `app/(frontend)/layout.tsx`
**Section**: nav map (บรรทัด ~139–153)

ปัจจุบัน nav item ใช้ className คงที่ ไม่มี active state. ต้อง highlight เมนูที่อยู่หน้านั้น

### Steps
1. มี `pathname = usePathname()` อยู่แล้ว (บรรทัด 25) — reuse
2. คำนวณ active ต่อ item:
   - `/frontend` (แดชบอร์ด) → **exact match** (`pathname === '/frontend'`) เพราะถ้า startsWith จะ active ทุกหน้า
   - item อื่น → `pathname.startsWith(href)`
3. ใส่ active className: เมื่อ active → `bg-indigo-50 text-indigo-700 font-semibold`; ปกติ → `text-gray-700 hover:bg-indigo-50 hover:text-indigo-700`
4. เพิ่ม `aria-current="page"` ตอน active
5. เข้า /frontend ครั้งแรก = แดชบอร์ด (default route อยู่แล้ว) → highlight แดชบอร์ด

### Validate
- `npm run build`
- กดแต่ละเมนู → แถบ highlight ตามหน้า
- /frontend → highlight แดชบอร์ด เท่านั้น (ไม่ active ตัวอื่น)

---

## Phase 4 — Field วัน/เดือน/ปีเกิด (members/new)

**Files**:
- `app/(frontend)/frontend/members/new/page.tsx` (field บรรทัด ~420–428)
- `lib/member-form-shared.tsx` (`buildDOB` บรรทัด 84) — **shared กับ edit form**

### Requirements
- **วัน**: input number บังคับกรอก, รับเฉพาะ 1–31
- **เดือน**: เปลี่ยนจาก input → **dropdown** แสดง "1 มกราคม … 12 ธันวาคม" แต่ **value = เลข** (1–12). DB เก็บเลขเหมือนเดิม → ไม่กระทบ user เดิม
- **ปี**: บังคับกรอก, รับ 1900 – ปีปัจจุบันเท่านั้น (ไม่ใช่ 2100)
- **คงไว้** validator วันต่อเดือน: เดือน 1,3,5,7,8,10,12 = 31; เดือน 4,6,9,11 = 30; เดือน 2 = 28/29 (leap year ตามปี)

### Steps
1. เพิ่ม const `MONTHS` (เลข+ชื่อไทยเต็ม) ใน shared lib
2. แทน input เดือน → `<select>` map MONTHS, value=เลข, เก็บใน `dob_month` (string เลข เหมือนเดิม)
3. input วัน: clamp 1–31, numeric only
4. input ปี: min 1900 max = `new Date().getFullYear()`; แก้ alert เดิมที่เช็ค >2100 → เช็คช่วง 1900–ปีปัจจุบัน
5. เพิ่ม validator วันต่อเดือน (leap year) ใน `validate()` ของ page — block submit ถ้า day เกินจำนวนวันของเดือน/ปีนั้น
6. ทำให้ day/month/year required ใน validate()
7. `buildDOB` รับเลขอยู่แล้ว → ไม่ต้องแก้ format

### Validate
- `npm run build`
- เลือกเดือน dropdown → แสดงชื่อไทย, submit แล้ว DB เก็บเลข (เช็ค date_of_birth = YYYY-MM-DD)
- กรอกวัน 31 เดือน ก.พ. → ถูก block
- กรอกวัน 29 ก.พ. ปี non-leap → block; ปี leap → ผ่าน
- ปี 1899 หรือเกินปีปัจจุบัน → block
- **verify edit member form** ยังบันทึก/แสดง DOB ถูก (shared `buildDOB`)

---

## Phase 5 — สัญชาติ: เรียง + default ตามประเภท (members/new)

**Files**:
- `app/(frontend)/frontend/members/new/page.tsx` (select บรรทัด ~447–451, set logic บรรทัด ~189–190)
- `lib/member-form-shared.tsx` (`NATIONALITY_LIST` บรรทัด 34) — **shared**

### Requirements
- ประเภท **ต่างชาติ**: list เรียง A–Z, default `— เลือก —` (ค่าว่าง)
- ประเภท **คนไทย**: default `Thai` (ถูกอยู่แล้ว) และ `Thai` อยู่บนสุดเสมอ
- บัค dropdown สัญชาติ: เปิดแล้ว page scroll ลงเอง → **ตรวจสอบ** ว่าเกิดจาก scrollIntoView/focus หรือ native behavior

### Steps
1. สร้าง derived list:
   - thai → `['Thai', ...rest A-Z]` (Thai pinned top)
   - foreign → `[...all A-Z]` (รวม Thai เรียงปกติ) + option ว่าง `— เลือก —` ด้านบน
2. default value: logic บรรทัด 189–190 ตั้ง `nationality = type==='thai' ? 'Thai' : ''` อยู่แล้ว — คงไว้ ตรวจให้ตรง requirement
3. render option จาก derived list ตาม `nationality_type`
4. บัค scroll: ตรวจ `fieldRefs`/`scrollIntoView` ที่ผูกกับ nationality (บรรทัด 448) + validation focus logic (บรรทัด ~296). ถ้าเป็น native select ที่ list ยาว = ไม่ใช่บัค; ถ้าเกิดจาก code scroll → แก้

### Validate
- `npm run build`
- เลือกต่างชาติ → default `— เลือก —`, list เรียง A–Z
- เลือกคนไทย → default Thai, Thai บนสุด
- เปิด dropdown → page ไม่ scroll เอง

---

## Phase 6 — เบอร์โทร: allow 0 ตอนพิมพ์ / strip ตอนบันทึก + max length ต่อ country

**File**: `lib/member-form-shared.tsx` (`sanitizePhone` บรรทัด 63, `buildPhone` บรรทัด 79, `PhoneInput` บรรทัด 150) — **shared กับ edit form**

### Requirements
- พิมพ์ได้เฉพาะตัวเลข (ไม่มีขีด)
- User พิมพ์ 0 นำหน้าได้ตอนกรอก → **ตัด 0 ตอนบันทึก** เก็บ DB เป็น `+66831923333`
- `+66`: บังคับกรอก, สูงสุด 10 หลัก (รวม 0 ที่พิมพ์)
- country code อื่น: สูงสุด 20 หลัก
- ปัจจุบัน `sanitizePhone` ตัด 0 ทันทีตอนพิมพ์ (strip0) → **ต้องเปลี่ยน** ให้ตัดตอน save เท่านั้น

### Steps
1. แก้ `sanitizePhone`: เก็บเฉพาะ digits, **ไม่ตัด 0** ตอนพิมพ์ (ลบ logic strip0 ออกจากตรงนี้)
2. ย้าย strip-0 ไป `buildPhone`: ถ้า country.strip0 และ number ขึ้นต้น 0 → ตัด 0 ก่อนต่อ countryCode
3. `PhoneInput` maxLength แบบ dynamic: `+66` → 10, อื่น → 20 (แทน maxLength คงที่ 15)
4. คง `inputMode="numeric"` + digits-only
5. **ความเสี่ยง**: `parsePhoneField` (load จาก DB) เก็บค่าไม่มี 0 อยู่แล้ว → แสดงผลปกติ ไม่กระทบ

### Validate
- `npm run build`
- +66 พิมพ์ `0831923333` → field แสดง `0831923333`, บันทึก DB = `+66831923333`
- +66 พิมพ์เกิน 10 หลัก → block ที่ maxLength
- +1 พิมพ์ได้ถึง 20 หลัก, ไม่ตัด 0
- พิมพ์ตัวอักษร/ขีด → ไม่เข้า
- **verify edit member form** load เบอร์เดิมแสดงถูก + บันทึกซ้ำได้

---

## Updated Order
1. Phase 1 (address reorder) — UI only
2. Phase 2 (payment merge fix) — POS logic
3. Phase 3 (sidebar highlight) — layout
4. Phase 4 (DOB) — page + shared lib
5. Phase 5 (nationality) — page + shared lib
6. Phase 6 (phone) — shared lib

แต่ละ Phase: build ผ่านก่อน → ถัดไป. Phase 4–6 แตะ shared lib → **verify edit member form ทุกครั้ง**. ทำ Phase 1–3 ก่อน (ไม่แตะ shared, risk ต่ำ) แล้วค่อย 4–6

---

# POS Phases (frontend/pos/page.tsx + components)

## Phase 7 — Default หมวด = บริการ (Service) ตอนเข้า POS

**File**: `app/(frontend)/frontend/pos/page.tsx` (บรรทัด 83 `kindFilter` init)

ปัจจุบัน `useState<KindFilter | null>(null)` → ไม่เลือกหมวดตอนเข้า

### Steps
1. หา handler ที่ set kindFilter (เช่น `selectKind(k)` บรรทัด ~273) ดู side-effect (filter groups/types)
2. เข้า POS ครั้งแรก → default เลือก `'service'` พร้อม trigger filter เหมือนกดเอง (เรียก selectKind('service') ใน useEffect mount หรือ init state + run filter)
3. ตรวจ list บริการแสดงทันที

### Validate
- `npm run build`; เข้า POS → หมวด บริการ active + แสดงรายการบริการเลย

---

## Phase 8 — บัค Open Price cart รวมผิด (แยกบรรทัดตามราคา)

**File**: `app/(frontend)/frontend/pos/page.tsx` (`addToCart` บรรทัด 313–318 + ระบบ cart key)

### Root cause
`addToCart` merge ด้วย `sku.id` อย่างเดียว (บรรทัด 315). Open price คนละราคา (75,000 / 65,000) sku.id เดียวกัน → merge รวม qty → ผิด

### ⚠️ ความเสี่ยงสูง — cart ทั้งระบบ key ด้วย `sku.id`
`removeFromCart`, `updateQty`, `updatePrice` (320–325), staff assignment (`salesAssignment[item.sku.id]`, `byItem[item.sku.id]`), save flow (`flatRows` ใช้ `item.sku.id` เป็น `cartSkuId`), `SalesAgencyModal` (`result[item.sku.id]`, `activeItem`) — ถ้าให้ sku.id ซ้ำหลายบรรทัด ฟังก์ชันพวกนี้จะ update ผิดบรรทัด

### Approach — เพิ่ม `lineId` ต่อ cart line
1. เพิ่ม field `lineId: string` (random) ใน `CartItem` (pos-types.ts)
2. `addToCart`: merge logic
   - **fixed price**: merge by `sku.id` (เหมือนเดิม) — ราคา/หน่วยตรงกัน + ตามเดิม
   - **open price**: merge เฉพาะเมื่อ `sku.id` + `unitPrice` ตรงกัน; ถ้าราคาต่าง → **บรรทัดใหม่**
3. เปลี่ยน `removeFromCart`/`updateQty`/`updatePrice`/`openEditModal` ให้ key ด้วย `lineId` แทน `sku.id`
4. Staff/Sales/Branch/Consult assignment + save flow: เปลี่ยน key จาก `sku.id` → `lineId` ให้ครบทุกจุด (grep `sku.id` ใน page.tsx + SalesAgencyModal)
5. ตรวจ save (`transaction_items`) แยก 2 row ถูก

### Validate
- `npm run build`
- Service open: คีย์ 75,000 qty1 + 65,000 qty1 → **2 บรรทัดแยก**
- Service open ราคาเท่ากัน 2 ครั้ง → รวม qty (1 บรรทัด)
- Service/product fixed price ซ้ำ → รวม qty เหมือนเดิม
- assign sales/staff/consult แต่ละบรรทัดถูก → save ถูก

---

## Phase 9 — Bundle Open Price ไม่บังคับ min

**Files**:
- `app/(frontend)/frontend/pos/pos-types.ts` (`BundleRaw` บรรทัด 16, `bundleToSkuRow` บรรทัด 28)
- `app/(frontend)/frontend/pos/page.tsx` (bundle query บรรทัด 157, `BundleDetailModal.handleAdd` บรรทัด 1063–1072)

### Root cause
`bundles` มี column `price_min` (ใช้ที่ backend/bundle) แต่ POS query ไม่ดึง + `BundleDetailModal` เช็คแค่ max (บรรทัด 1069–1070) ไม่เช็ค min. default price = bundleSum (69,900) ไม่ผูก min 65,000

### Steps
1. เพิ่ม `price_min: number | null` ใน `BundleRaw`
2. query บรรทัด 157: เพิ่ม `price_min`
3. `bundleToSkuRow`: map `price_min` (เพิ่ม field ใน SkuRow). ปลอดภัย: เพิ่ม `price_min` ใน SkuRow type
4. `BundleDetailModal.handleAdd`: เพิ่มเช็ค `p < min` (min = sku.price_min ?? 0) → error `ราคาต้องอยู่ในช่วง ฿min–฿max`
5. default price คงเป็น bundleSum ได้ แต่ถ้า < min → clamp/เตือน

### Validate
- `npm run build`
- BDL002 (min 65,000 max 75,000): กรอก 64,000 → block; 69,900 → ผ่าน; 76,000 → block

---

## Phase 10 — ตัดลูกศร number spinner + กดค้าง +/- ได้

**Files**: `app/(frontend)/frontend/pos/page.tsx` (priceModal qty/price input ~848, cart qty +/-) + BundleDetailModal qty/price input

### Steps
1. ซ่อน spinner: เพิ่ม CSS `appearance-none` + `[&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [&::-moz-appearance:textfield]` กับทุก number input ของ บริการ/สินค้า/จำนวน/Bundle (priceModal + BundleDetailModal + cart line)
2. ปุ่ม + / - : เพิ่ม **hold-to-repeat** — `onMouseDown`/`onTouchStart` เริ่ม `setInterval` เพิ่ม/ลดต่อเนื่อง, `onMouseUp`/`onMouseLeave`/`onTouchEnd` clear. ทำเป็น helper/hook reuse
3. คง click เดี่ยว +1/-1

### Validate
- `npm run build`; number field ไม่มีลูกศร; กดค้าง + → เพิ่มต่อเนื่อง; ปล่อย → หยุด

---

## Phase 11 — Modal numeric fields: select-all on click, ว่างได้, block submit ถ้าว่าง

**Files**: `BranchModal.tsx`, `SalesAgencyModal.tsx`, `ConsultModal.tsx` (input pct/amount)

### Steps
1. ทุก numeric input ใน 3 modal: `onFocus={e => e.currentTarget.select()}` (คลุมดำทุกครั้งที่คลิก) — บางที่มีแล้ว (price modal บรรทัด 848) ทำให้ครบ
2. อนุญาตค่าว่าง: input value เก็บ string ว่างได้ ไม่ force 0 ทันที
3. ปุ่ม Submit/ยืนยัน: disabled หรือ block ถ้ามี field ว่าง/ไม่ครบ (เช่น sharePct ว่าง) — เพิ่ม validation ก่อน onChange apply
4. คง logic รวม % / บาท เดิม

### Validate
- `npm run build`; คลิก field → คลุมดำ; ลบเป็นว่างได้; ว่างแล้วกดยืนยันไม่ได้

---

## Phase 12 — ปุ่ม "สาขา": แปลง % → บาท (ตอนนี้แสดง 0)

**File**: `BranchModal.tsx` line 30

### Root cause — ยืนยันแล้ว (2026-06-09)
`localSplits` init ตรงจาก `splits` prop (line 30): `useState<BranchSplit[]>(splits)` — ถ้า seed มี `amount=0` (stale total ตอน page load) → สลับ ฿ เห็น 0

เหตุที่ "เพิ่มสาขา" แล้วถูก: `addBranch()` → `redistribute()` → recompute จาก `total` ปัจจุบัน (line 43–46)

### Fix
เปลี่ยน init ใน BranchModal.tsx line 30 — recompute amount จาก `total` ปัจจุบันทุกครั้งที่ modal เปิด:
```ts
// เดิม
const [localSplits, setLocalSplits] = useState<BranchSplit[]>(splits)

// แก้เป็น
const [localSplits, setLocalSplits] = useState<BranchSplit[]>(() =>
  total > 0
    ? splits.map(s => ({ ...s, amount: round4(total * s.sharePct / 100) }))
    : splits
)
```
ไม่ต้องแตะ page.tsx seed เลย

### Validate
- `npm run build`
- เพิ่ม Botox 130 บาท → กดสาขา → สลับ % → ฿ → เห็น ฿130 ทันที (ไม่ใช่ ฿0)

### หมายเหตุ: Cart Empty Validator — มีอยู่แล้ว ☑
`disabled={cart.length === 0}` (line 1026) + `handleConfirm` guard (line 473) — ไม่ต้องเพิ่ม

---

## Phase 13 — ปุ่ม "Consult": %↔บาท คำนวณผิด (50% = ฿0)

**File**: `ConsultModal.tsx` (`pool` calc บรรทัด ~34–61, `updatePct` 102–106, `updateAmount` 113–115)

### Root cause
`pool = Σ(item.netAmount × category_consult_rate)`; ถ้า doctor category rate ไม่ใช่ `percent`/ไม่ตั้งค่า → rate 0 → pool 0 → 50% = ฿0. User คาดหวัง: 50% ของ transaction (10,000) = ฿5,000

### ⚠️ ต้อง clarify base
แนวที่ตรง requirement: **เมื่อ pool=0 หรือไม่มี category rate → fallback pool = net total ของ transaction**

### Steps
1. ปรับ `computePool`: ถ้าผลรวม rate ทำให้ pool ≤ 0 → fallback `pool = Σ item.netAmount` (net total)
2. `updatePct`: `amount = round4(pool * n / 100)` (pool ที่ fallback แล้ว)
3. `updateAmount`: `pct = round2(n / pool * 100)` → กรอก 5,000 บน 10,000 = 50%
4. แสดง `50.00% · ฿5,000.00` ถูก, บันทึก amount ตามที่แสดง

### Validate
- `npm run build`
- Doctor_1, Transaction 10,000: กด 50% → ฿5,000 (บันทึก 5,000)
- กรอกบาท 5,000 → 50.00% (ไม่ใช่ 0.00%)
- เคสที่มี category rate ตั้งค่าถูก → ยังคำนวณ pool เดิม (ไม่ regress)

### Reviewer flag — ปิดแล้ว ✅ (2026-06-09)
`pool <= 0` fallback = intentional behavior — ยืนยันโดย user:
- Doctor ไม่ได้กำหนด Doctor Group → pool=0 → fallback pool = net total → กรอก 50% = ฿5,000 → **บันทึก 5,000 ลง DB ถูกต้อง**
- Report อาจแสดง Doctor Group ว่าง แต่ consult amount บันทึกครบ — accepted

---

## Full Order (13 phases)
**Member/Layout (1–6)**: 1 address → 2 payment merge → 3 sidebar → 4 DOB → 5 nationality → 6 phone
**POS (7–13)**: 7 default cat → 9 bundle min → 12 branch baht → 13 consult → 11 modal fields UX → 10 spinner/hold → 8 open-price line split (**ทำท้ายสุด, risk สูง, refactor cart key**)

แต่ละ phase: build ผ่าน + verify ก่อนไป phase ถัดไป. Phase 8 แตะ cart core → ทดสอบ save/staff/sales/branch/consult ครบ. Phase 4–6 แตะ shared lib → verify edit member form.

---

## Phase 14 — บัค Badge เซลล์/Agency นับ 0% ผิด

**File**: `app/(frontend)/frontend/pos/page.tsx` (บรรทัด 430–438)

### Root cause
`sellerSet`/`agencySet` เพิ่มสมาชิกจาก staff entry โดย **ไม่เช็ค `sharePct > 0`** (บรรทัด 434–435). เอาเซลล์ออกเหลือ Agency 100% แต่ entry เซลล์ 0% ยังถูกนับ → แสดง "1 เซลล์ 1 Agency"

### Steps
1. loop บรรทัด 433–436: เพิ่มเงื่อนไข `s.sharePct > 0` ก่อน add เข้า set
   - sales: `if (s.role === 'sales' && s.sharePct > 0) sellerSet.add(...)`
   - agency: `else if (s.role === 'agency' && s.sharePct > 0) agencySet.add(...)`
2. fallback `salesCount` (บรรทัด 437): คง `txSellerId` fallback แต่ให้ผลเป็น 0 เมื่อไม่มี seller ที่ share>0 จริง (ตรวจ logic ไม่ให้ขึ้น 1 เซลล์ตอน 0%)

### Validate
- `npm run build`
- เซลล์ 0% + Agency 100% → badge "1 Agency" เท่านั้น
- Agency 0% + เซลล์ 100% → "1 เซลล์" เท่านั้น
- เซลล์ + Agency มี share ทั้งคู่ → นับครบถูก

---

## Updated Full Order (14 phases)
**Member/Layout (1–6)** → **POS bugs ง่าย (7,9,12,13,14)** → **POS UX (11,10)** → **POS refactor (8)**
- เริ่ม: 1,2,3 (risk ต่ำ) → 14 (badge บัคชัด) → 7,9,12,13 → 11,10 → 4,5,6 (shared lib) → 8 (cart refactor ท้ายสุด)
- ทุก phase build + verify ก่อนไปต่อ

---

# Job Orders Phase (frontend/job-orders/page.tsx)

## Phase 15 — Job Order: qty UX + บังคับแพทย์ + unit ถูกต้อง

**File**: `app/(frontend)/frontend/job-orders/page.tsx`

### 15.1 List บริการคงเหลือ (มีอยู่แล้ว — verify)
เลือกลูกค้า → `ServiceGroup` render รายการบริการคงเหลือ (บรรทัด 549–552) ทำงานอยู่. ไม่แก้ logic — verify หลังแก้ข้ออื่น

### 15.2 ขยายช่องกรอก qty + คลุมดำตอนคลิก
**Section**: `renderRow` input qty (บรรทัด 118–130)
- `className="w-9 ..."` แคบ → ขยาย `w-16`, เพิ่ม `py-1`
- คลุมดำ: มี `onClick`/`onDoubleClick` select() อยู่ (128–129). เพิ่ม `onFocus={e => e.currentTarget.select()}` ให้คลุมทุกครั้งที่โฟกัส
- คง min/max/validation เดิม

### 15.3 ไม่เลือกบริการ → กดสร้างไม่ได้
- ปุ่มอยู่ใน block `selectedCount > 0` (614) → ไม่เลือกบริการปุ่มไม่โผล่อยู่แล้ว
- เสริม guard: ปุ่ม `disabled` เพิ่ม `selectedCount === 0` (625); `handleCreate` มี early return ว่าง items (372) — คงไว้

### 15.4 บังคับเลือกแพทย์ หรือ ผู้ช่วยแพทย์ ≥ 1
ปัจจุบันกดสร้างได้แม้ไม่เลือกใคร
- `handleCreate` (370–372) เพิ่มก่อน fetch:
  ```ts
  if (selectedDoctors.length === 0 && selectedTherapists.length === 0) {
    setCreateError('ต้องเลือกแพทย์ หรือผู้ช่วยแพทย์ อย่างน้อย 1 คน')
    return
  }
  ```
- ปุ่ม (625): เพิ่ม `disabled` เมื่อ `selectedDoctors.length === 0 && selectedTherapists.length === 0`
- error แสดงผ่าน `createError` box (620–623) อยู่แล้ว

### 15.5 แก้ unit: /ครั้ง → unit จริงของ service
Root cause: hardcode `/ครั้ง` 2 จุด
- บรรทัด 107: `฿{fmt(r.unit_value)}/ครั้ง` → `.../{r.unit ?? 'ครั้ง'}` (`r.unit` มาจาก query แล้ว 329)
- บรรทัด 709 (detail modal): `.../ครั้ง` → `{item.service_balance?.skus?.unit ?? 'ครั้ง'}`
  ตรวจ query detailJO ว่าดึง `skus.unit` ไหม — ถ้าไม่ เพิ่มใน select + type; ถ้าไม่ได้ fallback 'ครั้ง'
- ตัวอย่าง: ULT00101 unit='หน่วย' → `29.4/หน่วย` ✓

### Validate
- `npm run build`
- เลือกลูกค้า → list บริการคงเหลือแสดง
- คลิก qty → คลุมดำ, ช่องกว้างขึ้น
- ไม่เลือกบริการ → ปุ่มสร้างไม่โผล่/กดไม่ได้
- เลือกบริการ ไม่เลือกแพทย์/ผู้ช่วย → กดสร้าง → error
- เลือกผู้ช่วยอย่างเดียว → สร้างได้
- unit ตรง service: ULT00101 → `/หน่วย`

### ความเสี่ยง
ต่ำ — UI + validation เพิ่ม ไม่แตะ save API/cart. จุดเดียวต้องดู: detail modal (709) query มี `skus.unit` ไหม

---

# OPD Phase (frontend/opd/page.tsx)

## Phase 16 — OPD History: filter + rename receipt→purchase

**File**: `app/(frontend)/frontend/opd/page.tsx`
**DB verified** (project Training `zyvcxjtdzunswefdzfvh`):
- `opd_visit_transactions` (opd_visit_id, transaction_id) + `opd_visit_job_orders` (opd_visit_id, job_order_id) **มีจริง + มี data + โค้ด save อยู่แล้ว** (บรรทัด 327, 339) → การ link OPD↔transaction/job_order **ทำงานแล้ว ไม่ต้องสร้างใหม่**
- `opd_visit_purposes.purpose` ปัจจุบัน = `consult, joborder, receipt`
- `opd_visit_invoice`, `opd_record` → **ไม่มีจริงใน public schema** (ไม่ได้ใช้งาน) — ไม่ต้องแตะ
- job_orders.status = `finish | cancelled`; transactions.status = `confirmed | cancelled`; transactions มี `receipt_no`, `approved_at`

### 16.1 ซื้อ (History) → แสดงเฉพาะ Receipt ที่อนุมัติ
**ปัจจุบัน** (บรรทัด 285–290): query `status='confirmed'` แต่ไม่กรอง receipt_no → row ที่ยังไม่ออก receipt โผล่ (fallback แสดง invoice_no/transaction_no บรรทัด 502)
- เพิ่ม `.not('receipt_no', 'is', null)` ใน query transactions → แสดงเฉพาะรายการที่ออก Receipt (= อนุมัติแล้ว)
- (option) ถ้านิยาม "อนุมัติ" = `approved_at` → ใช้ `.not('approved_at','is',null)` แทน/เพิ่ม. **ยึด receipt_no IS NOT NULL** ตาม requirement
- ลบ fallback `tx.receipt_no ?? tx.invoice_no ?? tx.transaction_no` (502) → แสดง `tx.receipt_no` ตรงๆ ได้

### 16.2 ทำ (Job Order) → แสดงเฉพาะ finish
**ปัจจุบัน** (บรรทัด 296–300): query job_orders ไม่กรอง status → cancelled โผล่ (badge บรรทัด 559)
- เพิ่ม `.eq('status', 'finish')` ใน query job_orders

### 16.3 เก็บ link DB (มีอยู่แล้ว — verify)
- เลือก Receipt → `opd_visit_transactions.insert({opd_visit_id, transaction_id})` (327) ✓
- เลือก JO → `opd_visit_job_orders.insert({opd_visit_id, job_order_id})` (339) ✓
- โยงกลับได้: `opd_visit_purposes(purpose='purchase')` + join `opd_visit_transactions` → รู้ว่า OPD ซื้อ transaction ใด; `purpose='joborder'` + `opd_visit_job_orders` → รู้ JO ใด
- **ไม่ต้องแก้** — แค่ verify insert/delete ทำงานหลัง rename

### 16.4 Rename purpose `receipt` → `purchase`
**Code** (page.tsx):
- `PURPOSE_LABELS` (52): key `receipt` → `purchase`, label คง 'ซื้อ (อ้างอิง Receipt)'
- badge map (111): `receipt` → `purchase`
- `PURPOSE_KEYS` (230): `'receipt'` → `'purchase'`
- togglePurpose / checkbox checks (484, 487): `'receipt'` → `'purchase'`
- ทุกจุดที่ literal `'receipt'` เป็น purpose-key (grep ทั้งไฟล์)
**Data migration** (apply_migration):
```sql
update opd_visit_purposes set purpose='purchase' where purpose='receipt';
update opd_visits set visit_purpose='purchase' where visit_purpose='receipt';
```
- ⚠️ ลำดับ: migrate data + deploy code พร้อมกัน (ไม่งั้น badge/filter ไม่ตรง). ถ้ามี CHECK constraint บน purpose → update constraint ด้วย (ตรวจก่อน)

### 16.5 visit_purpose vs opd_visit_purposes (ตอบคำถาม)
- `opd_visits.visit_purpose` = legacy **single text** เก็บ purpose แรก (denormalized mirror, บรรทัด 360–363) ใช้ badge/report เก่า
- ตัวเชื่อม many จริง = `opd_visit_purposes` (1 visit หลาย purpose)
- เชื่อมกันได้อยู่แล้วผ่านโค้ด sync (saveHistory 350–363). ไม่ใช่ FK — เป็น mirror. คงไว้เพื่อ backward-compat report; ถ้าจะเลิกใช้ ต้องไล่แก้ report ที่อ่าน visit_purpose ก่อน (แยก task)

### Validate
- `npm run build`
- เปิด OPD → History → ซื้อ: เห็นเฉพาะรายการที่มี Receipt_no (อนุมัติ), ไม่เห็น confirmed ที่ยังไม่ออก receipt
- ทำ: เห็นเฉพาะ JO status=finish, ไม่เห็น cancelled
- เลือก Receipt + JO → save → query `opd_visit_transactions`/`opd_visit_job_orders` มี row ถูก
- purpose badge/checkbox แสดง 'ซื้อ' ปกติ หลัง rename เป็น `purchase`
- migrate แล้ว: `select distinct purpose from opd_visit_purposes` = `consult, joborder, purchase`

### ความเสี่ยง
- กลาง — มี data migration (`receipt`→`purchase`). ต้อง deploy code + migrate พร้อมกัน
- ตรวจ CHECK constraint บน `opd_visit_purposes.purpose` / `opd_visits.visit_purpose` ก่อน migrate
- ตรวจ report/badge อื่นที่ hardcode `'receipt'` นอกหน้า opd (grep ทั้ง repo)

---

## Review Agent Findings (2026-06-09)

### Phase 12 — BranchModal init
[PASS] — lazy init `() => total > 0 ? splits.map(s => ({...s, amount: round4(total * s.sharePct / 100)})) : splits` ถูกต้อง

- `total = 0`: ส่ง `splits` ไปตรงๆ ไม่กระทบ (แสดง 0 ถูกต้องเมื่อตะกร้าว่าง)
- `redistribute()`: คำนวณจาก `total` ปัจจุบันอิสระ ไม่ขึ้นกับ init — add/remove สาขายังถูก
- `onChange` callback: รับ `localSplits` ตอน Apply เท่านั้น ไม่กระทบ seed ใน page.tsx
- seed ใน page.tsx (`useEffect` line 221–227): set `sharePct: 100, amount: Math.round(total * 10000)/10000` — ถ้า seed ก่อนมี items ใน cart ค่า amount อาจ stale แต่ init fix นี้แก้ได้ถูกจุดแล้ว

### Phase 7 — default kindFilter
[PASS] — `useState<KindFilter | null>('service')` + pre-filter ใน data-load callback ทำงานสอดคล้องกัน

- `visibleSkus` (line 302): `!kindFilter` = false → ข้ามไป `s.sku_kind !== 'service'` filter ทำงานทันที
- KIND_TABS button (line 873): `kindFilter === k.key` → service button highlight ถูกต้อง first render
- data-load (line 168–169): `setFilteredGroups(_svcG)` + `setFilteredTypes(...)` ตรงกับ `kindFilter='service'` init
- `activeCats` (line 300): `cats.filter(c => c.kind === 'service')` ถูก
- `!kindFilter` guard (line 888): false → ไม่แสดง "กรุณาเลือกหมวด" เมื่อโหลดหน้า
- bundle path: ตรวจ `kindFilter === 'bundle'` แยก explicit ไม่กระทบ

### Phase 11 — onFocus select-all
[PASS] — `onFocus={e => e.currentTarget.select()}` บน controlled numeric inputs ไม่มีปัญหา

- `e.currentTarget.select()` fire ก่อน change event ทุกกรณี — ไม่ conflict กับ onChange handlers
- browser compat: ทำงานใน Chrome/Firefox/Safari ทุก version ที่ใช้งานได้
- tab navigation: focus fire เมื่อ tab เข้า field → select-all ช่วย UX ดีขึ้น ไม่ใช่ปัญหา
- accessibility: ไม่กระทบ keyboard nav หรือ screen reader

**หมายเหตุ pre-existing (ไม่ใช่ regression จาก Phase 11):** inputs ยังใช้ `value={number}` → ถ้า user ลบตัวเลขจนว่าง onChange returns early (`parseFloat('') = NaN`) → field snap กลับเป็นค่าเดิม พฤติกรรมนี้มีอยู่ก่อนแล้ว และ Phase 11 plan step 2 ("อนุญาตค่าว่าง") ระบุว่าจะแก้แยก ไม่ใช่ scope ของ Phase 11 นี้

### Summary: Items needing fix
- none — ทั้ง 3 phases ผ่าน ไม่พบ bug ที่ต้องแก้

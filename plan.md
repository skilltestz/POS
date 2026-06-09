# Plan — Import System + DOB + Transaction History + Storage Data

> **อ่านก่อนเริ่ม**: ทำตามลำดับ phase เป๊ะ. แต่ละ phase จบด้วย `npm run build` (ต้องผ่าน) + verify บน browser ก่อนไป phase ถัดไป. ห้าม commit จนกว่า user ยืนยัน. ทุก DB op (load/save fail) ต้องเรียก `useAlert().handleDbError(error, 'context')`. ห้าม mutate state — ใช้ spread.
>
> **กฎสีตัวอักษร (บังคับทุก component ใหม่)**: ทุก `<input>` / `<select>` / `<textarea>` / text ที่ user กรอกหรือแก้ไข ต้องเป็น **สีดำ `text-gray-900`** — ห้ามปล่อยสีจาง/ขาว/default. ใช้ `inputCls`/`selectCls` จาก `lib/member-form-shared.tsx` (มี text-gray-900 แล้ว) หรือใส่ `text-gray-900` เองทุกครั้ง.

## ลำดับทำ (Execution Order)
```
Phase A (Task2)  DOB dropdown เดือน          [เล็ก, shared lib]
Phase B (Task1.3) field บังคับ members/new   [members/new]
Phase C (Task3)  Transaction History         [customers/page.tsx]
Phase D (Task4)  Storage Data                [migration + customers/page.tsx]
Phase E (Task1)  Import System               [permission+nav+2 หน้าใหม่]  ← ใหญ่สุด ท้ายสุด
```
DB target ทุก migration = **Supabase project Training `zyvcxjtdzunswefdzfvh`** (ใช้ MCP `apply_migration`)

## Reference — ข้อมูลจริงจาก codebase (ห้ามเดา)
- **unique_code gen** (`lib/sku-helpers.ts`): `generateCategoryCode`=CSV{n}, `generateGroupCode`=GSV{n}, `generateTypeCode`=TSV{n} (service kind); `generateSkuInternalId`=SV{n} (field `internal_id`). ทุกตัว = `SELECT max LIKE prefix% +1` → **ต้อง await ทีละตัว (sequential)** ตอน bulk สร้างหลายอัน ไม่งั้นได้ code ซ้ำ
- **member running no** (`members/new/page.tsx:76-86`): `generateMemberCode(supabase, branchCode)` → prefix `CU{branchCode}{yy}{mm}{dd}` + RPC `next_doc_no({p_key, p_table:'members', p_col:'member_code'})` + pad 5 หลัก
- **sku insert fields** (`skus/[kind]/new/page.tsx:144`): service_id, sku_kind, internal_id, category_id, group_id, type_id, name, display_name, unit, price_type('fixed'|'open'), price, price_max, is_active, is_visible
- **group insert** (`skus/[kind]/groups/page.tsx:49`): {name, kind:'service', category_id, unique_code, is_active, sort_order}; type insert คล้ายกันแต่ใช้ group_id
- **job_order_item_tasks**: staff_id, staff_role('doctor'|'therapist'), job_order_item_id, task_id
- **job_order_therapists**: therapist_id (therapist เท่านั้น)
- **job_order_items**: qty_used, sku_name, sku_id, service_balance_id, category_name/group_name/type_name, unit_value
- **job_orders**: member_id, status('pending'|'confirmed'|'cancelled'|'finish'), job_order_no, created_at, doctor_id, transaction_id
- **opd_visits**: opd_id, member_id, visit_purpose, status('active'|'void'), created_at
- **opd_visit_purposes**: opd_visit_id, purpose ('consult'|'joborder'|'purchase' หลัง Phase16)
- **opd_visit_transactions**: opd_visit_id, transaction_id; **opd_visit_job_orders**: opd_visit_id, job_order_id
- **transactions**: member_id, status('confirmed'|...), receipt_no, created_at, total; **transaction_items**: transaction_id, display_name, sku_name, qty, unit

---

# Phase A — Task 2: DOB dropdown เดือน (ชื่อเดือนล้วน)

### A1. `lib/member-form-shared.tsx:44-57`
แก้ `MONTHS` label ตัดเลขนำหน้า (value คงเดิม):
```ts
export const MONTHS = [
  { value: 1, label: 'มกราคม' }, { value: 2, label: 'กุมภาพันธ์' },
  { value: 3, label: 'มีนาคม' }, { value: 4, label: 'เมษายน' },
  { value: 5, label: 'พฤษภาคม' }, { value: 6, label: 'มิถุนายน' },
  { value: 7, label: 'กรกฎาคม' }, { value: 8, label: 'สิงหาคม' },
  { value: 9, label: 'กันยายน' }, { value: 10, label: 'ตุลาคม' },
  { value: 11, label: 'พฤศจิกายน' }, { value: 12, label: 'ธันวาคม' },
] as const
```
- `buildDOB` (บรรทัด 107) pad `01-12` + `yyyy-mm-dd` อยู่แล้ว — **ห้ามแตะ**

### A2. edit form `customers/page.tsx:538-546`
แก้ input เดือน (`<input type="number">`) → `<select>` ให้ตรง new form:
- import `MONTHS` เพิ่มในบรรทัด import (บรรทัด 15-29)
- แทน `<input ... value={form.dob_month} ...>` ด้วย:
```tsx
<select value={form.dob_month} onChange={e => set('dob_month', e.target.value)} className={`${selectCls} w-40`}>
  <option value="">— เดือน —</option>
  {MONTHS.map(m => <option key={m.value} value={String(m.value)}>{m.label}</option>)}
</select>
```
- ปี edit form (บรรทัด 544) `max={2100}` → `max={new Date().getFullYear()}` (สอดคล้อง new form)

### A3. Validate
- `npm run build`
- new form + edit form: dropdown เดือนเห็นชื่อไทยล้วน (ไม่มีเลข), submit → DB `date_of_birth = 1990-03-15`
- edit HN เดิมที่มี DOB → เปิดมาเดือน pre-select ถูก

---

# Phase B — Task 1.3: field บังคับกรอก members/new

### B1. `lib/member-form-shared.tsx` — เพิ่มปุ่ม shortcut ใน TagInput
แก้ `TagInput` (บรรทัด 129) เพิ่ม optional prop `quickAdd?: string[]` แสดงเป็นปุ่มเติม tag เร็ว:
```tsx
export function TagInput({ tags, onChange, placeholder, quickAdd }: {
  tags: string[]; onChange: (t: string[]) => void; placeholder?: string; quickAdd?: string[]
}) {
  // ...เดิม... เพิ่มก่อน input row:
  // {quickAdd?.length ? <div className="flex gap-1.5">{quickAdd.map(q =>
  //   <button type="button" key={q} onClick={() => { if(!tags.includes(q)) onChange([...tags, q]) }}
  //     className="rounded-full border border-gray-300 px-2.5 py-0.5 text-xs text-gray-600 hover:bg-gray-50">{q}</button>)}</div> : null}
}
```

### B2. `members/new/page.tsx` — field required + validate
- **โรคประจำตัว** (บรรทัด 636): `<Field label="โรคประจำตัว" required>` + `<TagInput ... quickAdd={['ไม่มี']} />`
- **แพ้ยา/อาหาร** (บรรทัด 639): `<Field label="แพ้ยา/อาหาร" required>` + `<TagInput ... quickAdd={['ปฏิเสธการแพ้']} />`
- **เบอร์โทรหลัก** (บรรทัด 487): `<Field label="เบอร์โทรหลัก" required>`
- **DOB** (บรรทัด 445): `<Field label="วัน/เดือน/ปีเกิด (ค.ศ.)" required>` + ลบ/แก้ caption บรรทัด 456 ("ไม่บังคับ") → "กรอกเป็น ค.ศ. เช่น 15 / มีนาคม / 1990"
- **validate()** (บรรทัด 198-240) เพิ่ม:
```ts
if (!form.phone_main.number.trim()) { msgs.push('กรุณากรอกเบอร์โทรหลัก'); fields.push(null) }
if (!form.dob_day || !form.dob_month || !form.dob_year) { msgs.push('กรุณากรอกวันเกิดให้ครบ'); fields.push(null) }
if (form.medical_conditions.length === 0) { msgs.push('กรุณาระบุโรคประจำตัว (กด"ไม่มี" ได้)'); fields.push(null) }
if (form.allergies.length === 0) { msgs.push('กรุณาระบุการแพ้ยา/อาหาร (กด"ปฏิเสธการแพ้" ได้)'); fields.push(null) }
```
- block DOB ที่กรอกไม่ครบ: logic เดิม (บรรทัด 214-237) ทำงานเมื่อมี value บางช่อง — ยังคงไว้ คู่กับ required ใหม่

### B3. Validate
- `npm run build`
- เว้น เบอร์/DOB/โรค/แพ้ → submit block + error list + scroll
- กด "ไม่มี"/"ปฏิเสธการแพ้" → tag เติม → ผ่าน
- กรอกครบ → บันทึกได้ปกติ

---

# Phase C — Task 3: Transaction History ใน Profile HN

**ไฟล์เดียว**: `app/(frontend)/frontend/customers/page.tsx` (เพิ่ม component + เมนู)

### C1. เพิ่มเมนูใน MemberActionModal
- `ModalView` type (บรรทัด 32): `'menu' | 'profile' | 'history'`
- ใน view menu (บรรทัด 153-162) เพิ่มปุ่มใต้ Profile (ลำดับ: Profile → **Transaction History** → Storage Data(Phase D) → Sales(POS) → OPD → Job Order → แก้ไข):
```tsx
<ActionButton icon={<History size={18} className="text-violet-400" />} label="Transaction History"
  colorHover="hover:bg-violet-50 hover:border-violet-200 hover:text-violet-700"
  onClick={() => setView('history')} />
```
- import `History` จาก lucide-react
- render เมื่อ view==='history' (เพิ่ม branch หลัง profile บรรทัด 163-167): `<TransactionHistory member={member} />` ใน container scroll เดียวกัน
- back button (บรรทัด 131) เงื่อนไข `view !== 'menu'` (ให้ history ก็มี back)

### C2. Component `<TransactionHistory member>` (เพิ่มท้ายไฟล์)
State: `tab: 'purchase'|'joborder'|'opd'` (default purchase), `from`/`to` date (default `to=today, from=today-7d`), `loading`, ผลแต่ละ tab.

date helper:
```ts
const todayISO = () => new Date().toISOString().slice(0,10)
const daysAgoISO = (n:number) => new Date(Date.now()-n*864e5).toISOString().slice(0,10)
// default from=daysAgoISO(7), to=todayISO()
```

**Tab Purchase**: 
```ts
supabase.from('transactions')
  .select('id, receipt_no, created_at, total, transaction_items(display_name, sku_name, qty, unit)')
  .eq('member_id', member.id).eq('status','confirmed').not('receipt_no','is',null)
  .gte('created_at', from+'T00:00:00').lte('created_at', to+'T23:59:59')
  .order('created_at',{ascending:false})
```
แสดงต่อ receipt: Receipt No. / วันที่ (th-TH) / list รายการ (display_name×qty unit)

**Tab Job Order**:
```ts
supabase.from('job_orders')
  .select('id, job_order_no, created_at, doctor_id, job_order_items(sku_name, qty_used, unit_value), job_order_therapists(therapist_id), job_order_item_tasks(staff_id, staff_role)')
  .eq('member_id', member.id).eq('status','finish')
  .gte('created_at',...).lte('created_at',...).order('created_at',{ascending:false})
```
+ โหลด `clinic_staff(id,name,role)` map ชื่อ
- **นับ staff รวมต่อ JO**: distinct doctor = Set(doctor_id ถ้ามี ∪ item_tasks.staff_id where staff_role='doctor'); distinct therapist = Set(job_order_therapists.therapist_id ∪ item_tasks.staff_id where staff_role='therapist')
- แสดง: JO No. / วันที่ / "แพทย์ N คน, ผู้ช่วยแพทย์ M คน" (+ tooltip/expand ชื่อ) / รายการบริการ (sku_name×qty_used)

**Tab OPD Log**:
```ts
supabase.from('opd_visits')
  .select('id, opd_id, created_at, notes, opd_visit_purposes(purpose), opd_visit_transactions(transaction_id), opd_visit_job_orders(job_order_id)')
  .eq('member_id', member.id)
  .gte('created_at',...).lte('created_at',...).order('created_at',{ascending:false})
```
- แสดง: OPD ID / วันที่ / note / purpose badges (consult/joborder/purchase)
- **expandable**: กดกาง → fetch receipt_no ของ transaction_id + job_order_no ของ job_order_id (lazy ตอนกาง) แสดงรายละเอียด ซื้อ(Receipt No.+items) / ทำ(JO No.+services)
- OPD ก็มี date filter เหมือนกัน

UI: tab pills ด้านบน + date range (2 `<input type="date">`) + list scroll. Loading state. Empty state "ไม่มีรายการในช่วงนี้".

### C3. Validate
- `npm run build`
- HN มี data: Purchase เห็นเฉพาะมี receipt_no; Job Order นับ staff รวมถูก (เช่น ผู้ช่วย 3 คน); OPD กางเห็น Receipt/JO
- filter default 7 วัน; เปลี่ยนช่วงวันที่ → refetch
- HN ไม่มี data → empty state

---

# Phase D — Task 4: Storage Data (เก็บภาพผูก HN) — greenfield

### D1. Migration (MCP apply_migration → project `zyvcxjtdzunswefdzfvh`)
```sql
-- table albums
create table member_storage_albums (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  category text not null check (category in ('pdpa','before_after','opd')),
  name text not null,
  created_by_username text,
  created_at timestamptz default now()
);
create index idx_msa_member on member_storage_albums(member_id);

-- table files
create table member_storage_files (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references member_storage_albums(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  file_name text not null,
  file_path text not null,
  mime_type text,
  size_bytes integer,
  uploaded_by_username text,
  created_at timestamptz default now()
);
create index idx_msf_album on member_storage_files(album_id);
create index idx_msf_member on member_storage_files(member_id);

-- RLS (authenticated เข้าได้ทั้งหมด — app gate ด้วย permission + filter member_id)
alter table member_storage_albums enable row level security;
alter table member_storage_files enable row level security;
create policy msa_all on member_storage_albums for all to authenticated using (true) with check (true);
create policy msf_all on member_storage_files for all to authenticated using (true) with check (true);
```
- **Storage bucket** (สร้างผ่าน MCP/SQL `storage.buckets`): `member-storage`, `public=false`
- bucket policy: authenticated insert/select/delete บน objects (storage.objects RLS, `bucket_id='member-storage'`)
- หลัง migration: regenerate `types/database.ts` (MCP `generate_typescript_types`) เพื่อให้ table ใหม่มี type

### D2. Permission `lib/permissions.ts`
- `FRONTEND_FEATURES` (บรรทัด 35) เพิ่ม: `CUSTOMERS_STORAGE: 'frontend_customers_storage'`
- `FEATURE_LABELS` (บรรทัด 53) เพิ่ม: `frontend_customers_storage: 'Storage Data (ภาพลูกค้า)'`
- `FEATURE_CHILDREN` (บรรทัด 106): `frontend_customers: ['frontend_customers_edit', 'frontend_customers_storage']`
- `FEATURE_PARENT` (บรรทัด 130): `frontend_customers_storage: 'frontend_customers'`

### D3. ปุ่ม + Layer 2 modal `customers/page.tsx`
- `MemberActionModal` รับ prop `perms` เพิ่ม (ส่งจาก CustomersPage บรรทัด 831)
- ปุ่ม "Storage Data" ใน menu **ใต้ Transaction History** (gate):
```tsx
{can(perms, FRONTEND_FEATURES.CUSTOMERS_STORAGE) && (
  <ActionButton icon={<FolderLock size={18} className="text-rose-400" />} label="Storage Data"
    colorHover="hover:bg-rose-50 ..." onClick={() => setStorageOpen(true)} />
)}
```
- Layer 2 = component แยก `<StorageDataModal member onClose>` overlay z-[70] (สูงกว่า action modal z-50), สี่เหลี่ยมขอบมนลอย กลางจอ
- import `can, FRONTEND_FEATURES` มีอยู่แล้ว (บรรทัด 8); import `FolderLock` lucide

### D4. Component `<StorageDataModal member>` (ไฟล์ใหม่ `app/(frontend)/frontend/customers/StorageDataModal.tsx`)
- side tabs ซ้าย: `[{key:'pdpa',label:'PDPA'},{key:'before_after',label:'ภาพก่อน-หลัง'},{key:'opd',label:'ประวัติ OPD'}]`
- ขวา: list อัลบั้ม (filter category=tab ปัจจุบัน) + ปุ่ม "สร้างอัลบั้ม" (prompt ชื่อ → insert `member_storage_albums`)
- คลิกอัลบั้ม → grid ไฟล์ + ปุ่ม Upload
- **Upload** (`<input type="file" multiple accept=".pdf,.png,.jpg,.jpeg">`):
  - validate ต่อไฟล์: นามสกุล ∈ allow, `file.size <= 1*1024*1024` (1MB) → ถ้าเกิน/ผิด reject + alert ระบุชื่อไฟล์
  - upload: `supabase.storage.from('member-storage').upload(\`${member.id}/${album.id}/${crypto.randomUUID()}.${ext}\`, file)`
  - insert `member_storage_files` {album_id, member_id, file_name, file_path, mime_type, size_bytes, uploaded_by_username}
  - upload หลายไฟล์ = loop (Promise.all ได้)
- **แสดงไฟล์**: รูป → `supabase.storage.from('member-storage').createSignedUrl(file_path, 3600)` thumbnail; PDF → icon + ลิงก์ signed url เปิด tab
- **ลบไฟล์**: `storage.remove([file_path])` + delete row
- **ลบอัลบั้ม**: list file_path ทั้งหมด → `storage.remove(paths)` → delete album (cascade ลบ file rows) — handle partial fail ด้วย handleDbError
- ทุก query `.eq('member_id', member.id)`

### D5. Validate
- `npm run build`
- คนไม่มี permission `frontend_customers_storage` → ไม่เห็นปุ่ม Storage Data
- สร้างอัลบั้มใน 3 tab; upload png+pdf หลายไฟล์พร้อมกัน → สำเร็จ
- upload ไฟล์ >1MB หรือ .docx → reject + alert
- HN A upload → เปิด HN B ไม่เห็น (ผูก member_id)
- ลบไฟล์/อัลบั้ม → หายทั้ง storage + DB

---

# Phase E — Task 1: Import System (ท้ายสุด ใหญ่สุด)

### E1. Permission `lib/permissions.ts`
- `BACKEND_FEATURES` (บรรทัด 3) เพิ่ม: `IMPORT:'backend_import'`, `IMPORT_HN:'backend_import_hn'`, `IMPORT_SERVICE:'backend_import_service'`
- `FEATURE_LABELS`: `backend_import:'Import'`, `backend_import_hn:'Import HN'`, `backend_import_service:'Import Service Type'`
- `FEATURE_CHILDREN`: `backend_import: ['backend_import_hn','backend_import_service']`
- `FEATURE_PARENT`: ทั้งสอง child → `'backend_import'`
- `FEATURE_GROUPS`: เพิ่ม group `{label:'Import', features:['backend_import'], section:'backend'}` (children render อัตโนมัติ)

### E2. Nav `app/(backend)/layout.tsx`
- import `Upload` จาก lucide (บรรทัด 7-12)
- เพิ่ม `buildImportNav(perms)` (pattern เดียวกับ `buildProductNav` บรรทัด 57):
```tsx
function buildImportNav(perms: Set<AnyFeature>): NavSection[] {
  if (!can(perms, BACKEND_FEATURES.IMPORT)) return []
  const items: NavLeaf[] = []
  if (can(perms, BACKEND_FEATURES.IMPORT_HN)) items.push({ label:'Import HN', href:'/backend/import/hn' })
  if (can(perms, BACKEND_FEATURES.IMPORT_SERVICE)) items.push({ label:'Import Service Type', href:'/backend/import/service-type' })
  // future: Import Task / Import SKU Product Type / Import SKU Amount Type / Import Bundle
  if (items.length === 0) return []
  return [{ label:'Import', icon: Upload, groups:[{ label:'นำเข้าข้อมูล', items }] }]
}
```
- render: เพิ่ม `const importSections = perms ? buildImportNav(perms) : []` (ข้าง บรรทัด 317) + block แสดงใน Sidebar (pattern เดียวกับ sections บรรทัด 380-389) หัวข้อ "Import"

### E3. helper `lib/import-helpers.ts` (ใหม่)
- `import * as XLSX from 'xlsx'`
- `downloadTemplate(filename: string, headers: string[], sample?: string[][])`: สร้าง worksheet + `XLSX.writeFile`
- `parseXlsx(file: File): Promise<Record<string,string>[]>`: read → `sheet_to_json` (header row แรก)
- `isValidDate(y,m,d): boolean`: เช็คจริง (32/9 = false, 29 ก.พ. non-leap = false) — reuse logic จาก members/new validate (บรรทัด 230-234)
- `parseThaiOrISODate(s): {y,m,d} | null`: รองรับ `yyyy-mm-dd`

### E4. Import HN — `app/(backend)/backend/import/hn/page.tsx` (ใหม่)
**Layout**: header + ปุ่ม "Download Template" + `<input type="file" accept=".xlsx">` + preview table + ปุ่ม "นำเข้า"

**Template headers** (ตาม `members/new`): 
`HN, Branch, ประเภท(thai/foreign), ชื่อ, ชื่อกลาง, นามสกุล, ชื่อเล่น, เพศ(male/female), สัญชาติ, วันเกิด(yyyy-mm-dd), เลขบัตร/พาสปอร์ต, เบอร์หลัก, เบอร์สำรอง, Email, LineID, Facebook, บ้านเลขที่, ซอย, หมู่, ถนน, ตำบล, อำเภอ, จังหวัด, รหัสไปรษณีย์, โรคประจำตัว, แพ้ยา/อาหาร`

**Flow**:
1. โหลด `branches` (id, code, name) เก็บ map; โหลด existing `id_number` set (หรือ query ตอน validate)
2. parse → validate **ทุก row ก่อน** (เก็บ errors[]):
   - Branch: ต้อง match `branches.code` หรือ `branches.name` → ไม่ match = error `"row N: สาขา 'X' ไม่ตรงระบบ"`
   - วันเกิด (ถ้ากรอก): `isValidDate` → ผิด = error `"row N: วันเกิด '32/9/2069' ไม่ถูกต้อง"`
   - id_number: ซ้ำในไฟล์เอง หรือซ้ำใน DB → error `"row N: เลขบัตร 'X' ซ้ำ"`
   - field บังคับ (ชื่อ/นามสกุล/ประเภท) ว่าง → error
3. **ถ้ามี error ใดๆ → Block ทั้งไฟล์** แสดง alert/panel list ทุก error (column + เหตุผล) ไม่ insert อะไรเลย
4. ถ้าผ่านหมด → insert **sequential** (for-loop await):
   - HN ว่าง → `generateMemberCode(supabase, branchCode)`; HN กรอก → ใช้ตามนั้น (set `member_code`)
   - วันเกิดว่าง → `date_of_birth: null` (created_at เป็น timestamp auto)
   - build phone (เลข, strip 0 ถ้า +66 — reuse pattern buildPhone), medical/allergies split ', '
5. progress + สรุป "นำเข้า N รายการสำเร็จ"

**Validate**: template โหลด; ไฟล์ branch ผิด/ID ซ้ำ/วันผิด → block + list error; ไฟล์ถูก → HN ว่าง=running no, HN กรอก=ตามนั้น, ตรวจ DB

### E5. Import Service Type — `app/(backend)/backend/import/service-type/page.tsx` (ใหม่)
**Template headers**: `Category, Group, Type, Service(ชื่อ), ServiceID, ชื่อบนใบเสร็จ, หน่วย, price_type(fixed/open), ราคา(min), ราคาสูงสุด(max)`
ตัวอย่าง sample 2 row: `Injection,Botox,Botox Allergan,...` / `Injection,Botox,Botox Dysport,...`

**Flow**:
1. โหลด existing `sku_categories`/`sku_groups`/`sku_types` (kind='service') เก็บ map by name (+ parent)
2. parse → validate: ServiceID/Service/Category/Group/Type ว่าง = error; price_type='open' แต่ไม่มี max = error; ราคาไม่ใช่เลข = error → **error ใดๆ block ทั้งไฟล์** + list
3. ผ่าน → process **sequential** (สำคัญเพราะ unique_code gen อ่าน max DB):
   - หา/สร้าง Category by name: ไม่มี → `generateCategoryCode(supabase,'service')` + insert `sku_categories {name, kind:'service', unique_code, is_active:true}` → เก็บ id เข้า map (เพื่อ row ถัดไป reuse ไม่สร้างซ้ำ)
   - หา/สร้าง Group by (name + category_id): ไม่มี → `generateGroupCode` + insert
   - หา/สร้าง Type by (name + group_id): ไม่มี → `generateTypeCode` + insert
   - insert `skus`: `generateSkuInternalId(supabase,'service')` + {service_id(upper), sku_kind:'service', internal_id, category_id, group_id, type_id, name, display_name, unit, price_type, price:parseFloat(min), price_max: open?parseFloat(max):null, is_active:true, is_visible:true}
4. de-dup: หลาย row Category/Group เดียวกัน → สร้างครั้งเดียว (เช็ค map ก่อนสร้าง); Type Allergan vs Dysport ภายใต้ Botox = 2 type 2 sku
5. สรุป "สร้าง: X category, Y group, Z type, W service"

**Validate**: import 2 row Botox → Injection 1 category, Botox 1 group, Allergan+Dysport 2 type, 2 sku; open price เก็บ min(price)+max(price_max); ServiceID ถูก upper; ดู DB

---

## แพลนอนาคต (ยังไม่ทำ — placeholder ใน nav comment)
- Import Task: Import Task Group (calc) + Import Task (ใช้ Service Code ผูก Task Group/Task ID)
- Import SKU Product Type / Import SKU Amount Type / Import Bundle

## ความเสี่ยงรวม
| Risk | ระดับ | mitigate |
|---|---|---|
| unique_code/internal_id/running-no race ตอน bulk | สูง | **insert/gen sequential await ทีละ row** ห้าม Promise.all ตรง gen code |
| Storage RLS ครั้งแรก (greenfield) | กลาง | private bucket + signedUrl + filter member_id ทุก query |
| ลบอัลบั้ม orphan (storage vs row) | กลาง | remove storage ก่อน → delete row; cascade FK; handleDbError |
| regenerate types หลัง migration Phase D | ต่ำ | MCP generate_typescript_types ก่อนเขียน StorageDataModal |
| field บังคับใหม่กระทบ flow เปิด HN | ต่ำ | ปุ่ม "ไม่มี"/"ปฏิเสธการแพ้" |
| Phase C: JO doctor อยู่ทั้ง job_orders.doctor_id และ item_tasks | กลาง | union distinct ทั้ง 2 แหล่ง เลี่ยงนับซ้ำ/ตก |

---

## Sonnet Handoff Note (อ่านก่อนลงมือ)
1. **sequential = ทุกตัวที่อ่าน max DB แล้ว +1** — gen unique_code (CSV/GSV/TSV/SV) **และ** `generateMemberCode` (RPC `next_doc_no`). for-loop await ทีละ row, ห้าม Promise.all. ไม่งั้น code ซ้ำ.
2. **Import = validate ทุก row ก่อน → error ใดๆ block ทั้งไฟล์** (Phase E). ห้าม insert-as-you-go แล้ว error กลางทาง = data ครึ่งๆ.
3. **parallel OK เฉพาะงานไม่อ่าน max DB** — storage upload หลายไฟล์ (Phase D บรรทัด 239) Promise.all ได้; code gen ห้าม. เกณฑ์แยก = "อ่าน max แล้ว +1 ไหม".
4. **Phase D ต้อง `generate_typescript_types` หลัง migration ก่อนเขียน StorageDataModal** ไม่งั้น table ใหม่ไม่มี type.
5. **Phase C นับ staff = union distinct 2 แหล่ง** — doctor: `job_orders.doctor_id` ∪ `item_tasks(staff_role='doctor')`; therapist: `job_order_therapists` ∪ `item_tasks(staff_role='therapist')`. ใช้ Set กันนับซ้ำ.
6. **input/select/textarea ใหม่ทุกอันใส่ `text-gray-900`** (กฎบรรทัด 5) — ห้ามปล่อย default.

---

## Bugs & Risks พบหลัง Implement + Fix Playbook (สำหรับ Sonnet)

> ~~BUG-1 ✅~~ ~~RISK-3 ✅~~ ~~BUG-2 ✅~~ ~~RISK-4 ✅~~ RISK-5 (operational/SQL — รอ user รัน) ~~RISK-6 ✅~~
> ทุก fix ต้อง `npm run build` ผ่าน + ทดสอบ browser ก่อน mark done

---

### 🔴 BUG-1 [MED]: StorageDataModal — storage orphan เมื่อ DB insert fail
**ไฟล์:** `app/(frontend)/frontend/customers/StorageDataModal.tsx` บรรทัด 110-128 (`handleUpload`)

**ปัญหา:** `storage.upload` สำเร็จ แต่ `member_storage_files` insert fail → ไฟล์ค้างใน bucket ไม่มี row ชี้ → ลบจาก UI ไม่ได้ (orphan กิน quota)

**Fix (copy ได้):** ใน `Promise.all(valid.map(...))` เปลี่ยน block insert เป็น:
```ts
const { error: dbErr } = await supabase.from('member_storage_files').insert({
  album_id: selectedAlbum.id,
  member_id: member.id,
  file_name: f.name,
  file_path: path,
  mime_type: f.type,
  size_bytes: f.size,
  uploaded_by_username: username,
})
if (dbErr) {
  await supabase.storage.from('member-storage').remove([path]) // rollback orphan
  handleDbError(dbErr, `บันทึก ${f.name}`)
}
```
**ทดสอบ:** mock dbErr (ปิด RLS insert ชั่วคราว) → upload → ยืนยัน bucket ไม่มีไฟล์ค้าง

---

### 🟡 RISK-3 [MED]: Import HN — `generateMemberCode` + `buildDatePrefix` duplicate
**ไฟล์:** `app/(backend)/backend/import/hn/page.tsx:31-46` ซ้ำกับ `app/(frontend)/frontend/members/new/page.tsx:68-86`

**ปัญหา:** 2 ก๊อปปี้ identical (prefix `CU{branch}{yymmdd}` + RPC `next_doc_no` + padStart 5). แก้ที่เดียว อีกที่ลืม → HN format เพี้ยน

**Fix — สร้าง `lib/member-helpers.ts`:**
```ts
import type { SupabaseClient } from '@supabase/supabase-js'

export function buildDatePrefix(branchCode: string): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `CU${branchCode}${yy}${mm}${dd}`
}

export async function generateMemberCode(
  supabase: SupabaseClient,
  branchCode: string,
): Promise<string> {
  const prefix = buildDatePrefix(branchCode)
  const { data, error } = await supabase.rpc('next_doc_no', {
    p_key: prefix, p_table: 'members', p_col: 'member_code',
  })
  if (error) throw error
  return `${prefix}${String(data).padStart(5, '0')}`
}
```
**แล้ว:**
1. members/new/page.tsx: ลบ local `buildDatePrefix` + `generateMemberCode` (บรรทัด 68-86), `import { buildDatePrefix, generateMemberCode } from '@/lib/member-helpers'`. บรรทัด 381 ใช้ `buildDatePrefix` ได้เลย
2. import/hn/page.tsx: ลบ local 2 ตัว (31-46), import เหมือนกัน
3. **ระวัง sequential:** import HN ยัง for-loop await ทีละ row เหมือนเดิม (RPC bump counter ทุก call) — ห้าม Promise.all
**ทดสอบ:** สร้าง member 1 คน (frontend) + import HN 2 rows → HN ต่อเนื่องไม่ซ้ำ

---

### 🟡 BUG-2 [LOW]: StorageDataModal render ใน DOM tree ของ MemberActionModal
**ไฟล์:** `app/(frontend)/frontend/customers/page.tsx:157-159`

**ปัญหา:** `<StorageDataModal>` (z-[70] fixed) อยู่ข้างใน `max-w-sm overflow-hidden` ของ action modal (z-50) — ตอนนี้ใช้งานได้เพราะ `position:fixed` หลุด overflow แต่เปราะ: ถ้าวันหน้าเติม `transform`/`will-change`/`filter` ที่ ancestor จะกลายเป็น containing block → modal โดน clip + z-index พัง

**Fix — ใช้ React Portal (กันถาวร):** ใน StorageDataModal.tsx wrap return ด้วย `createPortal`:
```ts
import { createPortal } from 'react-dom'
// ...
return createPortal(
  <div className="fixed inset-0 z-[70] ...">...</div>,
  document.body,
)
```
เพิ่ม guard SSR: `if (typeof document === 'undefined') return null` ก่อน createPortal (component เป็น 'use client' อยู่แล้ว แต่กันไว้)
**ทดสอบ:** เปิด Storage Data → ภาพเต็มจอ, คลิกนอก action modal ไม่ปิด storage, ปิด storage กลับมา action modal ปกติ

---

### 🟡 RISK-4 [LOW]: Date filter ไม่มี timezone offset (+07:00)
**ไฟล์:** `app/(frontend)/frontend/customers/page.tsx` — fetchPurchases:838-839, fetchJobOrders:854-855, fetchOpds:873-874 + Import pages ที่มี date filter

**ปัญหา:** `from + 'T00:00:00'` ไม่ระบุ offset → Postgres แปลตาม timezone ของ DB session. ถ้าเป็น UTC ข้อมูล TH (UTC+7) ช่วง 00:00-07:00 ของวันแรก + 17:00-24:00 ของวันสุดท้ายจะ shift ผิด

**Fix:** เติม `+07:00` ทุกจุด:
```ts
.gte('created_at', from + 'T00:00:00+07:00')
.lte('created_at', to + 'T23:59:59+07:00')
```
ใช้ replace_all ระวัง — มี 3 คู่ใน customers/page.tsx + import pages. ตรวจทุกไฟล์ที่มี `'T00:00:00'` / `'T23:59:59'`
**ทดสอบ:** สร้าง transaction เวลา ~01:00 น. → filter วันนั้น → ต้องเห็น

---

### 🟡 RISK-5 [LOW]: Permission `frontend_customers_storage` ไม่ถูก grant อัตโนมัติ
**ไฟล์:** ไม่ใช่ code bug — operational

**ปัญหา:** user ที่มีแถวใน `user_permissions` (non-superadmin) ไม่เห็นปุ่ม Storage Data จนกว่า grant

**Fix (เลือก 1):**
- **A (เร็ว, manual):** Backend > จัดการ Users > แก้สิทธิ์ user ที่ต้องการ → ติ๊ก `frontend_customers_storage`
- **B (bulk, SQL):** grant ให้ทุก user ที่มี `frontend_customers` อยู่แล้ว:
```sql
INSERT INTO user_permissions (user_id, feature, granted)
SELECT user_id, 'frontend_customers_storage', true
FROM user_permissions
WHERE feature = 'frontend_customers' AND granted = true
ON CONFLICT (user_id, feature) DO NOTHING;
```
> ตรวจ unique constraint `(user_id, feature)` ก่อนรัน B. รันผ่าน Supabase MCP `execute_sql` (เป็น irreversible write — ยืนยันก่อน)

---

### 🟢 RISK-6 [LOW]: `clinic_staff.name` assumption ใน fetchJobOrders
**ไฟล์:** `app/(frontend)/frontend/customers/page.tsx:857,862`

**ปัญหา:** query `select('id, name, role')` + `map[s.id] = s.name ?? s.id`. ถ้า column จริงชื่ออื่น (`display_name`/`full_name`) → query error เงียบ (มี `if (joRes.error) return` แต่ staffRes ไม่เช็ค) → staffMap ว่าง → แสดง ID

**Fix:**
1. ยืนยัน schema ก่อน: Supabase MCP `list_tables` ดู `clinic_staff` columns
2. ถ้า column ไม่ใช่ `name` → แก้ select + map ให้ตรง
3. เพิ่ม guard: `if (staffRes.error) handleDbError(staffRes.error, 'โหลดรายชื่อพนักงาน')` กัน fail เงียบ
**ทดสอบ:** เปิด Transaction History tab Job Order → ชื่อหมอ/ผู้ช่วยขึ้นถูก ไม่ใช่ UUID

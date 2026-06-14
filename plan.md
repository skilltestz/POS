# Plan — Clinic-CRM

## ✅ Completed Waves

- **Wave 1–4**: Report infrastructure, Sale-Counselor, Complimentary, DB P0 POS atomicity, Feature C import redesign
- **Wave 5**: SKU & Bundle Management Overhaul (A1–A5 edit modal + bulk create + pagination, B1–B3 nav restructure)
- **Wave 6**: User Management + Dashboard Config Fixes (D1 RLS fix, D2 password validation, E1–E2 bulk select/clear, F1 remove HN/OPD sub-permissions)
- **Wave 7**: Approvals Stability Audit (G1 reject API, G2 RPC error checks, G3 CC/CP scope, G4 claim-first, G5 wallet guard, G6 badge event, G7 409 handling, G8 useAlert, G9 load gen counter, G10 confirm dialog)
- **Wave 8**: Report Builder Group-By / Summary Mode + Payment Channel Split (H1–H5 aggregateRows + mode toggle + dimension picker + summary table + SavedConfig v2 + export + payment split view)

---

## ✅ Wave 9 — Receipt Printing (ใบเสร็จรับเงิน) — DONE

> ✅ I1 ตาราง receipt_settings + bucket receipt-assets + I2 หน้าตั้งค่าใบเสร็จ + I3 lib/baht-text.ts + I4 หน้า print A4 + I5 ปุ่ม Print Receipt (ซ่อน CP)
> ✅ J1 A4 live preview + J2 ลบ logo เก่าเมื่อ upload ใหม่ + J3 รับชำระเป็น/Receive รวม cell ชิดซ้าย + J4 บาทถ้วน 2 ภาษา + J5 ลด font ตาราง text-xs

**Files**: `backend/settings/receipt/page.tsx`, `approvals/receipt/[id]/page.tsx`, `lib/baht-text.ts`

---

## ✅ Wave 10 — Customer Management: Void + Convert — IMPLEMENTED (build ผ่าน, ยังไม่ทดสอบ UI)

> Implemented 2026-06-13. DB migration `wave10_void_convert_schema` + `rpc_void_transaction` + `rpc_convert_transaction` + API routes + CustomerTxManager UI + permissions + nav.

### Locked Decisions

**Void**: ทุก service ใน tx ต้อง `qty_used=0 AND qty_locked=0` → status confirmed → `void`. Soft-delete service_balance (`is_voided=true`). คืน wallet เฉพาะ `channel_type='wallet'`. ไม่คืน cash/transfer/credit.

**Convert**: มูลค่า = Σ `(qty_total−qty_used−qty_locked) × unit_value` ของ service rows. Zero-out service_balance. Top-up Wallet. Gen CV transaction (prefix `CV{branch}{YYYY}{MM}{00001}`). status → `converted`.

**Audit**: เก็บ `voided_by/at/username/reason` + `converted_by/at/username/remark` + `source_transaction_id`.

### Wave 10 Research Findings (A–F)

#### A. RPC Definitions

**`next_sequence(p_key text)`** — atomic INSERT ON CONFLICT DO UPDATE last_val+1. ไม่มี seed.

**Doc No. formats**:
| No. | Format | Sequence Key |
|---|---|---|
| transaction_no | `TX{branch}{YY}{MM}{DD}{00001}` | `TX{branch}{yymmdd}` |
| contract_no CC | `CC{branch}{YYYY}{MM}{00001}` | `CC{branch}{yyyymm}` |
| contract_no CP | `CP{branch}{YYYY}{MM}{00001}` | `CP{branch}{yyyymm}` |
| CV (convert) | `CV{branch}{YYYY}{MM}{00001}` | `CV{branch}{yyyymm}` |

**`rpc_populate_service_balance`**: `unit_value = net_amount/qty`. INSERT ON CONFLICT DO NOTHING. Void: `UPDATE service_balance SET is_voided=true WHERE transaction_id=p_tx`.

**`rpc_wallet_deduct`**: idempotency via `type='usage'`. FOR UPDATE lock. FIFO drain `type='topup' AND remaining_amount>0 ORDER BY created_at ASC`.

**`rpc_wallet_topup`**: INSERT ON CONFLICT DO UPDATE balance+=p_amount. INSERT `type='topup'`. **ไม่มี idempotency**.

#### B. Schema

**`transactions`**: status CHECK = `pending_approval|confirmed|cancelled|void|converted`. มี audit cols `voided_*` + `converted_*` + `source_transaction_id` ครบ.

**`service_balance`**: มี `is_voided`, `voided_at`, `converted_to_wallet`, `converted_at`, `convert_reason` ครบแล้ว.

**`deposit_transactions`**: type = `'topup'` / `'usage'` / `'void'`. `remaining_amount` tracking.

**`transaction_payments`**: `channel_type text`, `amount`, `is_complimentary`, `sub_type`.

#### C. Transaction No. Generation

Source: `app/api/pos/save/route.ts:26` → `rpc_pos_save`. CV: `next_sequence('CV'||branch||yyyy||mm)`.

#### D. Member Search Pattern

`MemberPickerModal` default: members registered today. Void page: members ที่ **ซื้อ** วันนั้น (join transactions, branch isolation, status='confirmed'). Exclude rule: แสดงทั้งหมด → click → query tx → flag eligibility ต่อ tx.

#### E. Patterns Mirrored

- Void = reject API pattern + RPC side effects (SB reverse + wallet restore)
- qty_locked release via `rpc_service_balance_qty_update`

#### F. Report Exclusion ✅

ทุกรายงาน filter `status='confirmed'` อยู่แล้ว → void/converted หายอัตโนมัติ (ยกเว้น cash-based ต้องเพิ่ม 'converted' — ดู Wave 11). Doctor DF: join ผ่าน `job_orders.status='finish'` → ไม่กระทบ.

---

## 🔧 Wave 11 — Split Wallet (Deposit / Convert) + Performance Exclusion — ✅ IMPLEMENTED (build ไม่เพิ่ม error, ยังไม่ทดสอบ UI ใน browser)

> **Implemented 2026-06-14:**
> - **DB** (Supabase `zyvcxjtdzunswefdzfvh`): migration `wave11_wallet_split_schema` (`deposit_wallets.convert_balance` + `deposit_transactions.wallet_kind` default 'deposit') + `wave11_wallet_payment_sub_type_fix` (migrate wallet payment sub_type → 'deposit')
> - **RPC**: `rpc_wallet_topup(+p_kind)` + `rpc_wallet_deduct(+p_kind, FIFO+idempotency ภายในก้อน)` + `rpc_convert_transaction` (topup kind='convert')
> - **API**: `/api/wallet/balance` → `{balance, deposit, convert, total}`; `confirm/route.ts` (topup kind='deposit', deduct แยก 2 ก้อน per kind + balance guard per pool)
> - **POS UI**: `pos/page.tsx` (`walletBalances:{deposit,convert}` + validate per kind); `PaymentModal.tsx` (เลือก Deposit/Convert channel → แสดง balance ก้อนนั้น + warning per kind)
> - **Settings**: `payment-channels/page.tsx` lock wallet — สร้าง wallet ใหม่ไม่ได้, sub_type manager ซ่อนสำหรับ wallet, type locked ตอน edit wallet
> - **Reports**: sale-counselor/agent/branch-sale → `.in('status',['confirmed','converted'])`; doctor-consult → fetch payments + หัก wallet-convert portion proportional (คง status='confirmed')
> - **ค้าง**: ทดสอบ flow จริงใน browser (POS จ่าย 2 ก้อน, confirm, รายงาน) + verify CV ไม่ทำยอด cash-report เพี้ยน

> **เป้าหมาย**: เงินจาก Convert ไม่ถูกนับเป็น Performance ซ้ำ. แยก Wallet 2 ก้อน: **Deposit** (จากซื้อ Amount Type) + **Convert** (จาก Convert คอร์ส Wave 10). Doctor-Consult หัก wallet-convert; cash-based reports เพิ่ม status 'converted'.

### Core Architecture: 2-Pool Wallet

Wallet 2 sub-type คงที่: **Deposit** (วงเงินมัดจำ) + **Convert** (จาก Wave 10 rpc_convert).

POS: เลือก Wallet → เห็น balance แยก 2 ก้อน → จ่ายได้ทั้งคู่ (2 payment lines) → `transaction_payments.sub_type = 'deposit' | 'convert'`.

### Report Rules (LOCKED)

ตัวอย่าง: ซื้อ 10,000 = Cash 5,000 + Wallet 5,000 (Deposit 2,300 + Convert 2,700)

| รายงาน | นับเป็น | ผล |
|---|---|---|
| Doctor Consult | Cash + Wallet-Deposit (**exclude Convert**) | 7,300 |
| Daily-payment | แยก label ทุกช่อง | Cash 5K / W-Dep 2.3K / W-Conv 2.7K |
| Agent | Cash only | 5,000 |
| Sale-counselor | Cash only | 5,000 |
| Branch performance | Cash only | 5,000 |
| DF / TX | net_amount/qty ไม่กระทบ | ไม่เปลี่ยน |

⚠️ cash-based (counselor/agent/branch): ต้องเพิ่ม `'converted'` ใน status filter — contract เดิมที่ถูก Convert **ต้องไม่หาย** (cash เข้าแล้วตอนขาย).

### 📊 Report Measurement Map (verified 2026-06-14)

Helpers: `app/(backend)/backend/reports/_components/report-utils.ts`
- `CASH_TYPES = {'cash','credit','transfer'}` (line 61) — wallet ตัดออกโดย default
- `cashSum(payments)` = Σ amount ∈ CASH_TYPES & !is_complimentary
- `computeSellerValues` (line 94): perf = `subtotal × billRatio × cashRatio`

| รายงาน | file:line | สูตรปัจจุบัน | wallet นับ | แก้อะไร |
|---|---|---|---|---|
| Sale-counselor | `sale-counselor/page.tsx:110` | cashRatio × subtotal | ❌ | `.in('status',['confirmed','converted'])` |
| Agent | `agent/page.tsx:95` | cashRatio | ❌ | `.in('status',['confirmed','converted'])` |
| Branch perf | `branch-sale/page.tsx:59` | cashSum × share_pct | ❌ | `.in('status',['confirmed','converted'])` |
| Doctor Consult | `backoffice/doctor-consult/page.tsx:103` | net_amount × share_pct × rate (**ไม่ fetch payments**) | ✅ นับทั้งหมด | fetch payments → หัก sub_type='convert' portion |
| Daily-payment | `backoffice/daily-payment/page.tsx:60` | paymentLevels() → {category,group,type} | ✅ | อัตโนมัติหลัง sub_type migrate ✅ |
| Report Builder | `customize/page.tsx` H5 | payment split | ✅ | อัตโนมัติหลัง sub_type migrate ✅ |

---

### 🔍 Wave 11 Research Findings (รวบรวม 2026-06-14)

#### A. Wallet Pool / Ledger (DB)

**`deposit_wallets`** — 5 columns (id, member_id, balance, created_at, updated_at):
- ❌ ไม่มี `convert_balance` ❌ ไม่มี `wallet_kind`
- 3 live rows; sample balance: 94,000 / 75,130 / 64,870

**`deposit_transactions`** — 10 columns (id, wallet_id, contract_id, receipt_id, type, amount, created_at, transaction_id, remaining_amount, member_id):
- ❌ ไม่มี `wallet_kind`
- Current type values: `topup` (4 rows), `usage` (1 row)

**`rpc_wallet_topup` (full)**:
```sql
INSERT deposit_wallets ON CONFLICT(member_id) DO UPDATE balance+=p_amount, updated_at=NOW()
RETURNING id INTO v_wallet_id
INSERT deposit_transactions(wallet_id, member_id, transaction_id, type='topup', amount, remaining_amount=amount)
```
⚠️ ไม่มี idempotency. ไม่มี `p_kind`. ต้อง modify + ADD `p_kind text DEFAULT 'deposit'`.

**`rpc_wallet_deduct` (full)**:
```sql
-- Idempotency: skip if type='usage' exists for this transaction_id
-- FOR UPDATE lock deposit_wallets
-- Balance re-check under lock (raise EXCEPTION if insufficient)
-- UPDATE balance -= p_amount
-- INSERT type='usage'
-- FIFO: SELECT FROM deposit_transactions WHERE type='topup' AND remaining_amount>0
--   ORDER BY created_at ASC FOR UPDATE → decrement remaining_amount
```
⚠️ FIFO drains ALL topup rows ไม่แยก kind. ต้อง ADD `wallet_kind` filter.

**Migration needed**:
```sql
-- 1. Split wallet balance
ALTER TABLE deposit_wallets ADD COLUMN convert_balance numeric NOT NULL DEFAULT 0;
-- 2. Track wallet kind on ledger rows
ALTER TABLE deposit_transactions ADD COLUMN wallet_kind text NOT NULL DEFAULT 'deposit';
-- 3. Migrate old wallet payment sub_type
UPDATE transaction_payments SET sub_type='deposit'
  WHERE channel_type='wallet' AND (sub_type IS NULL OR sub_type='วงเงินมัดจำ');
```
Existing topup rows → `wallet_kind='deposit'` by DEFAULT — ไม่ต้อง backfill แยก.

**New RPC signatures**:
```sql
rpc_wallet_topup(p_member_id uuid, p_transaction_id uuid, p_amount numeric, p_kind text DEFAULT 'deposit')
-- if p_kind='deposit': balance += p_amount
-- if p_kind='convert': convert_balance += p_amount
-- INSERT deposit_transactions wallet_kind=p_kind

rpc_wallet_deduct(p_member_id uuid, p_transaction_id uuid, p_amount numeric, p_kind text DEFAULT 'deposit')
-- idempotency: check type='usage' AND wallet_kind=p_kind for this transaction_id
-- FOR UPDATE lock
-- deduct from balance or convert_balance per kind
-- FIFO: filter AND wallet_kind=p_kind
-- INSERT type='usage', wallet_kind=p_kind
```

#### B. Payment Channels + sub_type (DB)

**`payment_channels` wallet rows — อยู่แล้ว!**:
```
id=ce1eabd3  name='Deposit'  type='wallet'  sub_type='deposit'  is_active=true  sort=40
id=6d20d994  name='Convert'  type='wallet'  sub_type='convert'  is_active=true  sort=41
```
✅ **ไม่ต้อง seed** — Deposit/Convert channel มีอยู่แล้ว

**`transaction_payments` wallet sub_type ปัจจุบัน**:
```
channel_type='wallet'  sub_type='วงเงินมัดจำ'  cnt=1
```
⚠️ 1 live row ต้อง migrate → `sub_type='deposit'`

**payment-channels settings** (`backend/settings/payment-channels/page.tsx`) — LOCKED WALLET SECTION:
- ปัจจุบัน: wallet ใช้ `payment_channel_sub_types` join table, `addSubType()` เพิ่มได้ไม่จำกัด
- **Wave 11 changes (lock wallet section)**:
  - **ห้ามสร้างใหม่**: ซ่อน/disable ปุ่ม "เพิ่ม Channel" สำหรับ type='wallet' — ไม่มี form สร้าง wallet channel ใหม่
  - **ห้ามลบ**: ซ่อน delete button สำหรับ Deposit + Convert rows (2 rows นี้ permanent)
  - **ห้ามแก้ sub_type**: ซ่อน `payment_channel_sub_types` management section ทั้งหมดสำหรับ wallet channels (channel ตัวเองคือ sub_type แล้ว)
  - อนุญาตแค่ toggle `is_active` บน Deposit / Convert
  - แสดง label ชัดเจนว่า "Wallet channels (Deposit / Convert) ถูกกำหนดโดยระบบ ไม่สามารถแก้ไขได้"

#### C. POS Payment Flow (Code)

**`pos/page.tsx`**:
- `walletBalance: number | null` (line 116) จาก `fetch('/api/wallet/balance?member_id=...')` → ต้องเปลี่ยน response เป็น `{deposit: number, convert: number, total: number}`
- `paymentLines: PaymentLine[]` (line 90) → build `transaction_payments`
- validation (line 471): `totalWalletPay > walletBalance` → ต้องแยกต่อ kind: depositPay ≤ depositBalance, convertPay ≤ convertBalance

**`transaction_payments` ที่ส่งไป** (lines 718–727):
```ts
{ payment_channel_id, channel_name, channel_type: 'wallet', sub_type: l.subType, amount }
```
✅ `sub_type` ส่งอยู่แล้ว — payment_channels Deposit.sub_type='deposit', Convert.sub_type='convert' → pass ผ่านอัตโนมัติ

**`PaymentModal.tsx` — UX ใหม่**:

ปัจจุบัน: แท็บ Wallet → channel เดียว → balance รวม → กรอกจำนวน

**UX ใหม่**: แท็บ Wallet → แสดง 2 card แยก:
```
┌─────────────────────┐  ┌─────────────────────┐
│  💰 Deposit (วงเงิน)│  │  🔄 Convert          │
│  คงเหลือ: ฿2,300    │  │  คงเหลือ: ฿2,700    │
│  [กรอกจำนวน ____]   │  │  [กรอกจำนวน ____]   │
│  [+ เพิ่ม]          │  │  [+ เพิ่ม]          │
└─────────────────────┘  └─────────────────────┘
```
- แต่ละ card ใช้ balance ของตัวเอง (depositBalance / convertBalance)
- validate: amount ≤ balance ของ card นั้น → error per card
- กด "เพิ่ม" → เพิ่ม PaymentLine เข้า paymentLines แยกกัน → payment lines 2 บรรทัดได้
- ไม่ต้องมี sub_type picker แยก (channel card ตัวเองคือ Deposit หรือ Convert)
- `channelsOfType('wallet')` return 2 channels → render เป็น 2 card อัตโนมัติ

**Code changes ใน PaymentModal.tsx**:
- `availableWallet` (line 46): ลบ → แทนด้วย per-channel balance: `walletBalances[ch.id]`
- prop `walletBalance: number` → เปลี่ยนเป็น `walletBalances: Record<channelId, number>`
- `walletBalances` คำนวณจาก: `{[depositChannelId]: depositBalance, [convertChannelId]: convertBalance}`

**`/api/wallet/balance`**: ต้องเปลี่ยน response → `{ deposit: number, convert: number, total: number }`

#### D. Top-up / Deduct Call Sites

```
rpc_wallet_topup:
  app/api/approvals/confirm/route.ts:213  ← sku_kind='deposit' → ADD p_kind='deposit'

rpc_wallet_deduct:
  app/api/approvals/confirm/route.ts:231  ← total wallet pay → แยก per kind + 2 calls

rpc_convert_transaction (internal):
  PERFORM rpc_wallet_topup(...) → ADD 'convert' as kind
```

**`confirm/route.ts` wallet section**:
- lines 198–226: loop items, `sku_kind='deposit'` → `rpc_wallet_topup(p_member_id, p_tx_id, topUpAmount, 'deposit')`
- lines 228–243: แยก `totalWalletPay` ต่อ kind:
  ```ts
  const depositPay = payments.filter(p => p.channel_type==='wallet' && p.sub_type==='deposit').reduce(...)
  const convertPay = payments.filter(p => p.channel_type==='wallet' && p.sub_type==='convert').reduce(...)
  if (depositPay > 0) await rpc_wallet_deduct(..., 'deposit')
  if (convertPay > 0) await rpc_wallet_deduct(..., 'convert')
  ```

#### E. Per-Report Changes

**Sale-counselor/Agent/Branch** — simple 1-line fix:
```ts
.in('status', ['confirmed', 'converted'])  // was: .eq('status','confirmed')
```
CV transactions มี cash=0 → cashRatio=0 → ไม่กระทบยอด ✅

**Doctor-Consult** (`backoffice/doctor-consult/page.tsx:103`) — ปัจจุบัน **ไม่ fetch payments เลย**:
- ADD ใน query: `transaction_payments(channel_type, sub_type, amount)` joined to tx
- สูตรใหม่ per tx:
  ```ts
  const convertWalletPortion = payments
    .filter(p => p.channel_type === 'wallet' && p.sub_type === 'convert')
    .reduce((s, p) => s + p.amount, 0)
  const effectiveNet = item.net_amount - (convertWalletPortion * item.net_amount / tx.total)
  ```
  (allocate convert portion proportionally per item)
- converted-contract retroactive: **ไม่หัก** (หมอได้รับตอนขายแล้ว — ยืนยัน)

**Daily-payment + Report Builder**: ทำงานอัตโนมัติหลัง sub_type migrate ✅

---

### 🚨 Key Surprises (ต้องแก้แผนเดิม)

1. **payment_channels มี Deposit + Convert อยู่แล้ว** — ไม่ต้อง seed
2. **POS PaymentModal รองรับ multi-wallet channel** — UI ทำงานได้เกือบทันทีหลัง balance API แยก
3. **rpc_wallet_deduct FIFO ไม่แยก kind** — ต้อง ADD `wallet_kind` ใน deposit_transactions + แก้ RPC
4. **rpc_wallet_topup ไม่มี idempotency** — Convert topup เสี่ยง double-call ถ้า retry
5. **1 live wallet payment sub_type='วงเงินมัดจำ'** — ต้อง migrate ก่อน deploy
6. **payment-channels settings**: ปัจจุบัน wallet เพิ่ม sub_type ได้ไม่จำกัด + ลบ channel ได้ → ต้อง lock ทั้งหมด

---

### Open Decisions (ยืนยันก่อน implement)

- [ ] **Wallet balance storage**: `convert_balance` column บน `deposit_wallets` (แนะนำ — 1 row/member, query ง่าย) vs 2 rows per member ← **ตัดสินใจก่อน DB migration**
- [ ] **Doctor-consult**: converted-contract retroactive หัก consult ไหม → น่าจะ "ไม่" (ยืนยัน)
- [ ] **Status filter cash-based**: เพิ่ม 'converted' เท่านั้น (void ยังคง exclude) → ยืนยัน

---

### Surfaces ที่ต้องแก้ (Implementation Order)

1. **DB migration** (Supabase MCP `apply_migration`):
   - `deposit_wallets`: ADD `convert_balance numeric NOT NULL DEFAULT 0`
   - `deposit_transactions`: ADD `wallet_kind text NOT NULL DEFAULT 'deposit'`
   - `transaction_payments`: UPDATE sub_type='deposit' WHERE channel_type='wallet' AND old sub_type
2. **RPC** `rpc_wallet_topup` — ADD `p_kind` param, credit ก้อนที่ถูก, write `wallet_kind`
3. **RPC** `rpc_wallet_deduct` — ADD `p_kind` param, deduct ก้อนที่ถูก, FIFO ภายใน kind
4. **RPC** `rpc_convert_transaction` — แก้ `PERFORM rpc_wallet_topup(...)` → ADD `'convert'`
5. **`/api/wallet/balance`** — response `{deposit, convert, total}`
6. **`confirm/route.ts`** — topup ADD p_kind='deposit', deduct แยก 2 calls per kind
7. **POS UI** (`pos/page.tsx`, `PaymentModal.tsx`):
   - `walletBalance` → `walletBalances: {deposit, convert}`
   - PaymentModal แท็บ Wallet: render 2 card (Deposit / Convert) แต่ละ card แสดง balance ตัวเอง
   - validate per card (amount ≤ card's balance), เพิ่มได้ทั้งคู่ (2 PaymentLines)
   - ลบ `availableWallet` รวม → แทน per-channel balance
8. **payment-channels settings** (`backend/settings/payment-channels/page.tsx`):
   - ซ่อนปุ่มสร้าง channel ใหม่ สำหรับ type='wallet' (ห้ามสร้าง wallet channel เพิ่ม)
   - ซ่อน delete button สำหรับ wallet channels (Deposit + Convert permanent)
   - ซ่อน `payment_channel_sub_types` section ทั้งหมดสำหรับ wallet channels
   - อนุญาตแค่ toggle is_active
9. **Reports** — counselor/agent/branch status filter; doctor-consult formula

### Acceptance

- [ ] POS แท็บ Wallet แสดง 2 card (Deposit / Convert) พร้อม balance ตัวเอง
- [ ] กรอก amount ใน Deposit card ≤ depositBalance (error ถ้าเกิน), Convert card เช่นกัน
- [ ] จ่าย Deposit + Convert พร้อมกัน = 2 PaymentLines ใน transaction_payments
- [ ] payment-channels settings: ไม่มีปุ่มสร้าง wallet channel ใหม่, ไม่มีปุ่ม delete บน Deposit/Convert
- [ ] rpc_wallet_topup/deduct เขียน wallet_kind ถูก
- [ ] FIFO deduct ภายใน kind เท่านั้น (ไม่ cross-pool)
- [ ] convert_balance เพิ่มเมื่อ Convert คอร์ส; deposit_balance เพิ่มเมื่อซื้อ Amount Type
- [ ] Doctor-consult ค่าลดลงเมื่อจ่าย wallet-convert
- [ ] sale-counselor/agent/branch: contract converted ยังนับ cash ตอนขาย
- [ ] daily-payment แสดง Deposit/Convert แยก label
- [ ] Build ผ่าน

---

## 🔧 Wave 12 — Bug Fixes (Approvals realtime + Branches form + Dashboard permission) — ✅ IMPLEMENTED (2026-06-14)

> **Implemented 2026-06-14:**
> - **Task 3b** `lib/permissions.ts`: `FEATURE_CHILDREN.backend_dashboard` → `[]`; ลบ 2 entries ใน `FEATURE_PARENT` (revenue_branch/seller). คง constants+labels. Grep ยืนยันใช้แค่ permissions.ts เอง.
> - **Task 1** (realtime badge): **ไม่ต้องแก้** — verified ผ่าน SQL ว่า DB พร้อมแล้ว: `transactions` อยู่ใน `supabase_realtime` publication (migration `enable_realtime_transactions` 20260613115900 apply แล้ว), RLS policy `auth_all using=true` (เห็นทุก row), replica identity default (พอสำหรับ INSERT/UPDATE). **Plan root cause เดิมผิด** — bug น่าจะหายแล้วหลัง migration นั้น. ต้องทดสอบ 2-browser ยืนยัน.
> - **Task 3a** `app/(backend)/backend/page.tsx`: guard `if (!layouts || layouts.length === 0)` (ครอบ null loading state) + ลบ loading skeleton (dead code) + ลบ redundant grid condition.
> - **Task 2** `app/(backend)/backend/branches/page.tsx`: (1) ลบช่องชื่อสาขาซ้ำใน CREATE grid; (2) ย้าย `FormFields`+`inputCls` ออกเป็น top-level (แก้ focus loss/พิมพ์ทีละตัว — สาเหตุคือ component define ใน render → re-mount ทุก keystroke); (3) map error 23505 `branches_code_key` → "ตัวย่อสาขาซ้ำ กรุณาใช้ตัวย่ออื่น".
> - **Build**: ไฟล์ Wave 12 ทั้งหมด tsc ผ่าน. ⚠️ มี pre-existing error ใน `app/(backend)/layout.tsx:163,165` (`NavItem` ไม่มี `href`) จากงาน **Customer Management** ที่ยังค้าง (uncommitted session ก่อน) — ไม่เกี่ยว Wave 12, block build รวม.
> - **layout.tsx customer nav fixed**: `ExpandableSection` เพิ่ม `itemActive` helper (guard `NavParent` ที่ไม่มี `href`) — mirror pattern จาก `ExpandableGroup`. tsc ผ่าน.
> - **Dashboard ออกจาก users page**: ลบ `backend_dashboard` จาก `FEATURE_GROUPS` (`lib/permissions.ts:164`) → ไม่แสดง checkbox ใน `/backend/users`. `backend_dashboard` ไม่มี gate ที่ไหน → `/backend` landing เข้าได้เสมอ (Dashboard charts มาจาก Role/Canvas `user_dashboard_layouts` ไม่ใช่ feature perm).
> - **Build เขียว**: `npm run build` ผ่าน. `next.config.ts` มี `typescript.ignoreBuildErrors:true` + `eslint.ignoreDuringBuilds:true` → 30 tsc type-warnings (pre-existing Supabase client typing) ไม่ block build. ไม่แตะ 8 ไฟล์เสี่ยงเพื่อเลี่ยงบัคใหม่.
> - **ค้าง**: ทดสอบ 2-browser (Task 1 realtime) + branches form ใน browser (Task 2)

> ส่งงานต่อ session ใหม่. Research บางส่วนทำแล้ว (2026-06-14) — ดู Findings ใต้แต่ละ task.

### Task 1 — Approvals badge ไม่ refresh realtime

**อาการ**: มีคำขออนุมัติใหม่ → badge แดงไม่ขึ้นจนกว่าจะ refresh. แต่หลังอนุมัติ/ปฏิเสธ badge หายเอง (ทำงาน)

**Root cause (verified ผ่าน SQL)**:
- `app/(backend)/layout.tsx:337-341` subscribe channel `approvals-badge` บน `postgres_changes` table `transactions` แล้ว + poll 60s + `approvals-refresh` event
- **`transactions` ไม่อยู่ใน `supabase_realtime` publication** → INSERT/UPDATE ไม่ push ออกมา → badge ขาเข้าไม่ทำงาน (ขึ้นเฉพาะตอน poll/refresh)
- "หลังอนุมัติหายเอง" = `approvals-refresh` CustomEvent จาก approvals page ทำงาน (ไม่ใช่ realtime)
- `transactions` RLS = ON (`relrowsecurity=true`) → realtime ส่งเฉพาะ row ที่ผ่าน RLS ของ subscriber

**Fix**:
1. เพิ่ม `transactions` เข้า publication: `ALTER PUBLICATION supabase_realtime ADD TABLE transactions;` (migration)
   - ⚠️ Future Backlog เคยระบุ migration `enable_realtime_transactions` ทำแล้ว — **แต่ SQL ยืนยันว่ายังไม่อยู่จริง** → ต้อง apply
2. Verify RLS policy ของ `transactions` ให้ approver (CC/CP) SELECT INSERT row ใหม่เห็น (ไม่งั้น realtime กรองทิ้ง)

**Data ต้องเก็บเพิ่ม**:
- [ ] `SELECT * FROM pg_policies WHERE tablename='transactions';` — ดู SELECT policy ครอบ pending_approval rows ของ branch ไหม
- [ ] ทดสอบหลัง ADD publication: เปิด 2 browser (ผู้ขาย + ผู้อนุมัติ) → ขายรายการ → badge ขึ้นทันทีไหม

### Task 2 — `/backend/branches/page.tsx` (3 bugs)

**Path จริง**: `app/(backend)/backend/branches/page.tsx` (มีจริง — path ใน task ผิดเล็กน้อย)

**Bugs**:
1. **ช่องชื่อสาขาซ้ำ 2 ช่อง** → ลบเหลือ 1
2. **พิมพ์ได้ทีละ 1 ตัวอักษร** (ที่อยู่/ถนน/ตำบล/อำเภอ) → controlled input re-render/focus loss. น่าจะ: input component ถูก define ใน render (re-mount ทุก keystroke) หรือ `key` เปลี่ยน หรือ onChange ผ่าน object ที่ replace ทั้งก้อน. Fix: lift input definitions, ใช้ stable onChange
3. **error `branches_code_key`** (ตัวย่อซ้ำ) → map message เป็น `"ตัวย่อสาขาซ้ำ กรุณาใช้ตัวย่ออื่นค่ะ"`

**Data ต้องเก็บก่อนแก้**:
- [ ] อ่าน `app/(backend)/backend/branches/page.tsx` เต็ม — หา (a) สอง input ชื่อสาขา, (b) สาเหตุพิมพ์ทีละตัว (input render pattern), (c) จุด catch insert error
- [ ] ดู pattern error-map ที่โปรเจกต์ใช้ (เทียบ `payment-channels` / `usermanagement` ว่า map unique violation ยังไง) — mirror ให้ consistent

### Task 3 — Dashboard permission (user ไม่มีสิทธิ์)

**3a — `/backend/page.tsx` กระพริบ date-picker ก่อนหน้าว่าง**
- Path: `app/(backend)/backend/page.tsx`
- อาการ: user ไม่มี perm Dashboard → เห็น date/time picker แวบนึงแล้วหาย (ควรว่างทันที)
- Cause: render dashboard UI ก่อน perms โหลดเสร็จ (perms เริ่มเป็น null/loading → เผลอ render)
- Fix: guard — รอ perms โหลด + เช็ค `can(perms, DASHBOARD)` ก่อน render picker; ไม่มีสิทธิ์ → หน้าว่าง
- [ ] อ่าน `app/(backend)/backend/page.tsx` — ดู loading state + perm guard ปัจจุบัน

**3b — ลบ 2 sub-permission Dashboard ออกจาก users page**
- ลบ `backend_dashboard_revenue_branch` + `backend_dashboard_revenue_seller` (เหตุผล: Dashboard เห็นผ่าน Role/Canvas แล้ว ไม่ต้องตั้งที่ users page — เหมือน Wave 6 F1 ที่ลบ HN/OPD)
- **`lib/permissions.ts`** (verified line refs):
  - line 112 `FEATURE_CHILDREN.backend_dashboard` → เปลี่ยนเป็น `[]` (ลบ 2 children)
  - line 132-133 `FEATURE_PARENT` → ลบ 2 entries (`_revenue_branch`, `_revenue_seller`)
  - คง constants (line 34-35) + labels (line 98-99) ไว้ (กัน code อื่นพัง) — ลบแค่ mapping
- ⚠️ ยืนยันกับ user: เห็น Chart ผ่าน Role+Canvas ได้แม้ไม่มี perm — verified แล้ว (user ทดสอบ)
- [ ] grep `revenue_branch|revenue_seller` ทั้ง repo — เช็คจุดอื่นที่ใช้ (นอก permissions.ts) ก่อนลบ mapping

### 🔍 Wave 12 Research Findings (รวบรวม 2026-06-14)

#### Task 3b — lib/permissions.ts (scope เล็กมาก, isolated)

**File**: `lib/permissions.ts`

| บรรทัด | เปลี่ยนอะไร |
|---|---|
| 34–35 | constants `DASHBOARD_REVENUE_BRANCH/SELLER` — **คงไว้** (อย่าลบ) |
| 98–99 | labels — **คงไว้** (อย่าลบ) |
| 112 | `FEATURE_CHILDREN.backend_dashboard: ['backend_dashboard_revenue_branch', 'backend_dashboard_revenue_seller']` → เปลี่ยนเป็น `[]` |
| 132–133 | entries `backend_dashboard_revenue_branch: 'backend_dashboard'` + `backend_dashboard_revenue_seller: 'backend_dashboard'` → **ลบออก** |

⚠️ **ต้อง grep ก่อน implement**: `DASHBOARD_REVENUE_BRANCH|DASHBOARD_REVENUE_SELLER` ทั้ง repo — ถ้า file อื่นใช้ constant พวกนี้ใน perm check ต้องลบ call ด้วย (Dashboard หน้าจริงใช้ `dashboard_key` string ไม่ใช่ perm constant — ปลอดภัย)

---

#### Task 1 — layout.tsx realtime (migration + RLS check)

**File**: `app/(backend)/layout.tsx:337–341`

Code ที่มีอยู่แล้ว (ถูกต้อง):
```ts
supabase.channel('approvals-badge')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => fetchCount())
  .subscribe()
```

Root cause: `transactions` **ยังไม่อยู่ใน `supabase_realtime` publication** → event ไม่ push → badge ไม่ขึ้น

Fix:
1. **Migration** (Supabase MCP `apply_migration`):
   ```sql
   ALTER PUBLICATION supabase_realtime ADD TABLE transactions;
   ```
2. **RLS check**: `SELECT * FROM pg_policies WHERE tablename='transactions'` — ยืนยันว่า SELECT policy ครอบ `status='pending_approval'` rows ของ branch ที่ approver มีสิทธิ์เห็น (ถ้า RLS ปิดหรือ policy ครอบ → realtime ส่งถึง subscriber)
3. Poll 60s + CustomEvent `approvals-refresh` ยังอยู่เป็น fallback — **ไม่ต้องแก้**

---

#### Task 3a — backend/page.tsx perm flash (1 บรรทัด)

**File**: `app/(backend)/backend/page.tsx`

สาเหตุ: line 393 guard คือ:
```ts
if (layouts !== null && layouts.length === 0) return <div className="h-full" />
```
เมื่อ `layouts === null` (กำลัง fetch) → condition false → render full UI รวม date picker → flash

Fix: เปลี่ยนเป็น:
```ts
if (!layouts || layouts.length === 0) return <div className="h-full" />
```
ครอบทั้ง null (loading) + empty → ไม่มี flash + ไม่มี loading skeleton (acceptable เพราะ user ไม่มีสิทธิ์ไม่ควรเห็น UI)

---

#### Task 2 — branches/page.tsx (3 bugs, 1 file)

**File**: `app/(backend)/backend/branches/page.tsx`

**Bug 1 — ชื่อสาขา 2 ช่อง**:
- `FormFields` (line 155) มี `ชื่อสาขา` input อยู่แล้ว (line 158–160)
- CREATE modal มี grid 2-col (lines 290–299): col 1 = ตัวย่อสาขา, col 2 = **ชื่อสาขา** (ซ้ำ!)
- Fix: ลบ col 2 (lines 295–298) ออกจาก grid → เหลือแค่ ตัวย่อ, ชื่อเจออยู่ใน FormFields แล้ว

**Bug 2 — พิมพ์ทีละตัว**:
- `FormFields` defined เป็น component **ข้างใน** `BranchesPage` function (line 155)
- ทุก keystroke → state change → re-render → React เห็น component ใหม่ (reference เปลี่ยน) → unmount + remount → focus loss
- Fix: ย้าย `FormFields` ออกมา **นอก** function `BranchesPage` (top-level) และส่ง `inputCls` เป็น prop หรือ hardcode string ข้างนอก

**Bug 3 — error branches_code_key**:
- line 120: `setError(err.message)` → แสดง raw Supabase error
- Fix: map ก่อน setError:
  ```ts
  const msg = (err.code === '23505' && err.message.includes('branches_code_key'))
    ? 'ตัวย่อสาขาซ้ำ กรุณาใช้ตัวย่ออื่น'
    : err.message
  setError(msg)
  ```

---

### Implementation Order (Wave 12)
1. Task 3b (permissions.ts — เล็ก, isolated)
2. Task 1 (migration ADD publication + verify RLS)
3. Task 3a (backend/page.tsx perm guard)
4. Task 2 (branches form — อ่านไฟล์ก่อน, 3 fixes)

### Acceptance (Wave 12)
- [ ] คำขออนุมัติใหม่ → badge แดงขึ้นทันที (ไม่ต้อง refresh) ใน 2 browsers
- [ ] branches form: ช่องชื่อสาขา 1 ช่อง, พิมพ์ได้ต่อเนื่อง, error ตัวย่อซ้ำ = ข้อความไทย
- [ ] user ไม่มี perm Dashboard → `/backend` ว่างทันที ไม่กระพริบ
- [ ] users page ไม่มีปุ่ม Dashboard sub-permission 2 รายการ
- [ ] Build ผ่าน

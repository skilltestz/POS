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

---

## 🔧 Wave 13 — Transaction History UI + Void Log/Bug + Convert Report + Service Balance + Global Sorting

> **Status**: ✅ IMPLEMENTED (2026-06-14, build เขียว, ยังไม่ทดสอบ UI ใน browser)
> - **Task 2a** migration `wave13_void_wallet_refund_split`: rewrite `rpc_void_transaction` แยก refund 2 ก้อนตาม `sub_type` (deposit→balance / convert→convert_balance) + set `wallet_kind` + clawback audit เปลี่ยน `type='void'` → `type='usage'` (เลี่ยง CHECK violation)
> - **Task 1** `app/(frontend)/frontend/customers/page.tsx`: rename 3 tabs, purchase status filter `['confirmed','void','converted']` + status badge + void/convert remark, JO filter `['confirmed','finish']`, OPD void tag + multi-select tag filter + realtime subscribe (opd_visits + transactions) + poll 15s
> - **Task 2b** `reports/backoffice/receipt-void-history/page.tsx`: query `status='void'` + embed `users!voided_by`, ใช้ `total`
> - **Task 3** `reports/backoffice/convert-history/page.tsx`: query `status='converted'`, ใช้ `converted_by_username` (⚠️ `converted_by` ไม่มี FK → ห้าม embed `users!converted_by`)
> - **Task 4** `reports/special/servicebalance/page.tsx`: filter client-side `qty_remaining>0`, Bundle Code = `bundles.code`, ⚠️ service_balance ไม่มี `branch_id` (no branch isolation)
> - **Task 5** sorting: agent, branch-sale, daily-payment, doctor-consult, doctor-consult-df, doctor-df, therapist-task, special/customers + 3 reports ใหม่ → `useTableSort` + `SortableTh`, default `created_at`/`datetime` DESC
> - **Nav**: เพิ่ม 3 link ใน `app/(backend)/layout.tsx`
> - **Findings correction**: Q3 OPD `follow_up` ไม่ต้อง migration (purpose เป็น free-text ไม่มี enum/CHECK)
> - **ค้าง**: ทดสอบ browser (void คืน 2 ก้อน, OPD realtime, 3 reports)

### Wave 13 — Follow-up Fix (2026-06-14, หลังทดสอบ)
> ผลทดสอบ user: (1) Void คืน wallet 2 ก้อนถูกต้อง ✅ (2) OPD realtime ขึ้นแล้ว ✅ (3) servicebalance ถูกต้อง ✅
> **แก้**: receipt-void-history + convert-history → column "เลขที่ธุรกรรม" ให้แสดง `contract_no` (CC/CP) แทน `transaction_no` (TX) — fallback `transaction_no` ถ้า null. เพิ่ม `contract_no` ใน select. Mirror sale-counselor (`tx.contract_no ?? tx.transaction_no`).

---

### 🔬 Senior Review — Verified Facts via Supabase (2026-06-14, project `zyvcxjtdzunswefdzfvh`)

> Junior plan ตั้งบนสมมติฐานหลายจุดที่ **ผิด** จาก DB จริง → ถ้า implement ตามเดิมจะเกิดบัค. ด้านล่างคือข้อเท็จจริงที่ verify แล้ว + จุดที่ต้องแก้ก่อนลงมือ.

#### ✅ ยืนยันถูก
- `transactions` มี audit cols ครบ: `voided_by, voided_by_username, voided_at, void_reason, converted_by, converted_by_username, converted_at, convert_remark, source_transaction_id` ✓
- `transactions.status` CHECK = `pending_approval|confirmed|cancelled|void|converted` ✓
- `deposit_wallets` มี `balance` + `convert_balance` ✓ (Wave 11 apply จริง)
- `deposit_transactions` มี `wallet_kind` ✓
- `service_balance` มี `is_voided, voided_at, converted_to_wallet, converted_at, convert_reason` ✓

#### 🔴 ผิด/ต้องแก้ (จะเกิดบัคถ้าทำตาม plan เดิม)

**[A] `transactions` ไม่มี column `net_amount`** — Task 1b + 2b เขียน select `net_amount` จาก transactions = error.
- net_amount อยู่ที่ `transaction_items.net_amount` (ราย item)
- "net_amount ของ Receipt" = ใช้ `transactions.total` (ยอดสุทธิทั้งใบ) หรือ `SUM(transaction_items.net_amount)`. **แนะนำ `transactions.total`** (มี discount หักแล้ว, 1 ค่า/ใบ)

**[B] Task 2a "Void ไม่คืน Wallet" — root cause จริงต่างจาก plan**
- `rpc_void_transaction` **คืน wallet อยู่แล้ว** แต่เขียนแบบ single-pool รุ่นเก่า:
  ```
  v_wallet_paid = SUM(amount) WHERE channel_type='wallet'  -- รวมทั้ง deposit+convert
  → refund เข้า deposit_wallets.balance ก้อนเดียว
  → INSERT deposit_transactions(type='topup') แต่ไม่ set wallet_kind → default 'deposit'
  ```
- **บัคจริง**: เงิน Convert ถูก refund ผิดก้อน — เข้า `balance` (deposit pool) แทน `convert_balance`. Convert pool ไม่เพิ่ม + deposit pool เฟ้อ. FIFO ของ convert มองไม่เห็น (wallet_kind='deposit').
- **Fix ที่ถูก**: rewrite `rpc_void_transaction` ให้แยก refund 2 ก้อนตาม `transaction_payments.sub_type`:
  ```sql
  v_deposit_paid = SUM(amount) WHERE channel_type='wallet' AND sub_type='deposit'
  v_convert_paid = SUM(amount) WHERE channel_type='wallet' AND sub_type='convert'
  -- deposit → balance + INSERT topup wallet_kind='deposit'
  -- convert → convert_balance + INSERT topup wallet_kind='convert'
  ```

**[C] `deposit_transactions.type` CHECK = `('topup','usage')` เท่านั้น** — plan เดิมเสนอ `type='void_refund'` = **CHECK violation, void จะ fail ทั้ง transaction**.
- ⚠️ ที่อันตรายกว่า: โค้ด `rpc_void_transaction` ปัจจุบัน มี path INSERT `type='void'` (ตอน clawback deposit-purchase) — **path นั้นพังอยู่แล้ว** (CHECK reject 'void'). ยังไม่ระเบิดเพราะยังไม่มีใคร void รายการที่เป็น deposit-purchase (v_topup_total>0).
- **ทางเลือก**: (1) ขยาย CHECK เพิ่ม `'void'` หรือ (2) ใช้ `type='topup'` + แยกด้วย `wallet_kind` (ไม่เพิ่ม type ใหม่ — ปลอดภัยกว่า). **แนะนำ (2)** สำหรับ refund; ส่วน audit clawback ถ้าจะคงไว้ต้องขยาย CHECK.

**[D] Task 1d OPD `follow up` tag — ไม่มีใน DB**
- `opd_visit_purposes.purpose` มีแค่ `consult, joborder, purchase` (ไม่มี check constraint, ไม่มี follow_up rows)
- OPD void: ใช้ `opd_visits.status='void'` + `opd_visits.void_reason` (ไม่ได้อยู่ใน purposes)
- → **ต้องถาม user**: "follow up" เป็น feature ที่ยังไม่ทำ หรือเก็บที่อื่น? ตอนนี้ filter dropdown ทำได้แค่ `all | consult | joborder | purchase | void`

**[E] Task 4 Service Balance — schema ต่างจาก map**
- `service_balance` link ผ่าน **`transaction_id`** ตรงๆ (ไม่ใช่ `transaction_item_id` ตามที่ junior เขียน) + มี `sku_id` ตรง
- มี `qty_total, qty_used, qty_locked, unit_value` → `qty_remaining = qty_total-qty_used-qty_locked`
- `members` มี `phone, phone_alt` (**ไม่ใช่ `phone2`**)
- "Service_id_code" → `skus.service_id` (มี `service_id` + `internal_id` ทั้งคู่ — ยืนยัน service_id คือตัวที่ต้องการ)
- ⚠️ Postgres filter `.gt('qty_total - qty_used - qty_locked', 0)` ทำไม่ได้ใน PostgREST (computed expr) → ต้องดึงมา filter ฝั่ง client หรือสร้าง view/RPC

**[F] Task 3 Convert value — ระวัง field name**
- `service_balance` ใช้ `convert_reason` (ไม่ใช่ convert_remark); แต่ `transactions.convert_remark` คือ remark ที่ user กรอก → Task 3 report ใช้ `transactions.convert_remark` ถูกแล้ว
- มูลค่าที่ convert: option ที่นิ่งสุด = `transactions.total` ของ **CV transaction** (row ที่ `source_transaction_id = <original>`), หรือ sum `service_balance WHERE transaction_id=<original> AND converted_to_wallet=true` ของ `(qty_total-qty_used-qty_locked)*unit_value` ณ เวลานั้น — **ยืนยันว่า rpc_convert เก็บมูลค่าไว้ที่ไหน** (ดู research Q)

**[G] Function overload ค้าง** — `rpc_wallet_topup`/`rpc_wallet_deduct` มีทั้ง 3-arg (เก่า) + 4-arg (Wave 11). ปัจจุบัน confirm/route เรียกด้วย named `p_kind` → PostgREST resolve 4-arg ถูก. แต่ 3-arg ที่ค้างเสี่ยงถ้ามี caller อื่นเรียกไม่ส่ง kind → ตกลง pool ผิด. **แนะนำ DROP 3-arg overload** หลังยืนยันไม่มี caller (grep แล้ว: ทุก call ส่ง p_kind).

### ✅ Research Findings (verified 2026-06-14)

**Q1: rpc_convert_transaction มูลค่า + topup pool**
- มูลค่า convert = SUM((qty_total-qty_used-qty_locked)*unit_value) จาก service_balance ของ tx นั้น (sku_kind='service' เท่านั้น, is_voided=false, converted_to_wallet=false)
- **สร้าง CV transaction ใหม่ (row แยก)**: transaction_no=`CV{branch_code}{YYYY}{MM}{5digit}`, total=v_amount, status='confirmed', source_transaction_id={original_tx_id}
- INSERT transaction_items: sku_name='เงิน Convert', qty=v_qty (qty ที่ convert), net_amount=v_amount, unit_price=v_amount/v_qty
- UPDATE service_balance: converted_to_wallet=true, qty_total=qty_used+qty_locked (zero out remaining)
- **Topup convert pool**: `PERFORM rpc_wallet_topup(member_id, cv_tx_id, v_amount, 'convert')` ✓ — kind='convert' ถูก
- UPDATE original tx: status='converted' + converted_* fields

**Q2: CV transaction structure** (verified จาก DB samples)
- CV = **row แยก** (id, transaction_no, source_transaction_id, status='confirmed', total=มูลค่า)
- source_transaction_id = original tx id (FK back)
- **ไม่ flip original** — original ยัง status='confirmed' แล้ว flip เป็น 'converted' อีกครั้ง (double flip = bug ถ้ามี logic อื่นเฉพาะ status='confirmed')
- Task 3 report: `SUM(cv.total)` = มูลค่า convert ต่อช่วงเวลา

**FK embed naming (PostgREST)** — confirm มี 3 FK ต้อง embed:
- `transactions` voided_by column → `.select('..., users!voided_by(full_name)')`  
- `transactions` converted_by column → `.select('..., users!converted_by(full_name)')` (ถ้าต้อง)
- `service_balance` transaction_id → `.select('..., transactions:transaction_id(...)` — alias `:` ไม่ `!`
⚠️ **ต้องตรวจ FK constraint name** กับ PostgREST — ชื่อ col กับ constraint ต้องตรงกัน (ปกติ auto-gen OK)

---

### ❓ ต้องถาม User (Q3/Q4/Q5/Q6)

### ✅ User Answers (Confirmed 2026-06-14)

**Q3: OPD "Follow up" → ADD enum** ✅
- "follow up" เป็น 1 ในตัวเลือก OPD อยู่แล้ว → ต้องเพิ่ม
- Task: DB migration → ADD `'follow_up'` ไปยัง opd_visit_purposes.purpose enum
- **Filter Dropdown** (Task 1d): multi-select checklist → เลือก purchase+joborder พร้อมกันได้
- Order: `purchase, joborder, consult, follow_up, void`
- **⚡ Realtime**: OPD History modal open ค้าง → มี sale เกิด → ต้องแสดง transaction ใหม่ทันที (ไม่ refresh manual)
  - Fix: SubscribeToQueryBuilder หรือ realtime polling (interval สั้น) ขณะ modal open

**Q4: Void Report net → use `transactions.total`** ✅
- 1 row = 1 tx (transaction_no + receipt_no) → มี transactions.total ครบ
- Report columns: voided_at, transaction_no, receipt_no, **total**, void_reason, voided_by_username

**Q5: Service Balance bundle → Expand per item** ✅ (Option 2)
- Bundle (bundle_id NOT NULL) → 1 bundle = N rows (ตาม bundle_items count)
- **Add column**: Bundle Code (`bundles.id` หรือ `bundles.name`) ไว้หน้า
- Columns: วันที่ | Member | ชื่อ | ... | **Bundle Code** | Service/Item Name | qty | value
- Filter: OPD History tab ต้อง query realtime เหมือน Q3

**Q6: receipt_void_logs table → ไม่สร้าง** ✅
- Columns ครบใน transactions → query ตรง ไม่ duplicate
- Void Report: `SELECT * FROM transactions WHERE status='void'` + join users

---

### Task 1 — Transaction History UI (`/frontend/customers` → HN Profile → Transaction History)

**File**: `app/(frontend)/frontend/customers/page.tsx` (function `TransactionHistory`, lines 814–1060+)

#### 1a — เปลี่ยน Tab Labels

| เดิม | ใหม่ |
|------|------|
| `'ซื้อสินค้า'` | `'ประวัติการซื้อ'` |
| `'Job Order'` | `'ประวัติการใช้บริการ'` |
| `'OPD Log'` | `'ประวัติ OPD'` |

บรรทัด 912–914:
```ts
['purchase', 'ประวัติการซื้อ'],
['joborder', 'ประวัติการใช้บริการ'],
['opd', 'ประวัติ OPD'],
```

#### 1b — หมวด "ประวัติการซื้อ"

**ปัจจุบัน** (line 838): `.eq('status', 'confirmed')` → แสดงเฉพาะ confirmed  
**แก้**: `.in('status', ['confirmed', 'void', 'converted'])` + เพิ่ม field `status, net_amount` ใน select

**Status Badge** แสดงบน Receipt header:
```
Confirmed → badge เขียว
Voided    → badge แดง
Converted → badge ม่วง
```

**Fields เพิ่มใน select**:
```ts
.select('id, receipt_no, transaction_no, created_at, total, status, net_amount, voided_at, void_reason, converted_at, convert_remark, transaction_items(...)')
```

#### 1c — หมวด "ประวัติการใช้บริการ"

**ปัจจุบัน** (line 855): `.eq('status', 'finish')` → แสดงเฉพาะ finish  
**แก้**: `.in('status', ['confirmed', 'finish'])` — ไม่แสดง `cancelled` → ผู้ใช้เห็น JO ที่ทำสำเร็จแล้วหรืออยู่ระหว่างทำ ไม่เห็นรายการยกเลิก

#### 1d — หมวด "ประวัติ OPD" — Realtime + Multi-select Filter ✅

**DB Migration**: ADD `'follow_up'` → opd_visit_purposes.purpose enum (5 values: consult|joborder|purchase|follow_up|void)

**Tag display**: 
- OPD confirmed: purpose tags = `opd_visit_purposes.purpose` (purchase/joborder/consult/follow_up)
- OPD void: tag=`void` (สีแดง) + void_reason ใต้

**Filter Dropdown** — multi-select checklist (ไม่ radio):
- options: `purchase | joborder | consult | follow_up | void` (order ตัวนั้น)
- state: `selectedTags: Set<string>` (default empty = all)
- filter: `opds.filter(o => selectedTags.size===0 || o.purposes?.some(p => selectedTags.has(p)) || (o.status==='void' && selectedTags.has('void')))`

**⚡ Realtime** (สำคัญ):
- OPD modal open ค้าง → มี sale เกิด → ต้องแสดง transaction ใหม่ทันที (ไม่ refresh manual)
- Impl: subscribe to opd_visits + realtime polling (interval สั้น) ขณะ modal open
- Mirror pattern: `app/(backend)/layout.tsx:337-341` (approvals badge realtime)

---

### Task 2 — Void Receipt: Log + Bug Fix (คืน Wallet)

#### 2a — Bug: Void คืน Wallet ผิดก้อน (ดู Senior Review [B][C])

**Root cause จริง** (verified): `rpc_void_transaction` คืน wallet อยู่แล้ว แต่ collapse ทั้ง deposit+convert เข้า `balance` ก้อนเดียว + ไม่ set `wallet_kind` → Convert pool ไม่คืน.

**Fix — rewrite ส่วน wallet refund ใน `rpc_void_transaction`** (apply_migration, CREATE OR REPLACE):
```sql
-- แทน v_wallet_paid (ก้อนเดียว) ด้วยแยก 2 ก้อนตาม sub_type
v_deposit_paid := (SELECT COALESCE(SUM(amount),0) FROM transaction_payments
  WHERE transaction_id=p_transaction_id AND channel_type='wallet' AND sub_type='deposit');
v_convert_paid := (SELECT COALESCE(SUM(amount),0) FROM transaction_payments
  WHERE transaction_id=p_transaction_id AND channel_type='wallet' AND sub_type='convert');

IF v_deposit_paid > 0 THEN
  UPDATE deposit_wallets SET balance = balance + v_deposit_paid, updated_at=now() WHERE id=v_wallet_id;
  INSERT INTO deposit_transactions(wallet_id, member_id, transaction_id, type, amount, remaining_amount, wallet_kind)
  VALUES (v_wallet_id, v_member_id, p_transaction_id, 'topup', v_deposit_paid, v_deposit_paid, 'deposit');
END IF;
IF v_convert_paid > 0 THEN
  UPDATE deposit_wallets SET convert_balance = convert_balance + v_convert_paid, updated_at=now() WHERE id=v_wallet_id;
  INSERT INTO deposit_transactions(wallet_id, member_id, transaction_id, type, amount, remaining_amount, wallet_kind)
  VALUES (v_wallet_id, v_member_id, p_transaction_id, 'topup', v_convert_paid, v_convert_paid, 'convert');
END IF;
```

⚠️ **ห้ามใช้ `type='void_refund'`** — `deposit_transactions.type` CHECK = `('topup','usage')` เท่านั้น → ใช้ `type='topup'` + `wallet_kind` แยกก้อน (ดู [C]).  
⚠️ **บัคซ่อนที่ต้องแก้พ่วง**: path clawback เดิม INSERT `type='void'` = CHECK violation. ถ้าจะคงต้องขยาย CHECK เพิ่ม `'void'` หรือเปลี่ยนเป็น `'usage'`. ตรวจ deposit-purchase void ด้วย.  
⚠️ Idempotency: void flips `status='confirmed'→'void'` ใต้ `FOR UPDATE` lock + เช็ค `v_status<>'confirmed'` ก่อน → ป้องกัน double-refund อยู่แล้ว (ไม่ต้องเพิ่ม guard ใหม่).

#### 2b — Void Report (ไม่สร้าง table) ✅

**ไม่สร้าง `receipt_void_logs`** — `transactions` audit cols ครบ (`voided_at, voided_by, voided_by_username, void_reason`) → query ตรงพอ

**Report page**: `app/(backend)/backend/reports/backoffice/receipt-void-history/page.tsx`

**Query**:
```ts
supabase
  .from('transactions')
  .select('id, transaction_no, receipt_no, total, voided_at, void_reason, voided_by_username, branch_id, users!voided_by(full_name)')
  .eq('status', 'void')
  .gte('voided_at', from + 'T00:00:00+07:00')
  .lte('voided_at', to + 'T23:59:59+07:00')
  .order('voided_at', { ascending: false })
```
Columns: วันที่/เวลา (BKK, จาก `voided_at`) | Transaction No. | Receipt No. | **`total`** (net ทั้งใบ — ไม่มี `net_amount` บน transactions, ดู [A]) | เหตุผล (`void_reason`) | username | ชื่อ-นามสกุล (`users.full_name`)  
⚠️ ยืนยัน FK relationship name `users!voided_by` ใน PostgREST (อาจต้องใช้ชื่อ constraint จริง — grep รายงานอื่นที่ join users)  
Pattern: mirror `sale-counselor/page.tsx` → `ReportShell + SortableTh + useTableSort`

#### 2c — ผล Void ต่อ Report

**ยืนยันจาก Wave 10 plan**: รายงานทุกตัวมี `status='confirmed'` filter อยู่แล้ว → void หายอัตโนมัติ  
**Transaction History** (Task 1b): แสดง voided receipt แต่ **ไม่นับเป็นยอด**  

---

### Task 3 — Convert Report: ประวัติการ Convert

#### 3a — ข้อมูลที่ Convert เก็บอยู่แล้ว

จาก `transactions` table (หลัง Wave 10 migration `wave10_void_convert_schema`):
- `transactions.status = 'converted'`
- `transactions.converted_by` (uuid)
- `transactions.converted_by_username`
- `transactions.converted_at`
- `transactions.convert_remark`
- CV transaction ใหม่ถูก gen: `transaction_no = CV{branch}{YYYY}{MM}{00001}`

**มูลค่าที่ Convert**: ต้อง query จาก `service_balance` WHERE `converted_to_wallet=true AND transaction_item_id IN (SELECT id FROM transaction_items WHERE transaction_id=<original_tx_id>)` → sum `(qty_total-qty_used-qty_locked)*unit_value`  
หรืออ่านจาก CV transaction ใหม่: `transactions.total` ของ CV tx = มูลค่าที่ convert ได้

#### 3b — Report page

**Path**: `app/(backend)/backend/reports/backoffice/convert-history/page.tsx`

Columns:
| วันที่/เวลา (BKK) | Transaction No. (ต้นทาง) | Receipt No. | มูลค่าที่ Convert | เหตุผล | username | ชื่อ-นามสกุล |

**Query**:
```ts
supabase
  .from('transactions')
  .select('id, transaction_no, receipt_no, converted_at, convert_remark, converted_by_username, total, member_id, members(first_name, last_name), users!converted_by(full_name)')
  .eq('status', 'converted')
  .gte('converted_at', from)
  .lte('converted_at', to)
```

⚠️ ต้อง verify ว่า `transactions` มี column `converted_by_username`, `convert_remark`, `converted_at` จริง (Wave 10 migration) — ถ้าไม่มีต้องเพิ่ม migration

Pattern: mirror `sale-counselor/page.tsx`

---

### Task 4 — Service Balance Report (`/backend/reports/special/servicebalance`) — ✅ Ready (Q5 pending)

**Path ใหม่**: `app/(backend)/backend/reports/special/servicebalance/page.tsx`

**Query** (แก้ตาม [E]):
```ts
const { data: raw, error } = await supabase
  .from('service_balance')
  .select(`
    id, qty_total, qty_used, qty_locked, unit_value, created_at,
    is_voided, converted_to_wallet, bundle_id,
    members(id, member_code, first_name, last_name, phone, phone_alt),
    skus(id, service_id, name, display_name),
    transactions:transaction_id(transaction_no, created_at)
  `)
  .eq('is_voided', false)
  .eq('converted_to_wallet', false)
  .order('created_at', { ascending: false })

// Filter + derive ฝั่ง client
const rows = (raw || [])
  .filter(sb => (sb.qty_total - sb.qty_used - sb.qty_locked) > 0)
  .map(sb => ({
    ...sb,
    qty_remaining: sb.qty_total - sb.qty_used - sb.qty_locked,
    value_remaining: (sb.qty_total - sb.qty_used - sb.qty_locked) * sb.unit_value
  }))
```

**Columns** (ใช้ `useTableSort`):

| วันที่/เวลา | Member ID | ชื่อ นามสกุล | เบอร์โทร | เบอร์สำรอง | Service ID | บริการ | qty แปลง | หน่วยค่า | มูลค่าแปลง |
|----------|-----------|-----------|---------|----------|-----------|-------|--------|--------|----------|

**Bundle handling** — Option 2 (Expand per item) ✅
- 1 bundle = N rows (ตาม bundle_items count)
- Add column: **Bundle Code** (`bundles.name` หรือ id) ไว้หน้า
- Columns: วันที่ | Member | ชื่อ | เบอร์ | เบอร์สำรอง | **Bundle Code** | Service/Item Name | qty | unit_value | value_remaining

**Status**: Ready code once Q5 answered. Navigation: เพิ่ม link ใน sidebar `app/(backend)/layout.tsx` ใต้ Special Reports

⚠️ Verify embed FK names จาก constraints (ดู Q FK naming ด้านบน)

**Nav**: เพิ่ม route ใน sidebar (`app/(backend)/layout.tsx`) ใต้ Special Reports

---

### Task 5 — Global Sorting ทุก Report

**Pattern ที่ใช้แล้ว** (verified ใน `sale-counselor/page.tsx`):
```ts
import ReportShell, { Th, Td, SortableTh } from '../../_components/ReportShell'
import { useTableSort } from '../../_components/report-utils'

const { sorted, sortKey, sortDir, toggleSort } = useTableSort(filtered, 'created_at', 'desc')

// Header:
<SortableTh active={sortKey === 'created_at'} dir={sortDir} onClick={() => toggleSort('created_at')}>
  วันที่
</SortableTh>

// Body: map over `sorted` แทน `filtered`
```

**ไฟล์ที่ต้องแก้** (backoffice):

| File | ขั้นตอน |
|------|---------|
| `backoffice/agent/page.tsx` | เพิ่ม `useTableSort` + เปลี่ยน `Th` → `SortableTh` |
| `backoffice/branch-sale/page.tsx` | เพิ่ม `useTableSort` + `SortableTh` |
| `backoffice/daily-payment/page.tsx` | เพิ่ม `useTableSort` + `SortableTh` |
| `backoffice/doctor-consult/page.tsx` | เพิ่ม `useTableSort` + `SortableTh` |
| `backoffice/doctor-consult-df/page.tsx` | เพิ่ม `useTableSort` + `SortableTh` |
| `backoffice/doctor-df/page.tsx` | เพิ่ม `useTableSort` + `SortableTh` |
| `backoffice/complimentary/page.tsx` | เพิ่ม `useTableSort` + `SortableTh` |
| `backoffice/therapist-task/page.tsx` | เพิ่ม `useTableSort` + `SortableTh` |
| `special/customers/page.tsx` | เพิ่ม `useTableSort` + `SortableTh` |
| `special/servicebalance/page.tsx` (ใหม่ Task 4) | รวมเลยตั้งแต่สร้าง |
| Report ใหม่จาก Task 2 + Task 3 | รวมเลยตั้งแต่สร้าง |

**Default sort**: `created_at DESC` (วันล่าสุดอยู่บนสุด) — ทุก report

---

### Implementation Order (Wave 13)

1. **Task 2a** — DB migration: สร้าง `receipt_void_logs` + แก้ `rpc_void_transaction` คืน Wallet (BUG CRITICAL)
2. **Task 1** — Transaction History UI (rename tabs + purchase status + JO filter + OPD void tag + filter dropdown)
3. **Task 2b** — Void report page (`receipt-void-history`)
4. **Task 3** — Convert report page (`convert-history`) + verify DB columns
5. **Task 4** — Service Balance report (`servicebalance`) + nav link
6. **Task 5** — Add sorting ทุก report ที่เหลือ

### Pre-implement Research Needed

- [x] ~~Verify transactions audit cols~~ → **มีครบ** (ดู Senior Review ✅)
- [x] ~~Verify service_balance is_voided/converted_to_wallet~~ → **มีครบ**
- [x] ~~deposit_transactions.type รองรับ void_refund?~~ → **ไม่** CHECK=('topup','usage'); ใช้ topup+wallet_kind ([C])
- [x] ~~opd purposes มี follow_up?~~ → **ไม่มี** (consult/joborder/purchase) ([D]) — ถาม user
- [x] ~~skus service_id vs internal_id~~ → ใช้ `service_id` ([E])
- [ ] **Q1** rpc_convert_transaction full source — มูลค่า convert เก็บที่ไหน + topup kind='convert' ไหม
- [ ] **Q2** CV transaction row structure (source_transaction_id vs flip)
- [ ] **Q3** ถาม user: "follow up" OPD มี flow ไหม เก็บที่ field ไหน
- [ ] **Q4** ถาม user: void log net = `transactions.total` ใช่ไหม
- [ ] **Q5** Service Balance: bundle row แตกตาม items หรือรวม
- [ ] **Q6** ถาม user: ต้องการ table `receipt_void_logs` แยก หรือ query ตรงจาก transactions (แนะนำ query ตรง)
- [ ] verify PostgREST FK embed: `users!voided_by`, `transactions:transaction_id` (grep รายงานเดิม)

---

### 📋 Implementation Checklist (สั่งการ Junior ได้ลงมือ)

**Before Coding:**
- [ ] Senior: ร้องขอ User answer Q3-Q6 (ส่งข้อความ / meeting)
- [ ] Junior: verify FK embed names จาก latest migration (grep `fk_*` constraints)
- [ ] Junior: read Q1-Q2 findings — ใช้ `rpc_convert_transaction` source code snippet ที่ copy ไว้ใน plan

**Task Order (Safe):**
1. **Task 2a** (Void wallet refund split) — RPC change ต่างหากจาก UI; โลด ถ้า user ยืนยัน Q4
2. **Task 1** (Transaction History UI) — ไม่ต้องรอ, standalone
3. **Task 2b** (Void Report) — รอ Task 2a merge
4. **Task 3** (Convert Report) — ready, ใช้ Q1-Q2 findings
5. **Task 4** (Service Balance Report) — รอ Q5 (bundle handling)
6. **Task 5** (Global Sorting) — standalone, สุดท้าย

**Code Snippets Ready for Junior:**
- [x] `rpc_void_transaction` fix SQL (ดู Task 2a refactored block)
- [x] `rpc_convert_transaction` full source (comments ในอยู่แล้ว)
- [ ] FK embed query samples (ต้อง grep ตัวอย่าง existing reports — Junior ทำต่อ)

### Acceptance (Wave 13)

- [ ] Transaction History: tab names เปลี่ยนถูก 3 ชื่อ
- [ ] Purchase tab: แสดง voided + converted receipt พร้อม status badge สี
- [ ] JO tab: ไม่แสดง cancelled JO
- [ ] OPD tab: void OPD มี tag "void" สีแดง + แสดง void_reason; filter dropdown ทำงาน
- [ ] Void ครั้งใหม่: Wallet Deposit + Convert คืนยอดกลับ (verify ใน deposit_wallets)
- [ ] `receipt_void_logs` มีข้อมูลหลัง Void
- [ ] Report "ประวัติการยกเลิกใบเสร็จ" แสดงได้
- [ ] Report "ประวัติการ Convert" แสดงได้ พร้อม มูลค่า/เหตุผล/ผู้กด
- [ ] Service Balance report: แสดง per-SKU row, qty/value ถูก, filter member ได้
- [ ] ทุก report มี column sorting (click header ↑↓)
- [ ] Build ผ่าน

---

## 🔧 Wave 14 — POS Consult Guard + Invoice (ใบแจ้งหนี้) Print + Receipt No. Convert→PI

> **Status**: ✅ IMPLEMENTED (2026-06-15, build เขียว, ยังไม่ทดสอบ UI ใน browser)
> - **Task 1** `pos/page.tsx`: `handleConfirm(forceNoConsult=false)` — ไม่เลือกหมอ → popup `showConsultWarn` (ยืนยัน=`handleConfirm(true)` / แก้ไข=ปิด popup). Confirm button → `onClick={() => handleConfirm()}`
> - **Task 2a** `pos/page.tsx`: `savedTx` เพิ่ม `id` (จาก `result.tx_id`) — RPC `rpc_pos_save` คืน `{tx_id, transaction_no, contract_no}` อยู่แล้ว (ไม่ต้องแก้ RPC). Success screen ปุ่ม "พิมพ์ใบแจ้งหนี้" → `/frontend/pos/invoice/<id>` (ซ่อนถ้า CP)
> - **Task 2b** `components/receipt/ReceiptDocument.tsx` (**NEW** shared) = `loadReceiptData(sb,id,isInvoice)` + `<ReceiptDocument>`. Backend `approvals/receipt/[id]/page.tsx` → thin wrapper (receipt mode). Frontend `pos/invoice/[id]/page.tsx` (**NEW**) → invoice mode (ยอม `pending_approval`, docNo=contract_no, หัวข้อ "ใบแจ้งหนี้ (Invoice)"). เลี่ยง backend guard ตาม decision R2/R4
> - **Task 2c** `customers/page.tsx`: purchase query เพิ่ม `pending_approval` + `contract_no` + `.or('receipt_no.not.is.null,status.eq.pending_approval')`. Render pending → "เลขที่ (CC)" + badge "รออนุมัติ" + ปุ่มพิมพ์ใบแจ้งหนี้ (ซ่อน CP)
> - **Task 3** `confirm/route.ts`: receiptPrefix → `convertWalletPay > 0 ? 'PI' : 'RE'` (ย้าย walletPayByKind helper ขึ้นก่อน, ลบ hasCashLike) — แก้บัค Wallet-Deposit ล้วนออก PI ผิด
> - **ค้าง**: ทดสอบ browser (consult popup, พิมพ์ใบแจ้งหนี้ pending, prefix PI/RE)
> **Complexity**: Medium (3 tasks, ~4 ไฟล์หลัก + 1 migration-free)

### เป้าหมาย (3 tasks)
1. **Task 1**: POS กดส่งคำสั่งขาย ถ้าไม่เลือกแพทย์ที่ปรึกษา (Consult) → popup ยืนยัน "ยืนยัน / แก้ไข"
2. **Task 2**: หน้า success หลังส่งคำขาย → ปุ่ม "พิมพ์ใบแจ้งหนี้" (Invoice) + พิมพ์ได้ภายหลังจาก customers Transaction History ตอน tx ยัง pending
3. **Task 3**: Receipt No. prefix — เฉพาะ Wallet **Convert** (หรือมี Convert ปน) = `PI`; ที่เหลือ (Cash/Credit/Transfer/Wallet-Deposit) = `RE`

---

### Task 1 — Consult Confirm Popup

**File**: `app/(frontend)/frontend/pos/page.tsx`

**จุดแก้**: `handleConfirm` (line 464). หลัง validation ทั้งหมดผ่าน (หลัง line 482) ก่อน `setSaving(true)` (line 483):
- เช็ค `consultEntries.filter(c => !!c.staffId).length === 0` → ถ้าไม่มีหมอ → เปิด popup ยืนยัน (อย่าเพิ่ง save)
- Pattern: เพิ่ม param `const handleConfirm = async (forceNoConsult = false) => {` → ถ้าไม่มี consult และ `!forceNoConsult` → `setShowConsultWarn(true); return`
- State ใหม่: `const [showConsultWarn, setShowConsultWarn] = useState(false)`
- Popup (mirror style success card line 762-781):
  - ข้อความ: "ยังไม่ได้เลือกแพทย์ที่ปรึกษา (Consult) ต้องการส่งธุรกรรมโดยไม่มีแพทย์หรือไม่?"
  - ปุ่ม "ยืนยัน" → `setShowConsultWarn(false); handleConfirm(true)` (ส่งได้ทันที)
  - ปุ่ม "แก้ไข" → `setShowConsultWarn(false)` (กลับไปหน้า POS; ผู้ใช้กดปุ่ม Consult line 935 เองได้)
- Consult button reference: line 935-938 (`setShowConsultModal(true)`)

**ไม่ต้องเก็บข้อมูลเพิ่ม** — logic ครบ.

---

### Task 2 — Invoice (ใบแจ้งหนี้) Print Flow

#### 2a — Success Screen (pos/page.tsx line 760-782)

**ปัจจุบัน** (line 775-778): ปุ่ม "ขายรายการใหม่" (`handleNewSale`) + ปุ่ม "พิมพ์" (`window.print()` — พิมพ์หน้า POS เปล่า ผิด)

**แก้**:
- ปุ่ม "ขายรายการใหม่" คงเดิม (= ยืนยัน/กลับหน้า POS, `handleNewSale` line 752)
- ปุ่ม "พิมพ์" → rename เป็น **"พิมพ์ใบแจ้งหนี้"** + onClick เปิดหน้า invoice print: `window.open('/backend/approvals/receipt/<txId>?mode=invoice', '_blank')`
- **ถ้า Contract เป็น CP** (Complimentary) → ซ่อนปุ่ม "พิมพ์ใบแจ้งหนี้" เหลือแค่ "ขายรายการใหม่"
  - เช็ค `savedTx.contractNo?.startsWith('CP')`

**⚠️ ต้องแก้ savedTx ให้มี tx `id`**:
- ปัจจุบัน `setSavedTx({ contractNo, total, memberName })` (line 744) — **ไม่มี tx id**
- ต้องเพิ่ม `id: result.id` → invoice print route ใช้ tx id
- [ ] **ต้องเก็บ**: ตรวจ `rpc_pos_save` return shape — return `id` (transaction uuid) ไหม? (`app/api/pos/save/route.ts:26` → data จาก RPC). ถ้าไม่มี ต้องแก้ RPC ให้ return `id` ด้วย (หรือ select เพิ่ม). ใช้ Supabase MCP ดู `rpc_pos_save` source / RETURNS
- แก้ type `savedTx` state (หา `useState<{contractNo...}>` ของ savedTx ใน pos/page.tsx — grep `setSavedTx`/`savedTx`)

#### 2b — Invoice Print Page (reuse receipt template)

**File**: `app/(backend)/backend/approvals/receipt/[id]/page.tsx` — เพิ่มโหมด `?mode=invoice`

**แก้** (DRY — ใช้ template เดิม, แค่ปรับตาม mode):
- อ่าน search param: `const sp = useSearchParams(); const isInvoice = sp.get('mode') === 'invoice'`
- **Status guard** (line 101): ปัจจุบัน `if (tx.status !== 'confirmed')` block. โหมด invoice ต้องยอม `pending_approval`:
  - `if (!isInvoice && tx.status !== 'confirmed')` block เฉพาะ receipt mode
  - invoice mode: ยอม `pending_approval` (และ confirmed ก็ได้)
- **CP guard** (line 102): คงไว้ทั้ง 2 mode (CP ไม่มีใบแจ้งหนี้/ใบเสร็จ)
- **เลขที่ No.** (line 150 / line 201): receipt → `tx.receipt_no`; invoice → `tx.contract_no` (CC). เพิ่ม field ใน ReceiptData เช่น `docNo` + select `contract_no` (มีอยู่แล้ว line 91)
- **หัวข้อ** (line 195): receipt → "ใบเสร็จรับเงิน (Receipt)"; invoice → "ใบแจ้งหนี้ (Invoice)"
- เนื้อหา/ภาพ/ตาราง/ลายเซ็น เหมือนกันทุกอย่าง (logo, company, items, total, baht-text)
- หมายเหตุ: invoice mode tx ยัง pending → `approved_by` ยัง null → cashier ว่าง (ปกติ, ใบแจ้งหนี้ยังไม่มี cashier)

**⚠️ RISK สำคัญ — Permission/Layout guard**:
- route นี้อยู่ใต้ `app/(backend)/layout.tsx` ซึ่งมี permission guard (backend access)
- POS seller (frontend user) อาจ **ไม่มีสิทธิ์ backend** → เปิด `/backend/approvals/receipt/...` ไม่ได้
- [ ] **ต้องเก็บ/ตัดสินใจ**: อ่าน `app/(backend)/layout.tsx` guard logic — seller ผ่านไหม?
  - ถ้าไม่ผ่าน → ทางเลือก: (A) ย้าย/duplicate invoice print เป็น frontend route `app/(frontend)/frontend/pos/invoice/[id]/page.tsx` (เปิดให้ seller), หรือ (B) เพิ่ม exception ใน layout guard สำหรับ path `/receipt/` `/invoice/`
  - **แนะนำ**: ยืนยันกับ user ว่า seller ต้องพิมพ์เองได้ → ถ้าใช่ ทำ frontend route (เลี่ยง backend guard). Template logic แชร์ได้โดยแยกเป็น component กลาง

#### 2c — Print Invoice ภายหลังจาก Customers (เผื่อปิดเว็บ)

**File**: `app/(frontend)/frontend/customers/page.tsx` — Transaction History → tab "ประวัติการซื้อ" (purchase)

**ปัจจุบัน** (line 844-847): query `.in('status',['confirmed','void','converted'])` + `.not('receipt_no','is',null)` → **tx ที่ pending (ยังไม่อนุมัติ) ไม่แสดง** เพราะ receipt_no = null

**แก้**:
- เพิ่ม `'pending_approval'` ใน status filter: `.in('status',['pending_approval','confirmed','void','converted'])`
- **ลบ/ผ่อน** `.not('receipt_no','is',null)` (line 847) — pending ยังไม่มี receipt_no → ถ้าคงไว้ pending หาย. เปลี่ยนเป็น: ยอม row ที่ `receipt_no != null OR status='pending_approval'` (filter ฝั่ง client หรือเอา `.not` ออกแล้ว filter เอง)
- เพิ่ม `contract_no` ใน select (line 844) — ใช้แสดง CC + เป็น tx id สำหรับ print
- **Render** (line 970-989 area):
  - tx `pending_approval`: แสดง "Transaction No. (CC): <contract_no>" + badge "รออนุมัติ" (สีเหลือง/amber) + ปุ่ม **"พิมพ์ใบแจ้งหนี้"** → `window.open('/backend/approvals/receipt/<id>?mode=invoice','_blank')` (หรือ frontend route ตาม 2b)
  - tx `confirmed`: แสดง "Receipt: <receipt_no>" (RE/PI) ตามเดิม (line 976) — ปุ่มพิมพ์ใบแจ้งหนี้ **หาย**
  - tx `void`/`converted`: ตามเดิม (badge line 977-978), ไม่มีปุ่มใบแจ้งหนี้
  - CP pending: ปุ่มใบแจ้งหนี้หาย (CP ไม่มีใบแจ้งหนี้)
- [ ] **ต้องเก็บ**: อ่าน customers/page.tsx line 780-1000 (interface `PurchaseRow` line ~783-790 + fetch line 840-905 + render line 960-995) — ดู field ปัจจุบัน, เพิ่ม `contract_no`, `id`, status handling

**ใบแจ้งหนี้ = template เดียวกับ Receipt** (ภาพ/ข้อมูลครบ) แค่หัวข้อ + เลขที่เปลี่ยน → ดู 2b

---

### Task 3 — Receipt No. Prefix: Convert → PI, อื่นๆ → RE

**File**: `app/api/approvals/confirm/route.ts`

**ปัจจุบัน** (line 126-129):
```ts
const hasCashLike = (payments ?? []).some(p => !p.is_complimentary && ['cash','transfer','credit'].includes(p.channel_type))
const receiptPrefix = hasCashLike ? 'RE' : 'PI'
```
→ บัค: Wallet-Deposit ล้วน (ไม่มี cash) → `hasCashLike=false` → ออก `PI` (ผิด — ควร RE)

**แก้** (logic ใหม่):
```ts
// คำนวณ convertWalletPay ก่อน (ปัจจุบันอยู่ line 132-137 — ต้องย้ายขึ้นก่อน line 129 หรือใช้ค่าใหม่)
const convertWalletPay = (payments ?? [])
  .filter(p => p.channel_type === 'wallet' && (p.sub_type ?? 'deposit') === 'convert')
  .reduce((s, p) => s + (p.amount ?? 0), 0)
// PI เฉพาะเมื่อมีจ่ายด้วยวงเงิน Convert; ที่เหลือ (cash/credit/transfer/wallet-deposit/comp) = RE
const receiptPrefix = convertWalletPay > 0 ? 'PI' : 'RE'
```
- ⚠️ ระวัง: `convertWalletPay` ปัจจุบันคำนวณที่ line 137 (หลัง line 129) → ต้อง reorder ให้คำนวณก่อนใช้ หรือคำนวณ inline ที่ line 129 แล้วลบตัวซ้ำ (line 132-138 มี `walletPayByKind` helper — ใช้ helper นั้นได้ แต่ helper ประกาศหลัง line 129 → ย้าย helper ขึ้น)
- **ไม่ต้องเก็บข้อมูลเพิ่ม** — logic ชัด. `sub_type='convert'` มาจาก Wave 11 (payment_channels Convert.sub_type='convert')

**ผลกระทบ**: ใบเสร็จที่จ่ายด้วย Convert → receipt_no = `PI...`; Deposit/Cash → `RE...`. รายงานไม่กระทบ (ใช้ status ไม่ใช่ prefix)

---

### Implementation Order (Wave 14)
1. **Task 3** (Receipt prefix) — เล็ก, isolated, confirm/route.ts บรรทัดเดียว (+ reorder)
2. **Task 1** (Consult popup) — standalone, pos/page.tsx
3. **Task 2a** (success screen ปุ่มใบแจ้งหนี้) — ต้องรู้ rpc_pos_save return id ก่อน
4. **Task 2b** (invoice template mode) — แก้ receipt page + ตัดสิน permission risk
5. **Task 2c** (customers print pending invoice) — รอ 2b

### Pre-implement Research Needed (Junior เก็บก่อนลงมือ)

> **Status**: Wave 14 ยัง 📝 PLANNED — ยังไม่ implement (Junior ข้ามไปทำ Wave 15 ก่อน). Research บางส่วนเก็บแล้ว 2026-06-14.

- [~] **R1** `rpc_pos_save` return shape (partial 2026-06-14): `app/api/pos/save/route.ts:26-44` เรียก `admin.rpc('rpc_pos_save', {...})` แล้ว `return NextResponse.json(data)` ตรงๆ. pos page อ่าน `result.contract_no` ได้ (line 743-744) → `data` เป็น object มี `contract_no`. **ยังไม่ยืนยัน `data.id`** — ต้องอ่าน RPC source (Supabase MCP) ว่า RETURNS มี transaction `id` ไหม; ถ้าไม่มี → แก้ RPC ให้ return `id` (Task 2a ต้องใช้เปิด invoice route)
- [x] **R2/R4** route placement — **DECISION (user 2026-06-14): ใช้ Frontend route ใหม่** `/frontend/pos/invoice/[id]` + แยก receipt/invoice template เป็น component กลาง (เลี่ยง backend layout guard ที่ seller frontend-only เข้าไม่ได้). ไม่แตะ backend guard.
- [ ] **R3** อ่าน `customers/page.tsx` line 780-1000: interface PurchaseRow + fetch + render purchase tab (Task 2c) — ยังไม่เก็บ
- [x] **R5** `savedTx` state (verified 2026-06-14): `pos/page.tsx:126` = `useState<{ contractNo: string; total: number; memberName: string } | null>` → **ต้องเพิ่ม `id: string`**; set ที่ line 744 `setSavedTx({ contractNo: result.contract_no, ... })` → เพิ่ม `id: result.id` (รอ R1 ยืนยัน RPC คืน id)

### Files to Change (Wave 14)
| File | Action | Task |
|---|---|---|
| `app/(frontend)/frontend/pos/page.tsx` | UPDATE — consult popup + success screen ปุ่มใบแจ้งหนี้ + savedTx.id | 1, 2a |
| `app/(backend)/backend/approvals/receipt/[id]/page.tsx` | REFACTOR — แยก render เป็น component กลาง (reuse ทั้ง receipt + invoice) | 2b |
| `app/(frontend)/frontend/pos/invoice/[id]/page.tsx` | **CREATE** (decision R2/R4 = frontend route) — invoice mode, ใช้ component กลาง | 2b |
| `app/api/pos/save/route.ts` (หรือ rpc_pos_save) | UPDATE (ถ้า R1 ไม่มี id) — return tx id | 2a |
| `app/(frontend)/frontend/customers/page.tsx` | UPDATE — pending tx + ปุ่มพิมพ์ใบแจ้งหนี้ (→ frontend invoice route) | 2c |
| `app/api/approvals/confirm/route.ts` | UPDATE — receiptPrefix Convert→PI | 3 |

### Acceptance (Wave 14)
- [ ] POS ไม่เลือก Consult + กดส่ง → popup ยืนยัน; "ยืนยัน" ส่งได้, "แก้ไข" กลับหน้า POS
- [ ] Success screen: ปุ่ม "พิมพ์ใบแจ้งหนี้" เปิดใบแจ้งหนี้ (หัวข้อ "ใบแจ้งหนี้ (Invoice)", No. = CC contract)
- [ ] CP contract: ปุ่มใบแจ้งหนี้หาย เหลือ "ขายรายการใหม่"
- [ ] ใบแจ้งหนี้ใช้ template เดียวกับใบเสร็จ (logo/ข้อมูล/ตารางครบ) เปลี่ยนแค่หัวข้อ + เลขที่
- [ ] customers Transaction History: tx pending แสดง CC + ปุ่ม "พิมพ์ใบแจ้งหนี้"; อนุมัติแล้ว → กลายเป็น Receipt RE/PI, ปุ่มหาย; ปฏิเสธ → หาย
- [ ] จ่ายด้วย Wallet Convert → receipt_no = `PI...`; Cash/Credit/Transfer/Wallet-Deposit → `RE...`
- [ ] Build ผ่าน

---

## ✅ Wave 15 — Permission Gates: Print Receipt + Approvals Access + HN Open/Create Guard

> **Status**: ✅ IMPLEMENTED (2026-06-14, build เขียว, ยังไม่ทดสอบ UI ใน browser)
> - **A1** `lib/permissions.ts`: เพิ่ม `APPROVALS_PRINT_RECEIPT` constant + label + FEATURE_CHILDREN.backend_approvals + FEATURE_PARENT
> - **A2** `app/(backend)/backend/approvals/page.tsx`: `canPrintReceipt` flag + default tab='approved' สำหรับ print-only user + TAB_CONFIG filter (ซ่อน pending/rejected ถ้าไม่มี CC/CP) + gate print button + gate container condition
> - **B** `app/(frontend)/frontend/customers/page.tsx`: ครอบปุ่ม "เปิด HN" ด้วย `can(perms, FRONTEND_FEATURES.CREATE_MEMBER)`
> - **C** `app/(frontend)/layout.tsx`: เพิ่ม `blockedByPerm` flag — render spinner แทน children เมื่อ perms โหลดแล้วแต่ไม่มีสิทธิ์ path นั้น (กัน flash)
> - **ค้าง**: ทดสอบ browser — print-only user เข้า approvals เห็น approved tab เท่านั้น, ปุ่ม Print Receipt โผล่/ซ่อนถูก, เปิด HN button หายสำหรับ user ไม่มี CREATE_MEMBER, members/new ตรงๆ ไม่ flash

> **Status**: 📝 PLANNED — ต่อยอดจาก Wave 14 R2 (Receipt Print อยู่ใต้ `/backend/approvals/page.tsx`). แทนที่จะทำ frontend invoice route, ใช้ permission ที่หน้า approvals ให้ seller ที่ได้สิทธิ์เข้ามาพิมพ์ใบเสร็จ/แก้วันได้
> **Complexity**: Medium (1 permission ใหม่ + 3 จุด UI gate + 1 flash fix)

### เป้าหมาย
1. **เพิ่ม permission "พิมพ์ใบเสร็จรับเงิน"** ใต้ `รออนุมัติรายการขาย` (คู่กับ `แก้ไขวันทำรายการ` ที่มีอยู่แล้ว)
2. **approvals/page.tsx behavior ตาม permission**:
   - มีสิทธิ์ แก้วัน และ/หรือ พิมพ์ใบเสร็จ แต่**ไม่มี** CC/CP → เห็นแค่แถบ "อนุมัติแล้ว" (ซ่อน "รออนุมัติ" + "ปฏิเสธ") เพื่อเข้ามาแก้วัน/พิมพ์
   - ไม่มีสิทธิ์ แก้วัน → ซ่อนปุ่ม "แก้ไขวันทำรายการ", ปุ่ม Print Receipt เลื่อนชิดซ้าย
   - ไม่มีสิทธิ์ พิมพ์ใบเสร็จ → ซ่อนปุ่ม Print Receipt
3. **customers/page.tsx**: ไม่มีสิทธิ์ สร้าง HN → ซ่อนปุ่ม "เปิด HN" (เซลล์เข้าหน้านี้ได้ แต่ปุ่มหาย)
4. **members/new flash fix**: ไม่มีสิทธิ์ + พิมพ์ลิงก์เข้าตรง → หน้าว่างแล้ว redirect ทันที (ปัจจุบันแสดงแวบนึงแล้วเด้ง)

---

### Task A — Permission "พิมพ์ใบเสร็จรับเงิน" + Approvals Gating

#### A1 — เพิ่ม permission (`lib/permissions.ts`)
Mirror `backend_approvals_edit_date` ทุกจุด (verified line refs):
| บรรทัด | เพิ่มอะไร |
|---|---|
| ~20 `BACKEND_FEATURES` | `APPROVALS_PRINT_RECEIPT: 'backend_approvals_print_receipt',` (ใต้ APPROVALS_EDIT_DATE line 20) |
| ~79 `FEATURE_LABELS` | `backend_approvals_print_receipt: 'พิมพ์ใบเสร็จรับเงิน',` |
| line 111 `FEATURE_CHILDREN.backend_approvals` | เพิ่ม `'backend_approvals_print_receipt'` ใน array |
| line 134 `FEATURE_PARENT` | `backend_approvals_print_receipt: 'backend_approvals',` |

→ เป็น child ของ `backend_approvals` → cascade: ติ๊ก child auto-ติ๊ก parent → user ผ่าน gate `backend_approvals` เข้าหน้า approvals ได้

#### A2 — approvals/page.tsx (`app/(backend)/backend/approvals/page.tsx`)

**เพิ่ม perm flag** (ถัดจาก line 219 `canEditDate`):
```ts
const canPrintReceipt = userPerms ? can(userPerms, BACKEND_FEATURES.APPROVALS_PRINT_RECEIPT) : false
```

**Tab visibility** (TAB_CONFIG line 326-330 + render line 344-353):
- ถ้า `!canSeeCC && !canSeeCP` (ไม่มีสิทธิ์อนุมัติ) → filter TAB_CONFIG เหลือแค่ `key==='approved'`
- default tab (line 175 `useState<TabFilter>('pending')`) → ถ้าไม่มี CC/CP ต้องเริ่มที่ `'approved'`
  - แก้: `useState<TabFilter>(...)` หรือ effect: หลังโหลด perms ถ้าไม่มี CC/CP → `setTab('approved')`
- ⚠️ super-admin (perm 0 rows, line 203 `superAdmin`) → เห็นทุกแถบเหมือนเดิม (canSeeCC/CP = true ผ่าน can())

**Print Receipt button** (line 522-527) — ปัจจุบัน gate แค่ `!CP`:
```ts
// เดิม: {!(tx.contract_no ?? '').startsWith('CP') && ( <Print Receipt button> )}
// ใหม่: {canPrintReceipt && !(tx.contract_no ?? '').startsWith('CP') && ( ... )}
```

**Container condition** (line 514) — ปัจจุบัน `tab==='approved' && (canEditDate || !CP)`:
```ts
// ใหม่: tab==='approved' && (canEditDate || (canPrintReceipt && !CP))
```
→ ถ้าไม่มีทั้ง 2 สิทธิ์ → ไม่ render แถว action เลย
→ ถ้ามีแค่ print (ไม่มี editDate) → ปุ่ม Print เป็นปุ่มแรกใน flex row (line 515) = ชิดซ้ายอัตโนมัติ ✅ (ไม่ต้องแก้ layout เพิ่ม)

**[ ] ต้องเก็บ (R-A1)**: ตรวจ backend layout guard — `app/(backend)/layout.tsx` gate หน้า approvals ด้วย feature อะไร (`backend_approvals`?). ยืนยัน user ที่มีแค่ child `print_receipt`/`edit_date` (ไม่มี `backend_approvals` ตรงๆ) — `can()` คืน true ผ่าน cascade ไหม หรือ user_permissions เก็บ parent row แยก. ดู `can()` logic + ว่า granting child เขียน parent row ลง DB ไหม (Wave 6/12 cascade pattern)
**[ ] ต้องเก็บ (R-A2)**: ตรวจ approve/reject action (line 459/455) — ถ้า user ไม่มี CC/CP เห็นแค่ tab approved อยู่แล้ว → ปุ่ม approve/reject อยู่ใน `tab==='pending'` block (line 453) → ไม่แสดง ✅ (ยืนยันไม่มี path อื่นโผล่)

---

### Task B — customers "เปิด HN" Button Gate

**File**: `app/(frontend)/frontend/customers/page.tsx`

**ปุ่ม "เปิด HN"** (line 1193-1200): `router.push('/frontend/members/new')` — ปัจจุบัน**ไม่ gate**

**แก้**: ครอบด้วย `can(perms, FRONTEND_FEATURES.CREATE_MEMBER)`:
```ts
{perms !== null && can(perms, FRONTEND_FEATURES.CREATE_MEMBER) && (
  <button onClick={() => router.push('/frontend/members/new')} ...>เปิด HN</button>
)}
```
- `perms` state มีแล้ว (line 1117), `can` + `FRONTEND_FEATURES` import แล้ว (line 8)
- เซลล์ทุกคนเข้า `/frontend/customers` ได้ (มี `CUSTOMERS` perm) แต่ไม่มี `CREATE_MEMBER` → ปุ่มหาย ✅

---

### Task C — members/new Flash Redirect Fix

**File**: `app/(frontend)/layout.tsx`

**Root cause** (verified): guard มีอยู่แล้ว — `PROTECTED_PATHS` line 12-16 (`/frontend/members` → CREATE_MEMBER) + effect line 86-93 `router.replace('/frontend')`. แต่ render gate line 202-204:
```ts
{isProtectedPath && perms === null ? <spinner/> : children}
```
เมื่อ perms โหลดเสร็จ (≠ null) → render `children` **ทันที** แต่ redirect effect (line 86-93) ยิงเฟรมถัดไป → page แสดงแวบนึงก่อนเด้ง

**แก้**: gate ให้ครอบกรณี "perms โหลดแล้วแต่ไม่มีสิทธิ์ของ protected path นั้น" → render ว่าง/spinner แทน children (ระหว่างรอ redirect):
```ts
// คำนวณ matched protected feature ของ pathname ปัจจุบัน
const matchedProtected = PROTECTED_PATHS.find(([path]) => pathname.startsWith(path))
const blockedByPerm = !!matchedProtected && perms !== null && !can(perms, matchedProtected[1])
// render:
{(isProtectedPath && perms === null) || blockedByPerm ? <spinner/> : children}
```
→ ไม่มีสิทธิ์ = เห็น spinner (ว่าง) แล้วเด้งทันที ไม่ flash content ✅
- ⚠️ ดู structure `PROTECTED_PATHS` (line 12-16) — เป็น array of `[path, feature]` tuple → `matchedProtected[1]` = feature
- ⚠️ `isProtectedPath` ปัจจุบันคำนวณยังไง (grep ในไฟล์) — reuse ได้

**[ ] ต้องเก็บ (R-C1)**: อ่าน `app/(frontend)/layout.tsx` line 1-95 เต็ม — ยืนยัน `isProtectedPath` definition + `PROTECTED_PATHS` shape + ว่า members/new page เองมี internal guard ซ้ำไหม (ถ้ามี ลบ/ปล่อยให้ layout จัดการที่เดียว)

---

### 📋 Pre-implement Research Checklist (Junior เก็บก่อนลงมือ)

#### ✅ R-A1 — Backend layout gate + cascade (verified 2026-06-14)

**Files**: `app/(backend)/layout.tsx`, `lib/permissions.ts`, `app/(backend)/backend/users/page.tsx`

**Gate logic**:
- `layout.tsx:300` — `canAccessBackend(userPerms)` = any backend feature in perms set → pass. `backend_approvals_print_receipt` ∈ `BACKEND_FEATURES` → counts → print-only user **เข้า backend ได้** ✅
- **ไม่มี per-path gate** ใน backend layout — ทุก path ที่ผ่าน `canAccessBackend` render `children` ตรง (`layout.tsx:528-532`: `perms===null ? spinner : children`)
- Sidebar "รออนุมัติ" link (`layout.tsx:368`): `can(perms, BACKEND_FEATURES.APPROVALS)` = `perms.has('backend_approvals')`

**`can()` function** (`lib/permissions.ts:212`):
```ts
export function can(perms, feature): boolean {
  if (!perms) return false
  return perms.has(feature)  // pure lookup, ไม่มี cascade
}
```
→ `can()` ไม่ cascade ขึ้น parent เอง

**DB cascade (users/page.tsx `togglePerm` line 98-100)**:
```ts
if (next) {
  for (const anc of getAncestors(feature)) updates[anc] = true  // auto-check ancestors
}
```
→ เมื่อ admin ติ๊ก `backend_approvals_print_receipt` ใน users page → auto-ติ๊ก `backend_approvals` parent ด้วย → `savePerms` upserts ทั้งคู่ลง DB
→ `loadUserPermissions` อ่านขึ้นมา: `perms.has('backend_approvals')` = **true** ✅
→ sidebar "รออนุมัติ" โผล่ ✅ + approvals page gate ผ่าน ✅

**ข้อควรระวัง**: หาก insert ลง `user_permissions` โดยตรงผ่าน SQL โดยไม่ใส่ parent row → cascade จะไม่ทำงาน → user ไม่เห็น sidebar link (แต่ยังเข้า backend ได้ถ้ามี backend feature อื่น). ปกติผ่าน UI ปลอดภัย.

**🔑 approved-tab query scope (verified line 248-264)** — สำคัญต่อ Task A2:
- approved tab query: `status='confirmed'` + **branch isolation** (`branch_id = userBranchId` ถ้าไม่ใช่ super-admin) + date range เท่านั้น
- **ไม่มี CC/CP scope filter ใน query** — `contractFilter` (line 263-264 `.like('contract_no','CC%')`) เป็น manual dropdown ผู้ใช้เลือกเอง ไม่ผูก permission
- → print-only user (ไม่มี CC/CP) query approved tab return rows ของ branch ตัวเองครบทั้ง CC+CP → **พิมพ์ใบเสร็จได้จริง ไม่ blocker** ✅
- ⚠️ contractFilter dropdown vs badge (line 367): `canSeeCC && canSeeCP ? dropdown : badge`. print-only → fallback badge "CC เท่านั้น" (เพราะ canSeeCP=false) — **คนละ logic กับ query**; Task A2 ควรปรับ badge/dropdown สำหรับ print-only ให้สื่อถูก (polish ไม่ใช่ blocker)

---

#### ✅ R-A2 — approve/reject อยู่ใน pending tab เท่านั้น (verified 2026-06-14)

**File**: `app/(backend)/backend/approvals/page.tsx`

- `approve`/`reject` buttons: line 453 block = `{tab === 'pending' && (...)}` → ไม่โผล่บน approved/rejected tab ✅
- **แต่ TAB_CONFIG (line 326-330) แสดงครบ 3 tabs (pending/approved/rejected) เสมอ** — ไม่ filter ตาม canSeeCC/canSeeCP ตรงๆ
- `{(canSeeCC || canSeeCP) && (...)}` ที่ line 364 = ซ่อน pending count badge เท่านั้น, ไม่ซ่อน tab
- Print-only user (ไม่มี CC/CP): เห็น 3 tabs แต่ pending tab ว่าง (query filter CC/CP → 0 results). Wave 15 ต้องเพิ่ม logic ซ่อน pending/rejected tab + set default tab = 'approved'

---

#### ✅ R-B1 — perms + can + FRONTEND_FEATURES ใน customers/page.tsx (verified 2026-06-14)

**File**: `app/(frontend)/frontend/customers/page.tsx`

- line 8: `import { loadUserPermissions, can, FRONTEND_FEATURES, type AnyFeature } from '@/lib/permissions'` ✅ import ครบ
- line 1117: `const [perms, setPerms] = useState<Set<AnyFeature> | null>(null)` ✅ state มีแล้ว
- line 1128/1132: load + set perms ✅
- ปุ่ม "เปิด HN" (line 1193-1200): ปัจจุบัน **ไม่ gate** → ต้องครอบ `can(perms, FRONTEND_FEATURES.CREATE_MEMBER)`
- ไม่มีปุ่มอื่นที่ต้องเพิ่ม gate (ปุ่มอื่นในหน้านี้เป็น customer-level actions ที่ CUSTOMERS perm ครอบอยู่แล้ว)

---

#### ✅ R-C1 — Frontend layout PROTECTED_PATHS + flash root cause (verified 2026-06-14)

**File**: `app/(frontend)/layout.tsx`

**PROTECTED_PATHS** (line 11-17):
```ts
const PROTECTED_PATHS: [string, AnyFeature][] = [
  ['/frontend/members', FRONTEND_FEATURES.CREATE_MEMBER],
  ['/frontend/customers', FRONTEND_FEATURES.CUSTOMERS],
  ['/frontend/pos', FRONTEND_FEATURES.POS],
  ['/frontend/job-orders', FRONTEND_FEATURES.JOB_ORDER],
  ['/frontend/opd', FRONTEND_FEATURES.OPD],
]
```
→ array of `[string, AnyFeature]` tuples. `matchedProtected[0]` = path, `matchedProtected[1]` = feature

**`isProtectedPath`** (line 115):
```ts
const isProtectedPath = PROTECTED_PATHS.some(([path]) => pathname.startsWith(path))
```

**Redirect effect** (line 85-93):
```ts
useEffect(() => {
  if (!perms) return
  for (const [path, feature] of PROTECTED_PATHS) {
    if (pathname.startsWith(path) && !can(perms, feature)) {
      router.replace('/frontend'); return
    }
  }
}, [perms, pathname, router])
```

**Flash root cause**: render line (หา line ~202): `{isProtectedPath && perms === null ? <spinner/> : children}` — เมื่อ perms โหลดเสร็จ (≠ null) แต่ไม่มีสิทธิ์ → condition false → render `children` → redirect effect ยิง frame ถัดไป → flash 1 frame

**Internal guard ใน members/new**: ไม่มี — layout จัดการทั้งหมด (ยืนยันจาก code: ไม่มี `useEffect` guard ใน page.tsx ที่ redirect เอง)

**แก้ตาม Task C**: เพิ่ม `blockedByPerm` condition ก่อน render children:
```ts
const matchedProtected = PROTECTED_PATHS.find(([path]) => pathname.startsWith(path))
const blockedByPerm = !!matchedProtected && perms !== null && !can(perms, matchedProtected[1])
// render: {(isProtectedPath && perms === null) || blockedByPerm ? <spinner/> : children}
```

---

#### ✅ R-D1 — users page render tree (verified 2026-06-14)

**File**: `app/(backend)/backend/users/page.tsx`

- `renderFeature(feature, depth)` (line 162-203): recursive — `const subs = FEATURE_CHILDREN[feature]` → render subs at depth+1
- Adding `'backend_approvals_print_receipt'` ใน `FEATURE_CHILDREN.backend_approvals` array (lib/permissions.ts) → auto-renders ใต้ "รออนุมัติรายการขาย" ✅
- **ไม่ต้องแก้ users/page.tsx** — render tree ดึงจาก `FEATURE_CHILDREN` โดยตรง

---

#### ✅ R-E1 — seed/backfill permission ใหม่ (verified 2026-06-14)

**File**: `lib/permissions.ts:203`
```ts
if (rows.length === 0) return new Set<AnyFeature>(ALL_FEATURES)
```
→ super-admin = 0 rows ใน `user_permissions` → `ALL_FEATURES` granted อัตโนมัติ รวม feature ใหม่ด้วย ✅ **ไม่ต้อง backfill migration**

- Regular users: เริ่มต้นไม่มีสิทธิ์ใหม่ → admin ต้องติ๊กใน users page UI เอง (หรือผ่าน role assignment)
- `savePerms` (line 122-128): upserts ALL_FEATURES ทุกตัว → feature ใหม่จะถูก upsert `granted=false` โดย default เมื่อ admin save perms ของ user นั้นครั้งแรกหลัง deploy

---

### Files to Change (Wave 15)
| File | Action | Task |
|---|---|---|
| `lib/permissions.ts` | UPDATE — เพิ่ม `APPROVALS_PRINT_RECEIPT` (4 จุด mirror edit_date) | A1 |
| `app/(backend)/backend/approvals/page.tsx` | UPDATE — `canPrintReceipt` + tab filter + print/container gate | A2 |
| `app/(frontend)/frontend/customers/page.tsx` | UPDATE — gate ปุ่ม "เปิด HN" ด้วย CREATE_MEMBER | B |
| `app/(frontend)/layout.tsx` | UPDATE — render gate กัน flash protected path | C |

### Acceptance (Wave 15)
- [ ] users page มี checkbox "พิมพ์ใบเสร็จรับเงิน" ใต้ "รออนุมัติรายการขาย"
- [ ] user มี print+/edit แต่ไม่มี CC/CP → เข้า approvals เห็นแค่แถบ "อนุมัติแล้ว"
- [ ] ไม่มีสิทธิ์ edit-date → ไม่เห็นปุ่มแก้วัน, ปุ่ม Print ชิดซ้าย
- [ ] ไม่มีสิทธิ์ print → ไม่เห็นปุ่ม Print Receipt
- [ ] customers: ไม่มี CREATE_MEMBER → ปุ่ม "เปิด HN" หาย (แต่เข้าหน้าได้)
- [ ] พิมพ์ลิงก์ `/frontend/members/new` ตรงโดยไม่มีสิทธิ์ → หน้าว่าง redirect ทันที ไม่ flash
- [ ] Build ผ่าน

---

## 🔧 Wave 16 — POS UX Redesign + Print Chrome + Transaction History + Invoice Text

> **Status**: ✅ IMPLEMENTED (2026-06-15, build เขียว, ยังไม่ทดสอบ UI ใน browser)
> - **F1** `ReceiptDocument.tsx`: signature section `text-sm` → `text-[11px]`
> - **Task 1** print chrome: `print:hidden` บน frontend `<aside>`+`<header>`, backend `<aside>`+mobile `<header>`; `app/globals.css` เพิ่ม `@media print { @page{margin:0} html,body,main overflow:visible }`
> - **Task 2** `customers/page.tsx`: modal width conditional (`history|profile` → `max-w-3xl`, อื่น `max-w-sm`), content `max-h-[55vh]` → `max-h-[75vh]` + `md:p-6`
> - **Task 3** `pos/page.tsx`: ลบปุ่ม Payment จาก action row (เหลือ 3: สาขา/เซลล์/Consult), เพิ่ม Payment bar เต็มกว้างใน Summary ใต้ส่วนลด เหนือยอดสุทธิ
> - **Task 3.1** pagination: `skuPage` state + `SKU_PAGE_SIZE=20` + `pagedSkus` + `pageNumbers()` helper (compact 1…N) + reset effect on kind/cat/group/type/search
> - **Task 3.2** discount segmented toggle `฿ | %` (active = indigo fill) แทนปุ่ม toggle เดี่ยว
> - **Task 3.3** mobile step: `mobileStep:'browse'|'cart'` — SKU pane `hidden md:flex` เมื่อ cart, Cart pane `hidden md:flex` เมื่อ browse + `w-full md:w-80`; ปุ่มลอย "ถัดไป → ตะกร้า" (md:hidden) + ปุ่ม "← เลือกเพิ่ม" (md:hidden); reset เป็น browse หลังขายเสร็จ
> - **ค้าง**: ทดสอบ browser (print preview เห็นเฉพาะใบ, modal ใหญ่ขึ้น, POS payment bar flow, pagination, mobile step)

### Wave 16 — Follow-up (2026-06-15)
> Feedback หลังส่งรอบแรก:
> - **Member ขึ้น header**: ย้าย member selector ไปอยู่ข้าง POS title (SKU browser header), เอา "N รายการ" ออก, ลบ member block ออกจาก cart pane (กันซ้ำ) + gate: ไม่เลือกสมาชิก → SKU grid แสดง "เลือกสมาชิกก่อนเริ่มขาย" + ปุ่ม
> - **Task 3.1** scroll-to-top: `skuScrollRef` + effect `scrollTo({top:0,behavior:'smooth'})` เมื่อ skuPage เปลี่ยน
> - **Task 3.3** float ปุ่ม "ถัดไป → ตะกร้า": เปลี่ยนจาก footer เป็น `absolute bottom-0` ลอยทับ grid + gradient fade + `pointer-events-none` wrapper (ปุ่ม `pointer-events-auto`) + scroll area `pb-24 md:pb-4` กันบังรายการสุดท้าย; แสดงเฉพาะเมื่อ cart > 0
> - **Mobile modals ไม่เบียด** (BranchModal / ConsultModal / SalesAgencyModal): 2-pane `w-1/2` side-by-side → `flex-col md:flex-row` stack แนวตั้ง mobile, แต่ละ pane `w-full md:w-1/2`, list `max-h-[30-35vh] md:max-h-none md:flex-1` ให้ scroll ยาวแทนเบียด, border `md:border-r` / `border-t md:border-t-0`
> - **Build**: เขียว (Compiled successfully)
> - **ค้าง**: ทดสอบ browser mobile จริง (modal stack, float button, member gate)

> **เดิม**: 📝 PLANNED (2026-06-15) — feedback ต่อจาก Wave 14. Complexity: Medium-Large (Task 3.3 mobile หนักสุด)

### F1 — Invoice ย่อ text Salesperson/Cashier (เล็ก)
- **File**: `components/receipt/ReceiptDocument.tsx` signature section (`ชื่อพนักงานขาย/Salesperson Name`, `ชื่อพนักงานแคชเชียร์/Cashier Name`) → ลด font `text-sm` → `text-[11px]`

### Task 1 — Print เฉพาะ Receipt/Invoice (ซ่อน chrome + browser header)
อาการ (ดูภาพ user): กด Print ติด browser header `6/15/26, 2:14 AM` + `Clinic CRM` + app header (hamburger + `ทดสอบ v2 (admin4321)`). ต้องการพิมพ์ตั้งแต่ **Logo / ชื่อบริษัท / ที่อยู่ ลงไป** (= ReceiptDocument body)
- **Files**:
  - `app/(frontend)/layout.tsx`: `<aside>` (line ~125) + `<header>` (line ~189) → เพิ่ม `print:hidden`
  - `app/(backend)/layout.tsx`: `<aside>` (line ~378) + `<header>` (line ~520) → `print:hidden`
  - `app/globals.css`: เพิ่ม `@media print { @page { margin: 0 } }` (ตัด browser date/title/url) + ให้ `main` print overflow visible กัน clip
- ⚠️ `@page margin:0` ตัดแค่ browser auto header/footer — เนื้อหาไม่ชิดขอบเพราะ ReceiptDocument มี `px-12 py-10` / `print:px-10 print:py-8` อยู่แล้ว
- **Validate**: เปิด invoice/receipt → Ctrl+P → preview เห็นเฉพาะใบ (Logo ลงไป) ไม่มี chrome/browser header

### Task 2 — Transaction History modal ใหญ่ขึ้น
- **File**: `app/(frontend)/frontend/customers/page.tsx`
- modal width (line ~134) `max-w-sm` → conditional: `view==='history'||view==='profile'` ใช้ `max-w-3xl`, เมนูปกติ `max-w-sm`
- content (line ~181) `max-h-[55vh]` → `max-h-[75vh]` + เพิ่ม spacing rows ไม่ให้เบียด

### Task 3 — ย้าย Payment ลงใต้ส่วนลด (เหนือยอดสุทธิ)
> **เหตุผล**: คีย์ขายมูลค่าสูง (เช่น Ulthera 500 shot = 24,500) เลือกช่องทางชำระก่อน แล้วมากดส่วนลดทีหลัง → ยอดไม่ตรง ส่งไม่ได้ ต้องย้อนแก้. ย้ายปุ่มให้ flow = **ลด → เลือกช่องทาง** ธรรมชาติ
- **File**: `app/(frontend)/frontend/pos/page.tsx`
- ลบปุ่ม Payment ออกจาก action row (line ~959-963) → เหลือ 3 ปุ่ม (สาขา / เซลล์-Agency / Consult)
- เพิ่ม **Payment bar** เต็มกว้างใน Summary section ระหว่างส่วนลด (line ~1016) กับ ยอดสุทธิ (line ~1017)
- ❌ **ไม่ทำ auto-clear payment** (user ยืนยัน: แค่ย้ายปุ่มพอ เพราะ flow บังคับ ลด > ช่องทาง อยู่แล้ว)

### Task 3.1 — Pagination SKU 20/หน้า
- **File**: pos/page.tsx — เพิ่ม `skuPage` state, paginate `visibleSkus` (line ~290) → slice 20/หน้า, page nav `1 2 3 4 … ถัดไป` ใต้ grid, reset page เมื่อ kind/filter/search เปลี่ยน
- ครอบทุก kind: บริการ/สินค้า/วงเงิน/Bundle

### Task 3.2 — Highlight ปุ่มส่วนลด ฿/%
- **File**: pos/page.tsx toggle (line ~1008) → segmented toggle 2 ช่อง `฿ | %` สีชัด + hint "ลดได้ทั้งบาท/เปอร์เซ็นต์"

### Task 3.3 — Mobile UX/UI step flow (ปุ่มเบียดใช้ไม่ได้)
> **ปัญหา**: บนมือถือ 2-pane (SKU + cart) เบียดกัน ปุ่ม action เล็กจนกดไม่ได้
> **ข้อเสนอ UX** (step wizard เฉพาะ mobile `<md`, desktop คงเดิม):
- เพิ่ม state `mobileStep: 'browse' | 'cart'`
- **Step browse** (`<md`): ซ่อน cart pane, SKU เต็มจอ, ปุ่มลอยล่าง **"ถัดไป → ตะกร้า (N รายการ · ฿total)"**
- **Step cart** (`<md`): ซ่อน SKU pane, แสดงเรียงบนลงล่าง:
  1. รายการสินค้า + ราคา (แก้ qty ได้)
  2. ส่วนลด (฿/%)
  3. สาขา / เซลล์-Agency / Consult (เป็น row ปุ่มหรือ accordion)
  4. Payment channel
  5. หมายเหตุ
  6. ปุ่ม "ส่งคำขาย · ฿total"
  - ปุ่มบน "← เลือกเพิ่ม" กลับ step browse
- **Desktop (`md+`)**: 2-pane เดิม ไม่กระทบ (ใช้ responsive class `md:` แยก branch)

### Files to Change (Wave 16)
| File | Action | Task |
|---|---|---|
| `components/receipt/ReceiptDocument.tsx` | UPDATE — ย่อ font signature | F1 |
| `app/(frontend)/layout.tsx` | UPDATE — `print:hidden` chrome | 1 |
| `app/(backend)/layout.tsx` | UPDATE — `print:hidden` chrome | 1 |
| `app/globals.css` | UPDATE — `@page margin:0` print | 1 |
| `app/(frontend)/frontend/customers/page.tsx` | UPDATE — modal width/height conditional | 2 |
| `app/(frontend)/frontend/pos/page.tsx` | UPDATE — ย้าย payment + pagination + discount highlight + mobile step | 3, 3.1, 3.2, 3.3 |

### Acceptance (Wave 16)
- [ ] Print invoice/receipt เห็นเฉพาะใบ (Logo ลงไป) ไม่มี app chrome / browser header
- [ ] Transaction History กว้าง/สูงขึ้น ไม่เบียด
- [ ] Payment อยู่ใต้ส่วนลด เหนือยอดสุทธิ; flow ลด→ช่องทาง ไม่ติด
- [ ] SKU 20/หน้า + page nav ทุก kind
- [ ] ปุ่มส่วนลด ฿/% เด่นชัด
- [ ] Mobile: step browse → ถัดไป → cart (ลด/สาขา/เซลล์/consult/payment) → ส่งคำขาย; desktop เดิม
- [ ] Build ผ่าน

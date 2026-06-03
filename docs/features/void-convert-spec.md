# Void & Convert — Feature Specification

## Overview

Two post-sale operations on transactions with status `confirmed`:

| Operation | What it does | Time constraint |
|-----------|-------------|-----------------|
| **Void** | Cancel the entire transaction | Within 24 h of `created_at` |
| **Convert** | Convert remaining unused service value to wallet credit | Any time while service is unused |

---

## Status Flow

```
approval_pending
  ├─► confirmed       (approved)
  │     ├─► voided    (Void within 24 h)
  │     └─► converted (Convert unused value)
  └─► cancelled       (rejected)
```

---

## Void

### Rules
- Only `confirmed` transactions can be voided.
- Must be executed within **24 hours** of `created_at`.
- Voiding reverses all financial effects:
  - If `payment_deposit > 0` on any item → return that amount to the member's wallet.
  - If payment was via cash/credit/transfer → record as a refund (no automatic reversal; handled offline).
- All `transaction_item_staff` records become void (no commission earned).
- All `transaction_consult` records become void (no DF earned).

### DB Changes on Void

```sql
-- 1. Update transaction status
UPDATE transactions
SET status = 'voided', voided_at = NOW(), voided_by = <user_id>
WHERE id = <tx_id>;

-- 2. If wallet was used: return deposit amounts
UPDATE deposit_wallets
SET balance = balance + <total_payment_deposit>
WHERE member_id = <member_id>;

-- 3. Insert wallet reversal log
INSERT INTO deposit_transactions (member_id, amount, type, ref_transaction_id, note)
VALUES (<member_id>, <total_payment_deposit>, 'void_refund', <tx_id>, 'Void TX ' || <contract_no>);
```

### Columns to add to `transactions`
```sql
ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS voided_by UUID REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS voided_reason TEXT;
```

### UI Entry Points
- **Backoffice > Transaction detail** page → "Void" button (only visible when status = `confirmed` AND `created_at` within 24 h).
- Confirmation dialog: require reason text + supervisor PIN / role check.

---

## Convert

### Rules
- Only applies to `transaction_items` with `sku_kind = 'service'` that have **not been used** (no completed job order linked).
- The converted amount = `net_amount` of the unused service item(s) — i.e., what the customer actually paid (after discount, proportional).
- Converted value is added to the member's **deposit wallet** as a new credit entry.
- Transaction `status` → `converted` only when **all** service items are converted. Partial conversion keeps status `confirmed`.

### Conversion Calculation

```
converted_amount = SUM(net_amount) of selected unused service items
```

No additional discount or fee applies — the customer receives exactly what they paid.

### DB Changes on Convert

```sql
-- 1. Mark each converted item
UPDATE transaction_items
SET is_converted = TRUE, converted_at = NOW(), converted_by = <user_id>
WHERE id IN (<item_ids>);

-- 2. Add wallet credit
UPDATE deposit_wallets
SET balance = balance + <converted_amount>
WHERE member_id = <member_id>;

-- 3. Log wallet credit
INSERT INTO deposit_transactions (member_id, amount, type, ref_transaction_id, note)
VALUES (<member_id>, <converted_amount>, 'convert', <tx_id>, 'Convert from ' || <contract_no>);

-- 4. Update transaction status if all service items converted
UPDATE transactions
SET status = 'converted'
WHERE id = <tx_id>
  AND NOT EXISTS (
    SELECT 1 FROM transaction_items
    WHERE transaction_id = <tx_id>
      AND sku_kind = 'service'
      AND (is_converted IS NULL OR is_converted = FALSE)
  );
```

### Columns to add to `transaction_items`
```sql
ALTER TABLE transaction_items
  ADD COLUMN IF NOT EXISTS is_converted BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS converted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS converted_by UUID REFERENCES users(id);
```

### UI Entry Points
- **Backoffice > Transaction detail** → service item rows show "Convert" checkbox when unused.
- User selects items → sees preview of wallet credit amount → confirms.

---

## Commission Impact

| Scenario | Doctor DF | Sales commission | Agency commission |
|----------|-----------|-----------------|-------------------|
| Void | 0 — forfeit | 0 — forfeit | 0 — forfeit |
| Convert | 0 — no treatment done | Depends on policy (configurable) | 0 — no referral realized |

Commission recalculation on Void/Convert is out of scope for MVP — commission rows remain in DB but are flagged via the parent transaction status.

---

## Out of Scope (MVP)

- Partial void (void specific items only) — full transaction void only.
- Convert for `sku_kind = 'product'` or `'deposit'`.
- Automatic cash/credit refund processing — handled offline.
- Convert for bundle items — treat each bundle sub-item individually once job-order tracking is in place.

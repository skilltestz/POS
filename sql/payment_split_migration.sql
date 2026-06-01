-- Per-item cash/deposit payment split.
-- Computed at POS save time (pending_approval). Stored on each transaction_items row.
-- (item_discount + net_amount already exist; POS now populates them at save instead of approval.)
--
--   payment_cash    : net_amount * cashRatio   (cashRatio = round6(cashTotal / total), cashTotal = cash+credit+transfer)
--   payment_deposit : net_amount - payment_cash (wallet portion; remainder absorbed here)
--
-- Payment Total per line = payment_cash + payment_deposit (derive at query time; not stored).
-- Comp whole bill: item_discount/net_amount still stored, but payment_cash/payment_deposit = 0.
-- All amounts kept at 4 decimal places.
-- Run this in the Supabase SQL Editor.

ALTER TABLE public.transaction_items
  ADD COLUMN IF NOT EXISTS payment_cash numeric,
  ADD COLUMN IF NOT EXISTS payment_deposit numeric;

COMMENT ON COLUMN public.transaction_items.payment_cash
  IS 'Cash/credit/transfer portion: net_amount * round6(cashTotal/total). 0 for fully-complimentary bills.';
COMMENT ON COLUMN public.transaction_items.payment_deposit
  IS 'Wallet portion: net_amount - payment_cash. 0 for fully-complimentary bills.';

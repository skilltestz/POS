-- Adds optional fixed-amount split to transaction_item_staff.
-- When share_amount is NOT NULL, the seller's performance for that item line is
-- the fixed baht value instead of (item performance * share_pct).
-- Backward compatible: existing rows keep share_amount = NULL and fall back to share_pct.
-- Run this in the Supabase SQL Editor.

ALTER TABLE public.transaction_item_staff
  ADD COLUMN IF NOT EXISTS share_amount numeric;

COMMENT ON COLUMN public.transaction_item_staff.share_amount
  IS 'Optional fixed baht amount for this seller on this item line. Overrides share_pct when set.';

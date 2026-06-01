-- Atomic sequence counter — replaces client-side read-MAX pattern.
-- Eliminates race conditions when 20-50 users generate numbers concurrently.
--
-- next_sequence(p_key): atomic upsert — guaranteed by PostgreSQL to be
-- a single serialized operation even under maximum concurrency.
-- No explicit locks needed.
--
-- Keys used in production:
--   TX{branch}{YY}{MM}{DD}           → transaction_no  (per day, per branch)
--   CC{branch}{YYYY}{MM}             → contract_no CC  (per month, per branch)
--   CP{branch}{YYYY}{MM}             → contract_no CP  (per month, per branch)
--   OPD-{member_code}-{YYYYMMDD}-    → opd_id          (per day, per member)
--
-- Run this in the Supabase SQL Editor (already applied via MCP).

CREATE TABLE IF NOT EXISTS public.sequences (
  key      text   PRIMARY KEY,
  last_val bigint NOT NULL DEFAULT 0
);

ALTER TABLE public.sequences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_all" ON public.sequences
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.next_sequence(p_key text)
RETURNS bigint
LANGUAGE sql
SECURITY DEFINER
AS $$
  INSERT INTO public.sequences (key, last_val)
  VALUES (p_key, 1)
  ON CONFLICT (key) DO UPDATE
    SET last_val = sequences.last_val + 1
  RETURNING last_val;
$$;

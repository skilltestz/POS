-- One-time seed: populate sequences table from existing transaction/OPD data.
-- Run ONCE after sequence_migration.sql on any environment that already has data.
-- Safe to re-run: ON CONFLICT + GREATEST ensures no value is lowered.

INSERT INTO public.sequences (key, last_val)
SELECT
  LEFT(transaction_no, LENGTH(transaction_no) - 5) AS key,
  MAX(CAST(RIGHT(transaction_no, 5) AS integer)) AS last_val
FROM public.transactions
WHERE transaction_no IS NOT NULL
  AND RIGHT(transaction_no, 5) ~ '^[0-9]{5}$'
GROUP BY 1
ON CONFLICT (key) DO UPDATE
  SET last_val = GREATEST(sequences.last_val, EXCLUDED.last_val);

INSERT INTO public.sequences (key, last_val)
SELECT
  LEFT(contract_no, LENGTH(contract_no) - 5) AS key,
  MAX(CAST(RIGHT(contract_no, 5) AS integer)) AS last_val
FROM public.transactions
WHERE contract_no IS NOT NULL
  AND RIGHT(contract_no, 5) ~ '^[0-9]{5}$'
GROUP BY 1
ON CONFLICT (key) DO UPDATE
  SET last_val = GREATEST(sequences.last_val, EXCLUDED.last_val);

INSERT INTO public.sequences (key, last_val)
SELECT
  LEFT(opd_id, LENGTH(opd_id) - 3) AS key,
  MAX(CAST(RIGHT(opd_id, 3) AS integer)) AS last_val
FROM public.opd_visits
WHERE opd_id IS NOT NULL
  AND RIGHT(opd_id, 3) ~ '^[0-9]{3}$'
GROUP BY 1
ON CONFLICT (key) DO UPDATE
  SET last_val = GREATEST(sequences.last_val, EXCLUDED.last_val);

-- Renumber all existing retail_sales per (organization_id, local Asia/Colombo date) starting from INV-YYMMDD-001
-- and sync business_daily_sequences so every day starts fresh at 001.

WITH ranked AS (
  SELECT
    id,
    organization_id,
    (created_at AT TIME ZONE 'Asia/Colombo')::date AS local_date,
    row_number() OVER (
      PARTITION BY organization_id, (created_at AT TIME ZONE 'Asia/Colombo')::date
      ORDER BY created_at ASC, id ASC
    ) AS seq
  FROM public.retail_sales
)
UPDATE public.retail_sales s
SET receipt_number = 'INV-' || to_char(r.local_date, 'YYMMDD') || '-' || lpad(r.seq::text, 3, '0')
FROM ranked r
WHERE s.id = r.id;

INSERT INTO public.business_daily_sequences (organization_id, sequence_date, last_number, updated_at)
SELECT
  organization_id,
  (created_at AT TIME ZONE 'Asia/Colombo')::date AS sequence_date,
  COUNT(*)::integer AS last_number,
  now()
FROM public.retail_sales
GROUP BY organization_id, (created_at AT TIME ZONE 'Asia/Colombo')::date
ON CONFLICT (organization_id, sequence_date)
DO UPDATE SET
  last_number = EXCLUDED.last_number,
  updated_at = now();

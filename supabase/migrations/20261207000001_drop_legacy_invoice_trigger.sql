-- Drop legacy manual BEFORE INSERT trigger on retail_sales that overwrote INV-YYMMDD-XXX with all-time counts.
-- Leaves ALL existing retail_sales rows (previous days and today) 100% untouched.

DROP TRIGGER IF EXISTS trg_assign_tenant_invoice_number ON public.retail_sales;
DROP FUNCTION IF EXISTS public.assign_tenant_invoice_number();

-- Sync today's business_daily_sequences up to the highest sequence suffix already issued today
-- so remaining sales today never collide with existing receipt_number rows,
-- while tomorrow's new sequence_date automatically starts fresh at 001.
INSERT INTO public.business_daily_sequences (organization_id, sequence_date, last_number, updated_at)
SELECT
  s.organization_id,
  (s.created_at AT TIME ZONE 'Asia/Colombo')::date AS sequence_date,
  MAX(
    CASE
      WHEN s.receipt_number ~ '^INV-[0-9]{6}-[0-9]+$'
      THEN substring(s.receipt_number FROM '^INV-[0-9]{6}-([0-9]+)$')::integer
      ELSE 0
    END
  ) AS last_number,
  now()
FROM public.retail_sales s
WHERE (s.created_at AT TIME ZONE 'Asia/Colombo')::date >= (now() AT TIME ZONE 'Asia/Colombo')::date
GROUP BY s.organization_id, (s.created_at AT TIME ZONE 'Asia/Colombo')::date
ON CONFLICT (organization_id, sequence_date)
DO UPDATE SET
  last_number = GREATEST(public.business_daily_sequences.last_number, EXCLUDED.last_number),
  updated_at = now();

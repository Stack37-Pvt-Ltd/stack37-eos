-- Add partial payment and preferred settlement date columns to public.retail_sales for credit orders.
ALTER TABLE public.retail_sales
  ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS balance_due NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS partial_payment_method TEXT,
  ADD COLUMN IF NOT EXISTS credit_due_date TEXT;

-- Partial item refunds / returns table + refunded_amount on retail_sales
ALTER TABLE public.retail_sales
  ADD COLUMN IF NOT EXISTS refunded_amount NUMERIC(12,2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.retail_sale_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  branch_id UUID,
  original_sale_id UUID NOT NULL REFERENCES public.retail_sales(id) ON DELETE CASCADE,
  original_receipt_number TEXT NOT NULL,
  refund_amount NUMERIC(12,2) NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  reason TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_retail_sale_refunds_org_date
  ON public.retail_sale_refunds(organization_id, created_at DESC);

ALTER TABLE public.retail_sale_refunds ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.retail_sale_refunds TO service_role;

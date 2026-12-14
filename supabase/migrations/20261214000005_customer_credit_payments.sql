-- Track customer credit repayments (never allowing credit-on-credit).
CREATE TABLE IF NOT EXISTS public.customer_credit_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  sale_id UUID NOT NULL REFERENCES public.retail_sales(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'card', 'bank_transfer', 'cheque')),
  recorded_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_credit_payments_org
  ON public.customer_credit_payments (organization_id, created_at DESC);

ALTER TABLE public.customer_credit_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active org members can view credit payments" ON public.customer_credit_payments;
CREATE POLICY "Active org members can view credit payments"
  ON public.customer_credit_payments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = customer_credit_payments.organization_id
        AND m.user_id = auth.uid()
        AND m.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Active org members can insert credit payments" ON public.customer_credit_payments;
CREATE POLICY "Active org members can insert credit payments"
  ON public.customer_credit_payments
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = customer_credit_payments.organization_id
        AND m.user_id = auth.uid()
        AND m.status = 'active'
    )
  );

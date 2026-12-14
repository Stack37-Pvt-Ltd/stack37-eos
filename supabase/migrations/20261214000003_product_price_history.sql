-- Track product price changes (typo vs actual price increase/decrease) for finance & audit.
CREATE TABLE IF NOT EXISTS public.product_price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  old_selling_price NUMERIC(12, 2) NOT NULL,
  new_selling_price NUMERIC(12, 2) NOT NULL,
  old_cost_price NUMERIC(12, 2),
  new_cost_price NUMERIC(12, 2),
  reason TEXT NOT NULL CHECK (reason IN ('typo', 'price_change')),
  added_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  new_expiry_date DATE,
  changed_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_price_history_org_prod
  ON public.product_price_history (organization_id, product_id, created_at DESC);

ALTER TABLE public.product_price_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active org members can view price history" ON public.product_price_history;
CREATE POLICY "Active org members can view price history"
  ON public.product_price_history
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = product_price_history.organization_id
        AND m.user_id = auth.uid()
        AND m.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Active org members can insert price history" ON public.product_price_history;
CREATE POLICY "Active org members can insert price history"
  ON public.product_price_history
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = product_price_history.organization_id
        AND m.user_id = auth.uid()
        AND m.status = 'active'
    )
  );

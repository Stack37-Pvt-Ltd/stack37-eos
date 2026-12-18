-- Cash Drops / Paid Out (safe drops, supplier COD, petty cash) for accurate end-of-shift drawer reconciliation
CREATE TABLE IF NOT EXISTS public.cash_drops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT 'safe_drop',
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  note text,
  recorded_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cash_drops_org_created
  ON public.cash_drops (organization_id, created_at DESC);

ALTER TABLE public.cash_drops ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "org members read cash_drops" ON public.cash_drops;
CREATE POLICY "org members read cash_drops" ON public.cash_drops
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = cash_drops.organization_id
        AND om.user_id = (SELECT auth.uid())
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "org members insert cash_drops" ON public.cash_drops;
CREATE POLICY "org members insert cash_drops" ON public.cash_drops
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = cash_drops.organization_id
        AND om.user_id = (SELECT auth.uid())
        AND om.status = 'active'
    )
  );

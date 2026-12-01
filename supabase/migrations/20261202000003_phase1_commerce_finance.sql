-- Phase 1: Commerce, Credit, Period Locks & Double-Entry Finance
-- Covers: TASK-2.4.1 (Chart of Accounts), TASK-2.4.2 (Double-Entry Zero-Sum),
-- TASK-2.3.4 (Immutable Reversals & Fiscal Period Lock), TASK-2.1.2 (Customer Credit),
-- TASK-2.3.3 (Customer Deposits), TASK-3.2.1 & TASK-3.2.2 (Price Lists & Promo Coupons)

-- 1. Fiscal Period Lock on Organizations
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS fiscal_period_lock_date DATE;

-- 2. Chart of Accounts (TASK-2.4.1)
CREATE TABLE IF NOT EXISTS public.chart_of_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  account_group TEXT NOT NULL CHECK (account_group IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
  is_system_locked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

ALTER TABLE public.chart_of_accounts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'chart_of_accounts' AND policyname = 'coa_org_isolation'
  ) THEN
    CREATE POLICY coa_org_isolation ON public.chart_of_accounts
      USING (
        organization_id IN (
          SELECT organization_id FROM public.organization_memberships
          WHERE user_id = auth.uid() AND status = 'active'
        )
      );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.seed_default_chart_of_accounts(p_organization_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inserted INT := 0;
BEGIN
  INSERT INTO public.chart_of_accounts (organization_id, code, name, account_group, is_system_locked)
  VALUES
    (p_organization_id, '1010', 'Cash in Drawer', 'ASSET', true),
    (p_organization_id, '1020', 'Main Safe / Vault', 'ASSET', true),
    (p_organization_id, '1030', 'Primary Bank Account', 'ASSET', true),
    (p_organization_id, '1040', 'Card / QR / Aggregator Clearing', 'ASSET', true),
    (p_organization_id, '1100', 'Accounts Receivable', 'ASSET', true),
    (p_organization_id, '1200', 'Inventory Asset', 'ASSET', true),
    (p_organization_id, '2010', 'Accounts Payable', 'LIABILITY', true),
    (p_organization_id, '2100', 'Held Customer Deposits & Advances', 'LIABILITY', true),
    (p_organization_id, '2200', 'Tax Payable (VAT / SSCL / GST)', 'LIABILITY', true),
    (p_organization_id, '2300', 'Staff Commissions Payable', 'LIABILITY', true),
    (p_organization_id, '3010', 'Owner Capital', 'EQUITY', true),
    (p_organization_id, '3020', 'Owner Drawings', 'EQUITY', true),
    (p_organization_id, '3900', 'Retained Earnings', 'EQUITY', true),
    (p_organization_id, '4010', 'Product Sales Revenue', 'REVENUE', true),
    (p_organization_id, '4020', 'Service & Labor Revenue', 'REVENUE', true),
    (p_organization_id, '4090', 'Sales Returns & Discounts', 'REVENUE', true),
    (p_organization_id, '5010', 'Cost of Goods Sold (COGS)', 'EXPENSE', true),
    (p_organization_id, '5020', 'Inventory Spoilage & Shrinkage', 'EXPENSE', true),
    (p_organization_id, '6010', 'Rent & Utilities', 'EXPENSE', false),
    (p_organization_id, '6020', 'Salaries & Wages', 'EXPENSE', false),
    (p_organization_id, '6030', 'Card & Aggregator Commissions', 'EXPENSE', true)
  ON CONFLICT (organization_id, code) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_default_chart_of_accounts(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_default_chart_of_accounts(UUID) TO authenticated;

-- 3. Double-Entry Journal Entries & Lines (TASK-2.4.2 & TASK-2.3.4)
CREATE TABLE IF NOT EXISTS public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reference_type TEXT NOT NULL,
  reference_id TEXT,
  description TEXT NOT NULL,
  is_reversal BOOLEAN NOT NULL DEFAULT false,
  reversed_entry_id UUID REFERENCES public.journal_entries(id),
  created_by UUID NOT NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id UUID NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.chart_of_accounts(id),
  debit NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (credit >= 0)
);

ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_lines ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'journal_entries' AND policyname = 'je_org_isolation'
  ) THEN
    CREATE POLICY je_org_isolation ON public.journal_entries
      USING (
        organization_id IN (
          SELECT organization_id FROM public.organization_memberships
          WHERE user_id = auth.uid() AND status = 'active'
        )
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'journal_lines' AND policyname = 'jl_org_isolation'
  ) THEN
    CREATE POLICY jl_org_isolation ON public.journal_lines
      USING (
        journal_entry_id IN (
          SELECT id FROM public.journal_entries
          WHERE organization_id IN (
            SELECT organization_id FROM public.organization_memberships
            WHERE user_id = auth.uid() AND status = 'active'
          )
        )
      );
  END IF;
END $$;

-- Atomic Zero-Sum Journal Posting RPC (Rejects imbalance & locked fiscal periods)
CREATE OR REPLACE FUNCTION public.post_balanced_journal_entry(
  p_organization_id UUID,
  p_branch_id UUID,
  p_entry_date DATE,
  p_reference_type TEXT,
  p_reference_id TEXT,
  p_description TEXT,
  p_lines JSONB,
  p_is_reversal BOOLEAN DEFAULT false,
  p_reversed_entry_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_lock_date DATE;
  v_total_debit NUMERIC(14, 2) := 0;
  v_total_credit NUMERIC(14, 2) := 0;
  v_entry_id UUID;
  v_line JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_memberships
    WHERE organization_id = p_organization_id AND user_id = v_user_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Unauthorized organization access.';
  END IF;

  SELECT fiscal_period_lock_date INTO v_lock_date
  FROM public.organizations WHERE id = p_organization_id;

  IF v_lock_date IS NOT NULL AND p_entry_date <= v_lock_date THEN
    RAISE EXCEPTION 'Fiscal period locked through %. Cannot post entry dated %.', v_lock_date, p_entry_date;
  END IF;

  IF p_lines IS NULL OR jsonb_array_length(p_lines) < 2 THEN
    RAISE EXCEPTION 'Journal entry requires at least 2 lines.';
  END IF;

  SELECT
    COALESCE(SUM((elem->>'debit')::NUMERIC(14, 2)), 0),
    COALESCE(SUM((elem->>'credit')::NUMERIC(14, 2)), 0)
  INTO v_total_debit, v_total_credit
  FROM jsonb_array_elements(p_lines) AS elem;

  IF v_total_debit <= 0 OR v_total_debit <> v_total_credit THEN
    RAISE EXCEPTION 'Double-entry violation: Total Debits (%) must equal Total Credits (%).', v_total_debit, v_total_credit;
  END IF;

  INSERT INTO public.journal_entries (
    organization_id, branch_id, entry_date, reference_type, reference_id,
    description, is_reversal, reversed_entry_id, created_by
  ) VALUES (
    p_organization_id, p_branch_id, p_entry_date, p_reference_type, p_reference_id,
    p_description, p_is_reversal, p_reversed_entry_id, v_user_id
  )
  RETURNING id INTO v_entry_id;

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines)
  LOOP
    INSERT INTO public.journal_lines (journal_entry_id, account_id, debit, credit)
    VALUES (
      v_entry_id,
      (v_line->>'account_id')::UUID,
      COALESCE((v_line->>'debit')::NUMERIC(14, 2), 0),
      COALESCE((v_line->>'credit')::NUMERIC(14, 2), 0)
    );
  END LOOP;

  RETURN v_entry_id;
END;
$$;

REVOKE ALL ON FUNCTION public.post_balanced_journal_entry(UUID, UUID, DATE, TEXT, TEXT, TEXT, JSONB, BOOLEAN, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.post_balanced_journal_entry(UUID, UUID, DATE, TEXT, TEXT, TEXT, JSONB, BOOLEAN, UUID) TO authenticated;

-- 4. Customer Credit Guardrails (TASK-2.1.2)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'customers') THEN
    ALTER TABLE public.customers
      ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(12, 2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS payment_terms_days INT NOT NULL DEFAULT 30,
      ADD COLUMN IF NOT EXISTS credit_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS completed_orders_count INT NOT NULL DEFAULT 0;
  END IF;
END $$;

-- 5. Security Deposits, Advances & Retainers (TASK-2.3.3)
CREATE TABLE IF NOT EXISTS public.customer_deposits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'HELD' CHECK (status IN ('HELD', 'APPLIED', 'REFUNDED')),
  notes TEXT,
  created_by UUID NOT NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_deposits ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'customer_deposits' AND policyname = 'deposits_org_isolation'
  ) THEN
    CREATE POLICY deposits_org_isolation ON public.customer_deposits
      USING (
        organization_id IN (
          SELECT organization_id FROM public.organization_memberships
          WHERE user_id = auth.uid() AND status = 'active'
        )
      );
  END IF;
END $$;

-- 6. Tiered Price Lists & Promo Coupons (TASK-3.2.1 & TASK-3.2.2)
CREATE TABLE IF NOT EXISTS public.price_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tier_code TEXT NOT NULL,
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, tier_code)
);

CREATE TABLE IF NOT EXISTS public.promo_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value NUMERIC(12, 2) NOT NULL CHECK (discount_value > 0),
  min_spend NUMERIC(12, 2) NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

ALTER TABLE public.price_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promo_coupons ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'price_lists' AND policyname = 'price_lists_org_isolation'
  ) THEN
    CREATE POLICY price_lists_org_isolation ON public.price_lists
      USING (
        organization_id IN (
          SELECT organization_id FROM public.organization_memberships
          WHERE user_id = auth.uid() AND status = 'active'
        )
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'promo_coupons' AND policyname = 'promo_coupons_org_isolation'
  ) THEN
    CREATE POLICY promo_coupons_org_isolation ON public.promo_coupons
      USING (
        organization_id IN (
          SELECT organization_id FROM public.organization_memberships
          WHERE user_id = auth.uid() AND status = 'active'
        )
      );
  END IF;
END $$;

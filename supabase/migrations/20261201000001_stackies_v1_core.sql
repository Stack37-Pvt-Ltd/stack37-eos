-- Stackies v1.0 Core Production Schema & Atomic RPCs
-- Covers: Per-User Theme, Reserved Stackies Slugs, Independent VAT/SSCL & Store Toggles,
-- Branch Privacy Controls, CRM Loyalty/3-Order Credit/Vouchers, Quick PINs, and Blind Shift Close.

-- 1. Per-User Accent Theme Preference
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ui_accent_color TEXT NOT NULL DEFAULT 'blue';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'check_profile_ui_accent') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT check_profile_ui_accent
      CHECK (ui_accent_color IN ('blue', 'green', 'orange', 'purple'));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.update_user_ui_accent(p_accent TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_clean TEXT := lower(trim(COALESCE(p_accent, '')));
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;
  IF v_clean NOT IN ('blue', 'green', 'orange', 'purple') THEN
    RAISE EXCEPTION 'Invalid accent color. Must be blue, green, orange, or purple.';
  END IF;

  UPDATE public.profiles
  SET ui_accent_color = v_clean
  WHERE id = v_user_id;

  RETURN v_clean;
END;
$$;
REVOKE ALL ON FUNCTION public.update_user_ui_accent(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_user_ui_accent(TEXT) TO authenticated;

-- 2. Reserve Stackies Portal Slugs & Extend Organization Governance Controls
ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS slug_format;
ALTER TABLE public.organizations
  ADD CONSTRAINT slug_format CHECK (
    slug ~ '^[a-z0-9](-?[a-z0-9]){1,61}[a-z0-9]$'
    AND slug NOT IN ('admin', 'api', 'app', 'auth', 'billing', 'support', 'www', 'mybusiness', 'stackies', 'stackie')
  );

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS vat_registered BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sscl_registered BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tax_inclusive_pricing BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS credit_sales_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS credit_min_completed_orders INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS card_mdr_percent NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS cost_valuation_method TEXT NOT NULL DEFAULT 'WEIGHTED_AVERAGE',
  ADD COLUMN IF NOT EXISTS period_lock_date DATE,
  ADD COLUMN IF NOT EXISTS usd_fx_rate NUMERIC(12,4),
  ADD COLUMN IF NOT EXISTS main_helpline TEXT,
  ADD COLUMN IF NOT EXISTS store_workflow_toggles JSONB NOT NULL DEFAULT '{
    "live_scale": true,
    "bottle_return": true,
    "serial_warranty_prompt": true,
    "fefo_batch_tracking": true,
    "mrp_ceiling_enforced": true,
    "thermal_logo_dithering": true
  }'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'check_org_cost_valuation') THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT check_org_cost_valuation
      CHECK (cost_valuation_method IN ('WEIGHTED_AVERAGE', 'FIFO'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'check_org_credit_orders_min') THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT check_org_credit_orders_min
      CHECK (credit_min_completed_orders >= 0 AND credit_min_completed_orders <= 50);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'check_org_card_mdr_bounds') THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT check_org_card_mdr_bounds
      CHECK (card_mdr_percent >= 0 AND card_mdr_percent <= 25);
  END IF;
END $$;

-- 3. Branch Privacy & Counter Switches
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS allow_cross_branch_lookup BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS allow_price_overrides BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_staff_phones_to_team BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS allow_cross_branch_notes BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS safe_drop_limit NUMERIC(14,2) NOT NULL DEFAULT 50000.00,
  ADD COLUMN IF NOT EXISTS safe_drop_hard_block BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS idle_lock_minutes INTEGER NOT NULL DEFAULT 5;

CREATE OR REPLACE FUNCTION public.update_stackies_org_settings(
  p_organization_id UUID,
  p_vat_registered BOOLEAN,
  p_sscl_registered BOOLEAN,
  p_tax_inclusive_pricing BOOLEAN,
  p_credit_sales_enabled BOOLEAN,
  p_credit_min_completed_orders INTEGER,
  p_card_mdr_percent NUMERIC,
  p_period_lock_date DATE,
  p_usd_fx_rate NUMERIC,
  p_main_helpline TEXT,
  p_store_workflow_toggles JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_is_owner BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = p_organization_id
      AND user_id = v_user_id
      AND status = 'active'
      AND is_owner = true
  ) INTO v_is_owner;

  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Only the active Primary Owner can update organization tax, credit, and store policies.';
  END IF;

  UPDATE public.organizations
  SET
    vat_registered = COALESCE(p_vat_registered, vat_registered),
    sscl_registered = COALESCE(p_sscl_registered, sscl_registered),
    tax_inclusive_pricing = COALESCE(p_tax_inclusive_pricing, tax_inclusive_pricing),
    credit_sales_enabled = COALESCE(p_credit_sales_enabled, credit_sales_enabled),
    credit_min_completed_orders = COALESCE(p_credit_min_completed_orders, credit_min_completed_orders),
    card_mdr_percent = COALESCE(p_card_mdr_percent, card_mdr_percent),
    period_lock_date = p_period_lock_date,
    usd_fx_rate = p_usd_fx_rate,
    main_helpline = NULLIF(trim(COALESCE(p_main_helpline, '')), ''),
    store_workflow_toggles = COALESCE(p_store_workflow_toggles, store_workflow_toggles)
  WHERE id = p_organization_id;

  INSERT INTO private.audit_logs (organization_id, user_id, action, target_table, target_id, metadata)
  VALUES (
    p_organization_id,
    v_user_id,
    'ORG_STACKIES_SETTINGS_UPDATED',
    'organizations',
    p_organization_id,
    jsonb_build_object(
      'vat_registered', p_vat_registered,
      'sscl_registered', p_sscl_registered,
      'credit_sales_enabled', p_credit_sales_enabled
    )
  );

  RETURN jsonb_build_object('updated', true);
END;
$$;
REVOKE ALL ON FUNCTION public.update_stackies_org_settings(UUID, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, INTEGER, NUMERIC, DATE, NUMERIC, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_stackies_org_settings(UUID, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, INTEGER, NUMERIC, DATE, NUMERIC, TEXT, JSONB) TO authenticated;

-- 4. Extend Customers for Loyalty, 3-Order Credit Gate & Gift Vouchers
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS first_name TEXT,
  ADD COLUMN IF NOT EXISTS last_name TEXT,
  ADD COLUMN IF NOT EXISTS loyalty_points INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS credit_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS completed_orders_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_credit_frozen BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.gift_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  initial_amount NUMERIC(14,2) NOT NULL CHECK (initial_amount > 0),
  remaining_amount NUMERIC(14,2) NOT NULL CHECK (remaining_amount >= 0),
  expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DEPLETED', 'EXPIRED', 'VOID')),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

ALTER TABLE public.gift_vouchers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gift_vouchers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.gift_vouchers TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'gift_vouchers' AND policyname = 'Members read tenant gift vouchers'
  ) THEN
    CREATE POLICY "Members read tenant gift vouchers" ON public.gift_vouchers
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.organization_members m
          WHERE m.organization_id = gift_vouchers.organization_id
            AND m.user_id = auth.uid()
            AND m.status = 'active'
        )
      );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.redeem_gift_voucher(
  p_organization_id UUID,
  p_code TEXT,
  p_amount NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_voucher public.gift_vouchers%ROWTYPE;
  v_applied NUMERIC(14,2);
  v_remaining NUMERIC(14,2);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;
  IF NOT private.has_permission(p_organization_id, 'pos_checkout') THEN
    RAISE EXCEPTION 'POS checkout permission required.';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Redemption amount must be positive.';
  END IF;

  SELECT * INTO v_voucher
  FROM public.gift_vouchers
  WHERE organization_id = p_organization_id
    AND upper(code) = upper(trim(COALESCE(p_code, '')))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Gift voucher not found.';
  END IF;
  IF v_voucher.status != 'ACTIVE' OR (v_voucher.expires_at IS NOT NULL AND v_voucher.expires_at < now()) THEN
    RAISE EXCEPTION 'Gift voucher is expired or inactive.';
  END IF;
  IF v_voucher.remaining_amount <= 0 THEN
    RAISE EXCEPTION 'Gift voucher has zero remaining balance.';
  END IF;

  v_applied := LEAST(v_voucher.remaining_amount, round(p_amount, 2));
  v_remaining := v_voucher.remaining_amount - v_applied;

  UPDATE public.gift_vouchers
  SET
    remaining_amount = v_remaining,
    status = CASE WHEN v_remaining = 0 THEN 'DEPLETED' ELSE 'ACTIVE' END
  WHERE id = v_voucher.id;

  RETURN jsonb_build_object(
    'voucherId', v_voucher.id,
    'appliedAmount', v_applied,
    'remainingAmount', v_remaining
  );
END;
$$;
REVOKE ALL ON FUNCTION public.redeem_gift_voucher(UUID, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_gift_voucher(UUID, TEXT, NUMERIC) TO authenticated;

-- 5. Staff 6-Digit Quick PIN, Lock Protection & Blind Shift Cash Count
ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS quick_pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS pin_failed_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pin_locked_until TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.pos_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  opened_by UUID NOT NULL REFERENCES auth.users(id),
  closed_by UUID REFERENCES auth.users(id),
  opening_float NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (opening_float >= 0),
  expected_cash NUMERIC(14,2),
  counted_cash NUMERIC(14,2),
  variance NUMERIC(14,2),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);

ALTER TABLE public.pos_shifts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pos_shifts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pos_shifts TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'pos_shifts' AND policyname = 'Branch members read shifts'
  ) THEN
    CREATE POLICY "Branch members read shifts" ON public.pos_shifts
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.organization_members m
          WHERE m.organization_id = pos_shifts.organization_id
            AND m.user_id = auth.uid()
            AND m.status = 'active'
        )
      );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.open_pos_shift(
  p_organization_id UUID,
  p_branch_id UUID,
  p_opening_float NUMERIC
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_shift_id UUID;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT private.has_permission(p_organization_id, 'pos_checkout') THEN
    RAISE EXCEPTION 'POS permission required to open a shift.';
  END IF;

  INSERT INTO public.pos_shifts (organization_id, branch_id, opened_by, opening_float, status)
  VALUES (p_organization_id, p_branch_id, v_user_id, COALESCE(p_opening_float, 0), 'OPEN')
  RETURNING id INTO v_shift_id;

  RETURN v_shift_id;
END;
$$;
REVOKE ALL ON FUNCTION public.open_pos_shift(UUID, UUID, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_pos_shift(UUID, UUID, NUMERIC) TO authenticated;

CREATE OR REPLACE FUNCTION public.close_pos_shift_blind(
  p_shift_id UUID,
  p_counted_cash NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_shift public.pos_shifts%ROWTYPE;
  v_cash_sales NUMERIC(14,2) := 0;
  v_expected NUMERIC(14,2);
  v_variance NUMERIC(14,2);
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF p_counted_cash IS NULL OR p_counted_cash < 0 THEN
    RAISE EXCEPTION 'Counted cash cannot be negative.';
  END IF;

  SELECT * INTO v_shift FROM public.pos_shifts WHERE id = p_shift_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Shift not found.'; END IF;
  IF v_shift.status != 'OPEN' THEN RAISE EXCEPTION 'Shift is already closed.'; END IF;
  IF NOT private.has_permission(v_shift.organization_id, 'pos_checkout') THEN
    RAISE EXCEPTION 'POS permission required to close shift.';
  END IF;

  SELECT COALESCE(SUM(st.amount), 0) INTO v_cash_sales
  FROM public.sale_tenders st
  JOIN public.sales s ON s.id = st.sale_id
  WHERE s.organization_id = v_shift.organization_id
    AND s.branch_id = v_shift.branch_id
    AND st.method = 'cash'
    AND s.created_at >= v_shift.opened_at;

  v_expected := v_shift.opening_float + v_cash_sales;
  v_variance := round(p_counted_cash, 2) - v_expected;

  UPDATE public.pos_shifts
  SET
    closed_by = v_user_id,
    expected_cash = v_expected,
    counted_cash = round(p_counted_cash, 2),
    variance = v_variance,
    status = 'CLOSED',
    closed_at = now()
  WHERE id = v_shift.id;

  RETURN jsonb_build_object(
    'shiftId', v_shift.id,
    'expectedCash', v_expected,
    'countedCash', round(p_counted_cash, 2),
    'variance', v_variance
  );
END;
$$;
REVOKE ALL ON FUNCTION public.close_pos_shift_blind(UUID, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_pos_shift_blind(UUID, NUMERIC) TO authenticated;

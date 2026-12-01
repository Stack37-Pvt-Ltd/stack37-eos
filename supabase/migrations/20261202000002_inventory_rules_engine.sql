-- Inventory Rules Engine: TASK-2.2.1, TASK-2.2.3, TASK-2.2.5, TASK-2.4.3
-- Covers: Flexible Negative Stock & Auto-Reconciliation, Multi-UOM, Continuous Matter (3 decimals),
-- Batch/Expiry/Serial Tracking, Recipe/BOM, and Immutable Stock Movement Types.

-- 1. Branch-level Negative Stock Mode (Default: Flexible / true per TASK-2.2.1)
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS allow_negative_stock BOOLEAN NOT NULL DEFAULT true;

-- 2. Product Unit Type (Discrete vs Continuous) & PLU Code
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS unit_type TEXT NOT NULL DEFAULT 'discrete',
  ADD COLUMN IF NOT EXISTS base_unit TEXT NOT NULL DEFAULT 'PCS',
  ADD COLUMN IF NOT EXISTS plu_code TEXT,
  ADD COLUMN IF NOT EXISTS track_batches BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS track_serials BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'check_product_unit_type') THEN
    ALTER TABLE public.products
      ADD CONSTRAINT check_product_unit_type
      CHECK (unit_type IN ('discrete', 'continuous'));
  END IF;
END $$;

-- 3. Multi-UOM Conversion Engine (Unified Stock Pool)
CREATE TABLE IF NOT EXISTS public.product_uom_conversions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  uom_name TEXT NOT NULL,
  conversion_factor NUMERIC(12, 3) NOT NULL CHECK (conversion_factor > 0),
  barcode TEXT,
  selling_price NUMERIC(12, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, uom_name)
);

ALTER TABLE public.product_uom_conversions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'product_uom_conversions' AND policyname = 'uom_org_isolation'
  ) THEN
    CREATE POLICY uom_org_isolation ON public.product_uom_conversions
      USING (
        organization_id IN (
          SELECT organization_id FROM public.organization_memberships
          WHERE user_id = auth.uid() AND status = 'active'
        )
      );
  END IF;
END $$;

-- 4. Batch & Expiry Tracking (TASK-2.2.3)
CREATE TABLE IF NOT EXISTS public.inventory_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_number TEXT NOT NULL,
  expiry_date DATE,
  quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  cost_price NUMERIC(12, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (branch_id, product_id, batch_number)
);

ALTER TABLE public.inventory_batches ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'inventory_batches' AND policyname = 'batches_org_isolation'
  ) THEN
    CREATE POLICY batches_org_isolation ON public.inventory_batches
      USING (
        organization_id IN (
          SELECT organization_id FROM public.organization_memberships
          WHERE user_id = auth.uid() AND status = 'active'
        )
      );
  END IF;
END $$;

-- 5. Serialized Assets / IMEI Tracking (TASK-2.2.3)
CREATE TABLE IF NOT EXISTS public.serialized_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  serial_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_stock' CHECK (status IN ('in_stock', 'sold', 'returned', 'damaged')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, serial_number)
);

ALTER TABLE public.serialized_assets ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'serialized_assets' AND policyname = 'serials_org_isolation'
  ) THEN
    CREATE POLICY serials_org_isolation ON public.serialized_assets
      USING (
        organization_id IN (
          SELECT organization_id FROM public.organization_memberships
          WHERE user_id = auth.uid() AND status = 'active'
        )
      );
  END IF;
END $$;

-- 6. Recipe / Bill of Materials (BOM) (TASK-2.2.5)
CREATE TABLE IF NOT EXISTS public.product_bom_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  parent_product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  component_product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity_required NUMERIC(12, 3) NOT NULL CHECK (quantity_required > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (parent_product_id, component_product_id)
);

ALTER TABLE public.product_bom_items ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'product_bom_items' AND policyname = 'bom_org_isolation'
  ) THEN
    CREATE POLICY bom_org_isolation ON public.product_bom_items
      USING (
        organization_id IN (
          SELECT organization_id FROM public.organization_memberships
          WHERE user_id = auth.uid() AND status = 'active'
        )
      );
  END IF;
END $$;

-- 7. Atomic Negative Balance Clearing & Physical Stock Reconciliation RPC (TASK-2.2.1 & TASK-2.4.3)
CREATE OR REPLACE FUNCTION public.reconcile_physical_stock_count(
  p_organization_id UUID,
  p_branch_id UUID,
  p_product_id UUID,
  p_counted_qty NUMERIC,
  p_reason TEXT DEFAULT 'Physical Stock Count'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_current_qty NUMERIC := 0;
  v_delta NUMERIC := 0;
  v_movement_type TEXT := 'COUNT_ADJUSTMENT';
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_memberships
    WHERE organization_id = p_organization_id
      AND user_id = v_user_id
      AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Unauthorized organization access.';
  END IF;

  SELECT COALESCE(quantity_on_hand, 0)
  INTO v_current_qty
  FROM public.branch_inventory
  WHERE organization_id = p_organization_id
    AND branch_id = p_branch_id
    AND product_id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    v_current_qty := 0;
    INSERT INTO public.branch_inventory (organization_id, branch_id, product_id, quantity_on_hand)
    VALUES (p_organization_id, p_branch_id, p_product_id, p_counted_qty);
  ELSE
    UPDATE public.branch_inventory
    SET quantity_on_hand = p_counted_qty,
        updated_at = now()
    WHERE organization_id = p_organization_id
      AND branch_id = p_branch_id
      AND product_id = p_product_id;
  END IF;

  v_delta := p_counted_qty - v_current_qty;

  IF v_current_qty < 0 THEN
    v_movement_type := 'NEGATIVE_RECONCILIATION';
  END IF;

  INSERT INTO public.inventory_movements (
    organization_id,
    branch_id,
    product_id,
    movement_type,
    quantity_delta,
    notes,
    created_by
  ) VALUES (
    p_organization_id,
    p_branch_id,
    p_product_id,
    v_movement_type,
    v_delta,
    COALESCE(NULLIF(trim(p_reason), ''), 'Physical Stock Count'),
    v_user_id
  );

  RETURN jsonb_build_object(
    'previous_qty', v_current_qty,
    'counted_qty', p_counted_qty,
    'delta', v_delta,
    'movement_type', v_movement_type
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reconcile_physical_stock_count(UUID, UUID, UUID, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reconcile_physical_stock_count(UUID, UUID, UUID, NUMERIC, TEXT) TO authenticated;

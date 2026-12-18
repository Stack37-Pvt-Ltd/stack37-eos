-- Staff & internal stock expenses (valued at cost_price, deducted from inventory without inflating sales)
CREATE TABLE IF NOT EXISTS public.internal_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'staff_tea_meals',
  staff_name text,
  note text,
  total_cost numeric(12,2) NOT NULL DEFAULT 0,
  recorded_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.internal_expense_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES public.internal_expenses(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name text NOT NULL,
  sku text,
  quantity numeric(12,3) NOT NULL,
  unit_cost numeric(12,2) NOT NULL DEFAULT 0,
  line_cost numeric(12,2) NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_internal_expenses_org_created
  ON public.internal_expenses (organization_id, created_at DESC);

ALTER TABLE public.internal_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_expense_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "org members read internal_expenses" ON public.internal_expenses;
CREATE POLICY "org members read internal_expenses" ON public.internal_expenses
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = internal_expenses.organization_id
        AND om.user_id = (SELECT auth.uid())
        AND om.status = 'active'
    )
  );

DROP POLICY IF EXISTS "org members read internal_expense_items" ON public.internal_expense_items;
CREATE POLICY "org members read internal_expense_items" ON public.internal_expense_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = internal_expense_items.organization_id
        AND om.user_id = (SELECT auth.uid())
        AND om.status = 'active'
    )
  );

CREATE OR REPLACE FUNCTION public.record_internal_expense(
  p_organization_id uuid,
  p_branch_id uuid,
  p_category text DEFAULT 'staff_tea_meals',
  p_staff_name text DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_expense_id uuid;
  v_item jsonb;
  v_product record;
  v_qty numeric;
  v_unit_cost numeric;
  v_line_cost numeric;
  v_total_cost numeric := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = p_organization_id
      AND user_id = v_user_id
      AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Unauthorized organization member.';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one item is required.';
  END IF;

  INSERT INTO public.internal_expenses (
    organization_id, branch_id, category, staff_name, note, total_cost, recorded_by
  )
  VALUES (
    p_organization_id,
    p_branch_id,
    COALESCE(NULLIF(trim(p_category), ''), 'staff_tea_meals'),
    NULLIF(trim(COALESCE(p_staff_name, '')), ''),
    NULLIF(trim(COALESCE(p_note, '')), ''),
    0,
    v_user_id
  )
  RETURNING id INTO v_expense_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::numeric, 0);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity must be greater than zero.';
    END IF;

    SELECT id, name, sku, COALESCE(cost_price, 0) AS cost_price
    INTO v_product
    FROM public.products
    WHERE id = (v_item->>'product_id')::uuid
      AND organization_id = p_organization_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found.';
    END IF;

    v_unit_cost := ROUND(COALESCE(v_product.cost_price, 0)::numeric, 2);
    v_line_cost := ROUND((v_unit_cost * v_qty)::numeric, 2);
    v_total_cost := v_total_cost + v_line_cost;

    INSERT INTO public.internal_expense_items (
      expense_id, organization_id, product_id, product_name, sku, quantity, unit_cost, line_cost
    )
    VALUES (
      v_expense_id, p_organization_id, v_product.id, v_product.name, v_product.sku, v_qty, v_unit_cost, v_line_cost
    );

    INSERT INTO public.inventory_balances (organization_id, branch_id, product_id, quantity, updated_at)
    VALUES (p_organization_id, p_branch_id, v_product.id, -v_qty, now())
    ON CONFLICT (organization_id, branch_id, product_id)
    DO UPDATE SET
      quantity = public.inventory_balances.quantity - v_qty,
      updated_at = now();
  END LOOP;

  UPDATE public.internal_expenses
  SET total_cost = ROUND(v_total_cost::numeric, 2)
  WHERE id = v_expense_id;

  RETURN jsonb_build_object(
    'expense_id', v_expense_id,
    'total_cost', ROUND(v_total_cost::numeric, 2)
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_internal_expense(uuid, uuid, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_internal_expense(uuid, uuid, text, text, text, jsonb) TO authenticated, service_role;

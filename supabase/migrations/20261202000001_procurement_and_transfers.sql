-- Main Feature #1: Suppliers, Purchase Orders (PO -> GRN), and Inter-Branch Stock Transfers
-- Strictly tenant-isolated via RLS and atomic SECURITY DEFINER RPCs.

CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  contact_name TEXT,
  phone TEXT,
  email TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PENDING_DELETE', 'ARCHIVED')),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.suppliers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.suppliers TO authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'suppliers' AND policyname = 'Members read tenant suppliers') THEN
    CREATE POLICY "Members read tenant suppliers" ON public.suppliers FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = suppliers.organization_id AND m.user_id = auth.uid() AND m.status = 'active'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id),
  po_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ORDERED' CHECK (status IN ('DRAFT', 'ORDERED', 'PARTIAL_RECEIVED', 'RECEIVED', 'CANCELLED')),
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  note TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, po_number)
);

ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.purchase_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.purchase_orders TO authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'purchase_orders' AND policyname = 'Members read tenant purchase orders') THEN
    CREATE POLICY "Members read tenant purchase orders" ON public.purchase_orders FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = purchase_orders.organization_id AND m.user_id = auth.uid() AND m.status = 'active'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.purchase_order_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  ordered_qty NUMERIC(14,3) NOT NULL CHECK (ordered_qty > 0),
  received_qty NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0)
);

ALTER TABLE public.purchase_order_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.purchase_order_lines FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.purchase_order_lines TO authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'purchase_order_lines' AND policyname = 'Members read tenant PO lines') THEN
    CREATE POLICY "Members read tenant PO lines" ON public.purchase_order_lines FOR SELECT TO authenticated
    USING (EXISTS (
      SELECT 1 FROM public.purchase_orders po
      JOIN public.organization_members m ON m.organization_id = po.organization_id
      WHERE po.id = purchase_order_lines.purchase_order_id AND m.user_id = auth.uid() AND m.status = 'active'
    ));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.goods_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  purchase_order_id UUID NOT NULL REFERENCES public.purchase_orders(id),
  grn_number TEXT NOT NULL,
  received_by UUID NOT NULL REFERENCES auth.users(id),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, grn_number)
);

ALTER TABLE public.goods_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.goods_receipts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.goods_receipts TO authenticated;

CREATE TABLE IF NOT EXISTS public.stock_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  from_branch_id UUID NOT NULL REFERENCES public.branches(id),
  to_branch_id UUID NOT NULL REFERENCES public.branches(id),
  transfer_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('IN_TRANSIT', 'COMPLETED', 'CANCELLED')),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_branch_id != to_branch_id),
  UNIQUE (organization_id, transfer_number)
);

ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stock_transfers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.stock_transfers TO authenticated;

-- Atomic RPC: Upsert Supplier
CREATE OR REPLACE FUNCTION public.upsert_supplier(
  p_organization_id UUID,
  p_supplier_id UUID,
  p_name TEXT,
  p_phone TEXT,
  p_email TEXT
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_id UUID;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT private.has_permission(p_organization_id, 'inventory_edit') THEN
    RAISE EXCEPTION 'Inventory management permission required.';
  END IF;

  IF p_supplier_id IS NOT NULL THEN
    UPDATE public.suppliers
    SET name = trim(p_name), phone = NULLIF(trim(COALESCE(p_phone, '')), ''), email = NULLIF(trim(COALESCE(p_email, '')), '')
    WHERE id = p_supplier_id AND organization_id = p_organization_id
    RETURNING id INTO v_id;
  ELSE
    INSERT INTO public.suppliers (organization_id, name, phone, email, created_by)
    VALUES (p_organization_id, trim(p_name), NULLIF(trim(COALESCE(p_phone, '')), ''), NULLIF(trim(COALESCE(p_email, '')), ''), v_user_id)
    RETURNING id INTO v_id;
  END IF;

  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.upsert_supplier(UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_supplier(UUID, UUID, TEXT, TEXT, TEXT) TO authenticated;

-- Atomic RPC: Create Purchase Order
CREATE OR REPLACE FUNCTION public.create_purchase_order(
  p_organization_id UUID,
  p_branch_id UUID,
  p_supplier_id UUID,
  p_note TEXT,
  p_lines JSONB
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_po_id UUID;
  v_po_num TEXT := 'PO-' || to_char(now(), 'YYMMDD-HH24MISS');
  v_line JSONB;
  v_total NUMERIC(14,2) := 0;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT private.has_permission(p_organization_id, 'inventory_edit') THEN
    RAISE EXCEPTION 'Inventory permission required to create purchase orders.';
  END IF;

  INSERT INTO public.purchase_orders (organization_id, branch_id, supplier_id, po_number, status, note, created_by)
  VALUES (p_organization_id, p_branch_id, p_supplier_id, v_po_num, 'ORDERED', p_note, v_user_id)
  RETURNING id INTO v_po_id;

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines)
  LOOP
    INSERT INTO public.purchase_order_lines (purchase_order_id, product_id, ordered_qty, unit_cost)
    VALUES (
      v_po_id,
      (v_line->>'productId')::UUID,
      (v_line->>'quantity')::NUMERIC,
      (v_line->>'unitCost')::NUMERIC
    );
    v_total := v_total + ((v_line->>'quantity')::NUMERIC * (v_line->>'unitCost')::NUMERIC);
  END LOOP;

  UPDATE public.purchase_orders SET total_amount = round(v_total, 2) WHERE id = v_po_id;

  RETURN jsonb_build_object('purchaseOrderId', v_po_id, 'poNumber', v_po_num, 'totalAmount', round(v_total, 2));
END;
$$;
REVOKE ALL ON FUNCTION public.create_purchase_order(UUID, UUID, UUID, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_purchase_order(UUID, UUID, UUID, TEXT, JSONB) TO authenticated;

-- Atomic RPC: Receive Goods (GRN) and Update Branch Inventory
CREATE OR REPLACE FUNCTION public.receive_purchase_order_grn(
  p_organization_id UUID,
  p_purchase_order_id UUID
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_po public.purchase_orders%ROWTYPE;
  v_grn_num TEXT := 'GRN-' || to_char(now(), 'YYMMDD-HH24MISS');
  v_line RECORD;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT private.has_permission(p_organization_id, 'inventory_edit') THEN
    RAISE EXCEPTION 'Inventory permission required to receive goods.';
  END IF;

  SELECT * INTO v_po FROM public.purchase_orders WHERE id = p_purchase_order_id AND organization_id = p_organization_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order not found.'; END IF;
  IF v_po.status = 'RECEIVED' THEN RAISE EXCEPTION 'Purchase order is already received.'; END IF;

  INSERT INTO public.goods_receipts (organization_id, branch_id, purchase_order_id, grn_number, received_by)
  VALUES (p_organization_id, v_po.branch_id, v_po.id, v_grn_num, v_user_id);

  FOR v_line IN SELECT * FROM public.purchase_order_lines WHERE purchase_order_id = v_po.id
  LOOP
    INSERT INTO public.inventory_balances (organization_id, branch_id, product_id, quantity)
    VALUES (p_organization_id, v_po.branch_id, v_line.product_id, v_line.ordered_qty)
    ON CONFLICT (organization_id, branch_id, product_id)
    DO UPDATE SET quantity = public.inventory_balances.quantity + EXCLUDED.quantity;

    UPDATE public.purchase_order_lines SET received_qty = ordered_qty WHERE id = v_line.id;
  END LOOP;

  UPDATE public.purchase_orders SET status = 'RECEIVED' WHERE id = v_po.id;

  RETURN jsonb_build_object('grnNumber', v_grn_num, 'purchaseOrderId', v_po.id, 'status', 'RECEIVED');
END;
$$;
REVOKE ALL ON FUNCTION public.receive_purchase_order_grn(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.receive_purchase_order_grn(UUID, UUID) TO authenticated;

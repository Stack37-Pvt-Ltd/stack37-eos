-- Multi-tenant atomic daily invoice sequence (INV-YYMMDD-001)
-- Replaces legacy global UKS-YYYYMMDD-0000059 sequence with per-organization, per-day atomic counter.

CREATE TABLE IF NOT EXISTS public.business_daily_sequences (
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    sequence_date DATE NOT NULL,
    last_number INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (organization_id, sequence_date)
);

ALTER TABLE public.business_daily_sequences ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.business_daily_sequences FROM PUBLIC, anon, authenticated;

-- Atomic, concurrency-safe daily invoice number generator scoped per organization_id and local date
CREATE OR REPLACE FUNCTION public.next_daily_invoice_number(
    p_organization_id UUID,
    p_timezone TEXT DEFAULT 'Asia/Colombo'
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_local_date DATE;
    v_seq INTEGER;
BEGIN
    IF p_organization_id IS NULL THEN
        RAISE EXCEPTION 'organization_id is required to generate an invoice number.';
    END IF;

    v_local_date := (now() AT TIME ZONE COALESCE(NULLIF(trim(p_timezone), ''), 'Asia/Colombo'))::DATE;

    INSERT INTO public.business_daily_sequences (organization_id, sequence_date, last_number, updated_at)
    VALUES (p_organization_id, v_local_date, 1, now())
    ON CONFLICT (organization_id, sequence_date)
    DO UPDATE SET
        last_number = public.business_daily_sequences.last_number + 1,
        updated_at = now()
    RETURNING last_number INTO v_seq;

    RETURN 'INV-' || to_char(v_local_date, 'YYMMDD') || '-' || lpad(v_seq::TEXT, 3, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.next_daily_invoice_number(UUID, TEXT) FROM PUBLIC, anon, authenticated;

-- Update complete_retail_sale to use per-tenant atomic daily INV-YYMMDD-XXX sequence
CREATE OR REPLACE FUNCTION public.complete_retail_sale(
  p_organization_id UUID,
  p_branch_id UUID,
  p_idempotency_key TEXT,
  p_lines JSONB,
  p_tenders JSONB,
  p_discount_percent NUMERIC DEFAULT 0,
  p_customer JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_allow_negative BOOLEAN := false;
  v_existing JSONB;
  v_signature TEXT;
  v_sale_id UUID;
  v_receipt TEXT;
  v_created_at TIMESTAMPTZ;
  v_subtotal NUMERIC(14,2) := 0;
  v_discount_percent NUMERIC(5,2) := round(COALESCE(p_discount_percent, 0), 2);
  v_discount_amount NUMERIC(14,2) := 0;
  v_total NUMERIC(14,2) := 0;
  v_tender_total NUMERIC(14,2) := 0;
  v_payment_method TEXT;
  v_line JSONB;
  v_product_id UUID;
  v_qty NUMERIC(14,3);
  v_product_name TEXT;
  v_sku TEXT;
  v_unit_price NUMERIC(14,2);
  v_available NUMERIC(14,3);
  v_max_discount NUMERIC(5,2);
  v_uber_rate NUMERIC(5,2) := 0;
  v_pickme_rate NUMERIC(5,2) := 0;
  v_customer_id UUID := NULL;
  v_customer_name TEXT := NULL;
  v_customer_phone TEXT := NULL;
  v_item_count INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = p_organization_id AND m.user_id = v_user_id AND m.status = 'active') THEN
    RAISE EXCEPTION 'Only active organization members may complete retail sales.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches b WHERE b.organization_id = p_organization_id AND b.id = p_branch_id) THEN
    RAISE EXCEPTION 'Branch does not belong to this organization.';
  END IF;
  IF trim(COALESCE(p_idempotency_key, '')) = '' THEN RAISE EXCEPTION 'Idempotency key is required.'; END IF;
  IF jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN RAISE EXCEPTION 'At least one sale line is required.'; END IF;
  IF jsonb_typeof(p_tenders) <> 'array' OR jsonb_array_length(p_tenders) = 0 THEN RAISE EXCEPTION 'At least one payment tender is required.'; END IF;

  SELECT COALESCE(allow_negative_stock_billing, false) INTO v_allow_negative
  FROM public.organizations WHERE id = p_organization_id;

  IF p_customer IS NOT NULL AND jsonb_typeof(p_customer) = 'object' THEN
    v_customer_name := NULLIF(trim(COALESCE(p_customer->>'name', '')), '');
    v_customer_phone := NULLIF(trim(COALESCE(p_customer->>'phone', '')), '');
    IF v_customer_phone IS NOT NULL AND v_customer_name IS NULL THEN
      SELECT c.name INTO v_customer_name FROM public.customers c WHERE c.organization_id = p_organization_id AND c.phone = v_customer_phone LIMIT 1;
      IF v_customer_name IS NULL THEN RAISE EXCEPTION 'Customer name is required when registering a new phone number.'; END IF;
    END IF;
  END IF;

  v_signature := md5(jsonb_build_object('branch_id', p_branch_id, 'lines', p_lines, 'tenders', p_tenders, 'discount_percent', v_discount_percent, 'customer', COALESCE(p_customer, 'null'::jsonb))::TEXT);

  SELECT jsonb_build_object(
    'saleId', s.id, 'receiptNumber', s.receipt_number, 'subtotal', s.subtotal,
    'discountPercent', s.discount_percent, 'discountAmount', s.discount_amount,
    'total', s.total, 'paymentMethod', s.payment_method, 'createdAt', s.created_at,
    'customer', CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone) END,
    'lines', COALESCE((SELECT jsonb_agg(jsonb_build_object('productId', i.product_id, 'name', i.product_name, 'sku', i.sku, 'quantity', i.quantity, 'unitPrice', i.unit_price, 'lineTotal', i.line_total)) FROM public.retail_sale_items i WHERE i.sale_id = s.id), '[]'::jsonb),
    'tenders', COALESCE((SELECT jsonb_agg(jsonb_build_object('method', t.payment_method, 'amount', t.amount)) FROM public.retail_sale_tenders t WHERE t.sale_id = s.id), '[]'::jsonb),
    'providerSettlements', COALESCE((SELECT jsonb_agg(jsonb_build_object('provider', ps.provider, 'commissionRate', ps.commission_rate, 'grossAmount', ps.gross_amount, 'commissionAmount', ps.commission_amount, 'netSettlement', ps.net_settlement)) FROM public.retail_sale_provider_settlements ps WHERE ps.sale_id = s.id), '[]'::jsonb)
  ) INTO v_existing
  FROM public.retail_sales s
  LEFT JOIN public.customers c ON c.id = s.customer_id
  WHERE s.organization_id = p_organization_id AND s.idempotency_key = p_idempotency_key;

  IF v_existing IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.retail_sales s WHERE s.organization_id = p_organization_id AND s.idempotency_key = p_idempotency_key AND s.request_signature = v_signature) THEN
      RAISE EXCEPTION 'Idempotency key already used for a different sale payload.';
    END IF;
    RETURN v_existing;
  END IF;

  SELECT max_cashier_discount_percent, uber_commission_rate, pickme_commission_rate
  INTO v_max_discount, v_uber_rate, v_pickme_rate
  FROM public.retail_settings WHERE organization_id = p_organization_id;
  v_max_discount := COALESCE(v_max_discount, 100);
  v_uber_rate := COALESCE(v_uber_rate, 0);
  v_pickme_rate := COALESCE(v_pickme_rate, 0);

  IF v_discount_percent < 0 OR v_discount_percent > v_max_discount THEN
    RAISE EXCEPTION 'Discount exceeds the allowed limit of % percent.', v_max_discount;
  END IF;

  FOR v_line IN
    SELECT jsonb_build_object('product_id', (x.value->>'product_id')::UUID, 'quantity', sum((x.value->>'quantity')::NUMERIC))
    FROM jsonb_array_elements(p_lines) x(value)
    GROUP BY (x.value->>'product_id')::UUID
    ORDER BY (x.value->>'product_id')::UUID
  LOOP
    v_product_id := (v_line->>'product_id')::UUID;
    v_qty := (v_line->>'quantity')::NUMERIC;
    IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'Sale quantities must be positive.'; END IF;
    SELECT p.name, p.sku, p.selling_price INTO v_product_name, v_sku, v_unit_price
    FROM public.products p WHERE p.organization_id = p_organization_id AND p.id = v_product_id AND p.is_active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Product is unavailable for sale in this organization.'; END IF;
    SELECT b.quantity INTO v_available FROM public.inventory_balances b
    WHERE b.organization_id = p_organization_id AND b.branch_id = p_branch_id AND b.product_id = v_product_id FOR UPDATE;
    IF NOT v_allow_negative AND COALESCE(v_available, 0) < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for %.', v_product_name;
    END IF;
    v_subtotal := v_subtotal + round(v_unit_price * v_qty, 2);
    v_item_count := v_item_count + 1;
  END LOOP;
  v_discount_amount := round(v_subtotal * v_discount_percent / 100, 2);
  v_total := v_subtotal - v_discount_amount;
  SELECT sum((x.value->>'amount')::NUMERIC) INTO v_tender_total FROM jsonb_array_elements(p_tenders) x(value);
  IF v_tender_total <> v_total THEN RAISE EXCEPTION 'Tender amounts must exactly match the discounted sale total.'; END IF;
  SELECT CASE WHEN count(*) > 1 THEN 'mixed'
    WHEN min(x.value->>'method') = 'card' THEN 'external_card' ELSE min(x.value->>'method') END
  INTO v_payment_method FROM jsonb_array_elements(p_tenders) x(value);

  IF v_customer_name IS NOT NULL THEN
    INSERT INTO public.customers (organization_id, name, phone, created_by)
    VALUES (p_organization_id, v_customer_name, v_customer_phone, v_user_id)
    ON CONFLICT (organization_id, phone) WHERE phone IS NOT NULL
    DO UPDATE SET name = EXCLUDED.name, updated_at = now()
    RETURNING id, name INTO v_customer_id, v_customer_name;
  END IF;

  v_receipt := public.next_daily_invoice_number(p_organization_id, 'Asia/Colombo');

  INSERT INTO public.retail_sales (organization_id, branch_id, receipt_number, idempotency_key, request_signature,
    payment_method, subtotal, tax_total, total, discount_percent, discount_amount, cashier_user_id, customer_id, customer_request_signature)
  VALUES (p_organization_id, p_branch_id, v_receipt, p_idempotency_key, v_signature, v_payment_method,
    v_subtotal, 0, v_total, v_discount_percent, v_discount_amount, v_user_id, v_customer_id, v_signature)
  RETURNING id, created_at INTO v_sale_id, v_created_at;

  FOR v_line IN
    SELECT jsonb_build_object('product_id', (x.value->>'product_id')::UUID, 'quantity', sum((x.value->>'quantity')::NUMERIC))
    FROM jsonb_array_elements(p_lines) x(value)
    GROUP BY (x.value->>'product_id')::UUID ORDER BY (x.value->>'product_id')::UUID
  LOOP
    v_product_id := (v_line->>'product_id')::UUID;
    v_qty := (v_line->>'quantity')::NUMERIC;
    SELECT p.name, p.sku, p.selling_price INTO v_product_name, v_sku, v_unit_price
    FROM public.products p WHERE p.organization_id = p_organization_id AND p.id = v_product_id AND p.is_active;

    IF v_allow_negative THEN
      INSERT INTO public.inventory_balances (organization_id, branch_id, product_id, quantity)
      VALUES (p_organization_id, p_branch_id, v_product_id, -v_qty)
      ON CONFLICT (organization_id, branch_id, product_id)
      DO UPDATE SET quantity = public.inventory_balances.quantity - v_qty, updated_at = now();
    ELSE
      UPDATE public.inventory_balances SET quantity = quantity - v_qty, updated_at = now()
      WHERE organization_id = p_organization_id AND branch_id = p_branch_id AND product_id = v_product_id AND quantity >= v_qty;
      IF NOT FOUND THEN RAISE EXCEPTION 'Stock changed during checkout. Refresh the basket and try again.'; END IF;
    END IF;

    INSERT INTO public.retail_sale_items (organization_id, sale_id, product_id, product_name, sku, quantity, unit_price, line_total)
    VALUES (p_organization_id, v_sale_id, v_product_id, v_product_name, v_sku, v_qty, v_unit_price, round(v_unit_price * v_qty, 2));
    INSERT INTO public.stock_movements (organization_id, branch_id, product_id, sale_id, movement_type, quantity_delta, reason, actor_user_id)
    VALUES (p_organization_id, p_branch_id, v_product_id, v_sale_id, 'sale', -v_qty, 'Retail sale ' || v_receipt, v_user_id);
  END LOOP;

  INSERT INTO public.retail_sale_tenders (organization_id, sale_id, payment_method, amount)
  SELECT p_organization_id, v_sale_id, x.value->>'method', (x.value->>'amount')::NUMERIC
  FROM jsonb_array_elements(p_tenders) x(value);
  INSERT INTO public.retail_sale_provider_settlements (organization_id, sale_id, provider, commission_rate, gross_amount, commission_amount, net_settlement)
  SELECT p_organization_id, v_sale_id, x.value->>'method',
    CASE x.value->>'method' WHEN 'uber' THEN v_uber_rate WHEN 'pickme' THEN v_pickme_rate END,
    (x.value->>'amount')::NUMERIC,
    round((x.value->>'amount')::NUMERIC * CASE x.value->>'method' WHEN 'uber' THEN v_uber_rate WHEN 'pickme' THEN v_pickme_rate END / 100, 2),
    (x.value->>'amount')::NUMERIC - round((x.value->>'amount')::NUMERIC * CASE x.value->>'method' WHEN 'uber' THEN v_uber_rate WHEN 'pickme' THEN v_pickme_rate END / 100, 2)
  FROM jsonb_array_elements(p_tenders) x(value)
  WHERE x.value->>'method' IN ('uber', 'pickme');

  INSERT INTO public.audit_logs (organization_id, actor_user_id, action, target_type, target_id, metadata)
  VALUES (p_organization_id, v_user_id, 'retail.sale_completed', 'retail_sale', v_sale_id,
    jsonb_build_object('sale_id', v_sale_id, 'receipt_number', v_receipt, 'branch_id', p_branch_id, 'total', v_total, 'payment_method', v_payment_method));

  RETURN (
    SELECT jsonb_build_object(
      'saleId', s.id, 'receiptNumber', s.receipt_number, 'subtotal', s.subtotal,
      'discountPercent', s.discount_percent, 'discountAmount', s.discount_amount,
      'total', s.total, 'paymentMethod', s.payment_method, 'createdAt', s.created_at,
      'customer', CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone) END,
      'lines', COALESCE((SELECT jsonb_agg(jsonb_build_object('productId', i.product_id, 'name', i.product_name, 'sku', i.sku, 'quantity', i.quantity, 'unitPrice', i.unit_price, 'lineTotal', i.line_total)) FROM public.retail_sale_items i WHERE i.sale_id = s.id), '[]'::jsonb),
      'tenders', COALESCE((SELECT jsonb_agg(jsonb_build_object('method', t.payment_method, 'amount', t.amount)) FROM public.retail_sale_tenders t WHERE t.sale_id = s.id), '[]'::jsonb),
      'providerSettlements', COALESCE((SELECT jsonb_agg(jsonb_build_object('provider', ps.provider, 'commissionRate', ps.commission_rate, 'grossAmount', ps.gross_amount, 'commissionAmount', ps.commission_amount, 'netSettlement', ps.net_settlement)) FROM public.retail_sale_provider_settlements ps WHERE ps.sale_id = s.id), '[]'::jsonb)
    )
    FROM public.retail_sales s
    LEFT JOIN public.customers c ON c.id = s.customer_id
    WHERE s.id = v_sale_id
  );
END;
$$;

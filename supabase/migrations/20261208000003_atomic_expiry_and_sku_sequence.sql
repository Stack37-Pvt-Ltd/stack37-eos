-- Atomic expiry_date persistence in create_custom_product & update_custom_product,
-- sequential SKU-XXXX generation (stopping UKS-*), and converting remaining UKS-* rows in uk-super.

CREATE OR REPLACE FUNCTION public.create_custom_product(
  p_organization_id UUID,
  p_name TEXT,
  p_selling_price NUMERIC,
  p_cost_price NUMERIC DEFAULT 0,
  p_barcode TEXT DEFAULT NULL,
  p_sku TEXT DEFAULT NULL,
  p_category_name TEXT DEFAULT NULL,
  p_branch_id UUID DEFAULT NULL,
  p_initial_stock NUMERIC DEFAULT 0,
  p_expiry_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_name TEXT := trim(COALESCE(p_name, ''));
  v_barcode TEXT := NULLIF(trim(COALESCE(p_barcode, '')), '');
  v_sku TEXT := NULLIF(trim(COALESCE(p_sku, '')), '');
  v_category TEXT := NULLIF(trim(COALESCE(p_category_name, '')), '');
  v_product public.products%ROWTYPE;
  v_max_sku BIGINT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = p_organization_id
      AND m.user_id = v_user_id
      AND m.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Only active organization members may add products.';
  END IF;

  IF length(v_name) < 1 OR length(v_name) > 200 THEN
    RAISE EXCEPTION 'Product name must be between 1 and 200 characters.';
  END IF;

  IF p_selling_price < 0 OR COALESCE(p_cost_price, 0) < 0 THEN
    RAISE EXCEPTION 'Prices cannot be negative.';
  END IF;

  IF v_sku IS NULL THEN
    SELECT COALESCE(MAX((regexp_match(p.sku, '^SKU-(\d+)$'))[1]::BIGINT), 0)
    INTO v_max_sku
    FROM public.products p
    WHERE p.organization_id = p_organization_id
      AND p.sku ~ '^SKU-\d+$';
    v_sku := 'SKU-' || LPAD((v_max_sku + 1)::TEXT, 4, '0');
  END IF;

  INSERT INTO public.products (
    organization_id, name, sku, barcode, selling_price, cost_price, category_name, expiry_date, is_active, created_by
  )
  VALUES (
    p_organization_id, v_name, v_sku, v_barcode, round(p_selling_price, 2), round(COALESCE(p_cost_price, 0), 2), v_category, p_expiry_date, true, v_user_id
  )
  RETURNING * INTO v_product;

  IF p_branch_id IS NOT NULL THEN
    INSERT INTO public.inventory_balances (organization_id, branch_id, product_id, quantity)
    VALUES (p_organization_id, p_branch_id, v_product.id, COALESCE(p_initial_stock, 0))
    ON CONFLICT (organization_id, branch_id, product_id)
    DO UPDATE SET quantity = COALESCE(p_initial_stock, 0), updated_at = now();
  END IF;

  RETURN jsonb_build_object(
    'id', v_product.id,
    'name', v_product.name,
    'sku', v_product.sku,
    'barcode', v_product.barcode,
    'selling_price', v_product.selling_price,
    'cost_price', v_product.cost_price,
    'category_name', v_product.category_name,
    'expiry_date', v_product.expiry_date,
    'quantity', COALESCE(p_initial_stock, 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.update_custom_product(
  p_organization_id UUID,
  p_product_id UUID,
  p_name TEXT,
  p_selling_price NUMERIC,
  p_cost_price NUMERIC DEFAULT NULL,
  p_barcode TEXT DEFAULT NULL,
  p_sku TEXT DEFAULT NULL,
  p_category_name TEXT DEFAULT NULL,
  p_expiry_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_name TEXT := trim(COALESCE(p_name, ''));
  v_barcode TEXT := NULLIF(trim(COALESCE(p_barcode, '')), '');
  v_sku TEXT := NULLIF(trim(COALESCE(p_sku, '')), '');
  v_category TEXT := NULLIF(trim(COALESCE(p_category_name, '')), '');
  v_product public.products%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = p_organization_id
      AND m.user_id = v_user_id
      AND m.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Only active organization members may update products.';
  END IF;

  IF length(v_name) < 1 OR length(v_name) > 200 THEN
    RAISE EXCEPTION 'Product name must be between 1 and 200 characters.';
  END IF;

  UPDATE public.products p
  SET name = v_name,
      selling_price = round(p_selling_price, 2),
      cost_price = COALESCE(round(p_cost_price, 2), p.cost_price),
      barcode = COALESCE(v_barcode, p.barcode),
      sku = COALESCE(v_sku, p.sku),
      category_name = v_category,
      expiry_date = p_expiry_date,
      updated_at = now()
  WHERE p.organization_id = p_organization_id
    AND p.id = p_product_id
  RETURNING * INTO v_product;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found.';
  END IF;

  RETURN jsonb_build_object(
    'id', v_product.id,
    'name', v_product.name,
    'sku', v_product.sku,
    'barcode', v_product.barcode,
    'selling_price', v_product.selling_price,
    'cost_price', v_product.cost_price,
    'category_name', v_product.category_name,
    'expiry_date', v_product.expiry_date
  );
END;
$$;

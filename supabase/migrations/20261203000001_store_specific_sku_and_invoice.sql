-- Scope auto-generated UKS- SKU prefix strictly to UK Super; use SKU- for all other stores.
CREATE OR REPLACE FUNCTION public.create_custom_product(
    p_organization_id UUID,
    p_name TEXT,
    p_selling_price NUMERIC,
    p_cost_price NUMERIC DEFAULT 0,
    p_barcode TEXT DEFAULT NULL,
    p_sku TEXT DEFAULT NULL,
    p_category_name TEXT DEFAULT NULL,
    p_branch_id UUID DEFAULT NULL,
    p_initial_stock NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_org_slug TEXT;
    v_sku_prefix TEXT := 'SKU-';
    v_sku TEXT := p_sku;
    v_product_id UUID;
    v_clean_barcode TEXT := NULLIF(trim(p_barcode), '');
    v_result JSONB;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.organization_members om
        LEFT JOIN public.membership_roles mr ON mr.membership_id = om.id AND mr.organization_id = om.organization_id
        LEFT JOIN public.roles r ON r.id = mr.role_id AND r.organization_id = om.organization_id
        LEFT JOIN public.role_permissions rp ON rp.role_id = r.id AND rp.organization_id = om.organization_id
        WHERE om.organization_id = p_organization_id
          AND om.user_id = v_user_id
          AND om.status = 'active'
          AND (om.is_owner = TRUE OR rp.permission_id IN ('inventory_edit', 'inventory_manage'))
    ) THEN
        RAISE EXCEPTION 'Insufficient permissions to create products.';
    END IF;

    IF trim(COALESCE(p_name, '')) = '' THEN
        RAISE EXCEPTION 'Product name is required.';
    END IF;

    IF p_selling_price IS NULL OR p_selling_price < 0 THEN
        RAISE EXCEPTION 'Selling price cannot be negative.';
    END IF;

    SELECT slug INTO v_org_slug FROM public.organizations WHERE id = p_organization_id;
    IF v_org_slug = 'uk-super' THEN
        v_sku_prefix := 'UKS-';
    END IF;

    IF v_sku IS NULL OR trim(v_sku) = '' THEN
        v_sku := v_sku_prefix || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    ELSE
        v_sku := trim(v_sku);
    END IF;

    IF v_clean_barcode IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.products
        WHERE organization_id = p_organization_id AND barcode = v_clean_barcode
    ) THEN
        RAISE EXCEPTION 'Barcode % is already assigned to another product.', v_clean_barcode;
    END IF;

    INSERT INTO public.products (
        organization_id, name, sku, barcode, category_name, cost_price, selling_price, is_active
    ) VALUES (
        p_organization_id, trim(p_name), v_sku, v_clean_barcode, NULLIF(trim(p_category_name), ''), COALESCE(p_cost_price, 0), p_selling_price, true
    ) RETURNING id INTO v_product_id;

    IF p_branch_id IS NOT NULL AND COALESCE(p_initial_stock, 0) > 0 THEN
        INSERT INTO public.inventory_balances (organization_id, branch_id, product_id, quantity)
        VALUES (p_organization_id, p_branch_id, v_product_id, p_initial_stock)
        ON CONFLICT (organization_id, branch_id, product_id)
        DO UPDATE SET quantity = p_initial_stock, updated_at = now();

        INSERT INTO public.stock_movements (
            organization_id, branch_id, product_id, movement_type, quantity_delta, balance_after, reason, created_by
        ) VALUES (
            p_organization_id, p_branch_id, v_product_id, 'adjustment', p_initial_stock, p_initial_stock, 'Initial product stock', v_user_id
        );
    END IF;

    SELECT jsonb_build_object(
        'id', p.id,
        'organizationId', p.organization_id,
        'name', p.name,
        'sku', p.sku,
        'barcode', p.barcode,
        'categoryName', p.category_name,
        'costPrice', p.cost_price,
        'sellingPrice', p.selling_price,
        'isActive', p.is_active,
        'quantity', COALESCE((SELECT quantity FROM public.inventory_balances b WHERE b.organization_id = p_organization_id AND b.branch_id = p_branch_id AND b.product_id = p.id), 0)
    ) INTO v_result
    FROM public.products p
    WHERE p.id = v_product_id;

    RETURN v_result;
END;
$$;

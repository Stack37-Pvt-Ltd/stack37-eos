-- Single-query branch POS catalog loader (supports 10,000+ products without 6 parallel range() queries)
CREATE OR REPLACE FUNCTION public.get_branch_pos_catalog(
    p_organization_id UUID,
    p_branch_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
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
        RAISE EXCEPTION 'Only active organization members may view branch catalog.';
    END IF;

    RETURN COALESCE((
        SELECT jsonb_agg(
            jsonb_build_object(
                'id', p.id,
                'name', p.name,
                'sku', p.sku,
                'barcode', p.barcode,
                'selling_price', p.selling_price,
                'cost_price', p.cost_price,
                'category_name', p.category_name,
                'quantity', COALESCE(b.quantity, 0)
            )
            ORDER BY p.name
        )
        FROM public.products p
        LEFT JOIN public.inventory_balances b
          ON b.organization_id = p.organization_id
         AND b.branch_id = p_branch_id
         AND b.product_id = p.id
        WHERE p.organization_id = p_organization_id
          AND p.is_active = true
    ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_branch_pos_catalog(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_branch_pos_catalog(UUID, UUID) TO authenticated;

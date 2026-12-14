-- SECURITY DEFINER RPC to fetch a customer's previous bills for the Customer Profile modal.
CREATE OR REPLACE FUNCTION public.get_customer_bills(
  p_organization_id UUID,
  p_customer_id UUID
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
    RAISE EXCEPTION 'Only active organization members may view customer bills.';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'receipt_number', s.receipt_number,
        'total', s.total,
        'payment_method', s.payment_method,
        'status', s.status,
        'created_at', s.created_at,
        'receipt_token', s.receipt_token
      )
      ORDER BY s.created_at DESC
    )
    FROM (
      SELECT id, receipt_number, total, payment_method, status, created_at, receipt_token
      FROM public.retail_sales
      WHERE organization_id = p_organization_id
        AND customer_id = p_customer_id
        AND status IS DISTINCT FROM 'voided'
      ORDER BY created_at DESC
      LIMIT 50
    ) s
  ), '[]'::JSONB);
END;
$$;

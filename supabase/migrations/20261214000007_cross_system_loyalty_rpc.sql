-- Cross-system loyalty points summed across all Stackies partner stores by customer phone.
CREATE OR REPLACE FUNCTION public.get_cross_system_loyalty_points(
  p_organization_id UUID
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
    RAISE EXCEPTION 'Only active organization members may view loyalty points.';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_object_agg(phone, total_pts)
    FROM (
      SELECT
        TRIM(c.phone) AS phone,
        SUM(FLOOR(COALESCE(s.total, 0) / 100))::BIGINT AS total_pts
      FROM public.retail_sales s
      JOIN public.customers c ON c.id = s.customer_id
      WHERE s.status IS DISTINCT FROM 'voided'
        AND c.phone IS NOT NULL
        AND TRIM(c.phone) <> ''
        AND TRIM(c.phone) IN (
          SELECT DISTINCT TRIM(oc.phone)
          FROM public.customers oc
          WHERE oc.organization_id = p_organization_id
            AND oc.phone IS NOT NULL
            AND TRIM(oc.phone) <> ''
        )
      GROUP BY TRIM(c.phone)
    ) t
  ), '{}'::JSONB);
END;
$$;

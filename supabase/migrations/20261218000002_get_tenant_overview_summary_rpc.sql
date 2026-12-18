-- Summarize tenant overview inside Postgres (~2 KB vs ~300-500 KB)
CREATE OR REPLACE FUNCTION get_tenant_overview_summary(
  p_organization_id uuid,
  p_start_iso timestamptz,
  p_end_iso timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_sales numeric := 0;
  v_bill_count int := 0;
  v_total_cost numeric := 0;
  v_cash numeric := 0;
  v_card numeric := 0;
  v_uber numeric := 0;
  v_pickme numeric := 0;
  v_bank_transfer numeric := 0;
  v_top_products jsonb := '[]'::jsonb;
  v_low_stock_count int := 0;
  v_expiring_count int := 0;
BEGIN
  SELECT
    COALESCE(SUM(total), 0),
    COUNT(*)::int,
    COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN payment_method IN ('card', 'external_card') THEN total ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN payment_method = 'uber' THEN total ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN payment_method = 'pickme' THEN total ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN payment_method = 'bank_transfer' THEN total ELSE 0 END), 0)
  INTO
    v_total_sales, v_bill_count, v_cash, v_card, v_uber, v_pickme, v_bank_transfer
  FROM retail_sales
  WHERE organization_id = p_organization_id
    AND status <> 'voided'
    AND created_at >= p_start_iso
    AND created_at <= p_end_iso;

  SELECT COALESCE(SUM(COALESCE(rsi.quantity, 0) * COALESCE(p.cost_price, 0)), 0)
  INTO v_total_cost
  FROM retail_sale_items rsi
  JOIN retail_sales rs ON rs.id = rsi.sale_id
  LEFT JOIN products p ON p.id = rsi.product_id
  WHERE rs.organization_id = p_organization_id
    AND rs.status <> 'voided'
    AND rs.created_at >= p_start_iso
    AND rs.created_at <= p_end_iso;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_top_products
  FROM (
    SELECT
      rsi.product_name AS name,
      SUM(COALESCE(rsi.quantity, 0))::numeric AS qty,
      ROUND(SUM(COALESCE(rsi.line_total, 0))::numeric, 2) AS revenue
    FROM retail_sale_items rsi
    JOIN retail_sales rs ON rs.id = rsi.sale_id
    WHERE rs.organization_id = p_organization_id
      AND rs.status <> 'voided'
      AND rs.created_at >= p_start_iso
      AND rs.created_at <= p_end_iso
    GROUP BY rsi.product_name
    ORDER BY qty DESC
    LIMIT 5
  ) t;

  SELECT COUNT(*)::int
  INTO v_low_stock_count
  FROM products p
  LEFT JOIN inventory_balances ib ON ib.product_id = p.id
  WHERE p.organization_id = p_organization_id
    AND p.is_active = true
    AND COALESCE(ib.quantity, 0) <= 5;

  SELECT COUNT(*)::int
  INTO v_expiring_count
  FROM products
  WHERE organization_id = p_organization_id
    AND is_active = true
    AND expiry_date IS NOT NULL
    AND expiry_date <= (CURRENT_DATE + INTERVAL '30 days');

  RETURN jsonb_build_object(
    'totalSalesToday', ROUND(v_total_sales::numeric, 2),
    'billCount', v_bill_count,
    'totalCostToday', ROUND(v_total_cost::numeric, 2),
    'channelTotals', jsonb_build_object(
      'cash', ROUND(v_cash::numeric, 2),
      'card', ROUND(v_card::numeric, 2),
      'uber', ROUND(v_uber::numeric, 2),
      'pickme', ROUND(v_pickme::numeric, 2),
      'bank_transfer', ROUND(v_bank_transfer::numeric, 2)
    ),
    'topProducts', v_top_products,
    'lowStockCount', v_low_stock_count,
    'expiringCount', v_expiring_count
  );
END;
$$;

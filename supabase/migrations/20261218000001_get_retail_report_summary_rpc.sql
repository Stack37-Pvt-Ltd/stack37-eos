-- Summarize retail reports inside Postgres to minimize Supabase egress (~5 KB vs ~1-3 MB)
CREATE OR REPLACE FUNCTION get_retail_report_summary(
  p_organization_id uuid,
  p_start_iso timestamptz DEFAULT NULL,
  p_end_iso timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_sales numeric := 0;
  v_total_cost numeric := 0;
  v_order_count int := 0;
  v_total_discounts numeric := 0;
  v_voided_count int := 0;
  v_voided_amount numeric := 0;
  v_refunded_amount numeric := 0;
  v_top_customers jsonb := '[]'::jsonb;
  v_top_products jsonb := '[]'::jsonb;
  v_top_payment_methods jsonb := '[]'::jsonb;
  v_daily_payments jsonb := '[]'::jsonb;
  v_sales_by_cashier jsonb := '[]'::jsonb;
BEGIN
  -- 1. Core order totals
  SELECT
    COALESCE(SUM(CASE WHEN status NOT IN ('voided', 'cancelled') THEN total ELSE 0 END), 0),
    COUNT(*) FILTER (WHERE status NOT IN ('voided', 'cancelled')),
    COALESCE(SUM(CASE WHEN status NOT IN ('voided', 'cancelled') THEN COALESCE(discount_amount, 0) ELSE 0 END), 0),
    COUNT(*) FILTER (WHERE status IN ('voided', 'cancelled')),
    COALESCE(SUM(CASE WHEN status IN ('voided', 'cancelled') THEN total ELSE 0 END), 0),
    COALESCE(SUM(COALESCE(refunded_amount, 0)), 0)
  INTO
    v_total_sales,
    v_order_count,
    v_total_discounts,
    v_voided_count,
    v_voided_amount,
    v_refunded_amount
  FROM retail_sales
  WHERE organization_id = p_organization_id
    AND (p_start_iso IS NULL OR created_at >= p_start_iso)
    AND (p_end_iso IS NULL OR created_at <= p_end_iso);

  -- 2. Total product cost for profit
  SELECT COALESCE(SUM(COALESCE(rsi.quantity, 0) * COALESCE(p.cost_price, 0)), 0)
  INTO v_total_cost
  FROM retail_sale_items rsi
  JOIN retail_sales rs ON rs.id = rsi.sale_id
  LEFT JOIN products p ON p.id = rsi.product_id
  WHERE rs.organization_id = p_organization_id
    AND rs.status NOT IN ('voided', 'cancelled')
    AND (p_start_iso IS NULL OR rs.created_at >= p_start_iso)
    AND (p_end_iso IS NULL OR rs.created_at <= p_end_iso);

  -- 3. Top Customers
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_top_customers
  FROM (
    SELECT
      COALESCE(c.name, 'Walk-in') AS name,
      c.phone AS phone,
      ROUND(SUM(rs.total)::numeric, 2) AS total,
      COUNT(*)::int AS orders
    FROM retail_sales rs
    LEFT JOIN customers c ON c.id = rs.customer_id
    WHERE rs.organization_id = p_organization_id
      AND rs.status NOT IN ('voided', 'cancelled')
      AND rs.customer_id IS NOT NULL
      AND (p_start_iso IS NULL OR rs.created_at >= p_start_iso)
      AND (p_end_iso IS NULL OR rs.created_at <= p_end_iso)
    GROUP BY rs.customer_id, c.name, c.phone
    ORDER BY total DESC
    LIMIT 200
  ) t;

  -- 4. Top Products
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_top_products
  FROM (
    SELECT
      COALESCE(rsi.product_name, 'Item') AS name,
      SUM(COALESCE(rsi.quantity, 0))::numeric AS quantity,
      ROUND(SUM(COALESCE(rsi.line_total, 0))::numeric, 2) AS revenue
    FROM retail_sale_items rsi
    JOIN retail_sales rs ON rs.id = rsi.sale_id
    WHERE rs.organization_id = p_organization_id
      AND rs.status NOT IN ('voided', 'cancelled')
      AND (p_start_iso IS NULL OR rs.created_at >= p_start_iso)
      AND (p_end_iso IS NULL OR rs.created_at <= p_end_iso)
    GROUP BY rsi.product_name
    ORDER BY quantity DESC, revenue DESC
    LIMIT 500
  ) t;

  -- 5. Top Payment Methods (using tenders if present, else sale payment_method)
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_top_payment_methods
  FROM (
    WITH tender_rows AS (
      SELECT
        COALESCE(rst.payment_method, rs.payment_method, 'cash') AS method,
        COALESCE(rst.amount, rs.total) AS amount
      FROM retail_sales rs
      LEFT JOIN retail_sale_tenders rst ON rst.sale_id = rs.id
      WHERE rs.organization_id = p_organization_id
        AND rs.status NOT IN ('voided', 'cancelled')
        AND (p_start_iso IS NULL OR rs.created_at >= p_start_iso)
        AND (p_end_iso IS NULL OR rs.created_at <= p_end_iso)
    )
    SELECT
      method,
      ROUND(SUM(amount)::numeric, 2) AS total,
      COUNT(*)::int AS count
    FROM tender_rows
    GROUP BY method
    ORDER BY total DESC
  ) t;

  -- 6. Sales by Cashier
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_sales_by_cashier
  FROM (
    SELECT
      COALESCE(rs.cashier_user_id::text, 'POS Counter') AS cashier,
      COUNT(*)::int AS orders,
      ROUND(SUM(rs.total)::numeric, 2) AS total
    FROM retail_sales rs
    WHERE rs.organization_id = p_organization_id
      AND rs.status NOT IN ('voided', 'cancelled')
      AND (p_start_iso IS NULL OR rs.created_at >= p_start_iso)
      AND (p_end_iso IS NULL OR rs.created_at <= p_end_iso)
    GROUP BY rs.cashier_user_id
    ORDER BY total DESC
  ) t;

  -- 7. Daily Payments Breakdown
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_daily_payments
  FROM (
    WITH day_method AS (
      SELECT
        to_char(rs.created_at AT TIME ZONE 'Asia/Colombo', 'YYYY-MM-DD') AS date,
        COALESCE(rst.payment_method, rs.payment_method, 'cash') AS method,
        SUM(COALESCE(rst.amount, rs.total)) AS amt
      FROM retail_sales rs
      LEFT JOIN retail_sale_tenders rst ON rst.sale_id = rs.id
      WHERE rs.organization_id = p_organization_id
        AND rs.status NOT IN ('voided', 'cancelled')
        AND (p_start_iso IS NULL OR rs.created_at >= p_start_iso)
        AND (p_end_iso IS NULL OR rs.created_at <= p_end_iso)
      GROUP BY 1, 2
    )
    SELECT
      date,
      jsonb_object_agg(method, ROUND(amt::numeric, 2)) AS methods,
      ROUND(SUM(amt)::numeric, 2) AS total
    FROM day_method
    GROUP BY date
    ORDER BY date DESC
  ) t;

  RETURN jsonb_build_object(
    'totalSales', ROUND(v_total_sales::numeric, 2),
    'totalNetProfit', ROUND((v_total_sales - v_total_cost)::numeric, 2),
    'orderCount', v_order_count,
    'aov', CASE WHEN v_order_count > 0 THEN ROUND((v_total_sales / v_order_count)::numeric, 2) ELSE 0 END,
    'totalDiscounts', ROUND(v_total_discounts::numeric, 2),
    'voidedCount', v_voided_count,
    'voidedAmount', ROUND(v_voided_amount::numeric, 2),
    'refundedAmount', ROUND(v_refunded_amount::numeric, 2),
    'topCustomers', v_top_customers,
    'topProducts', v_top_products,
    'topPaymentMethods', v_top_payment_methods,
    'dailyPayments', v_daily_payments,
    'salesByCashier', v_sales_by_cashier
  );
END;
$$;

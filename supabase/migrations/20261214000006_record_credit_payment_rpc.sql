-- SECURITY DEFINER RPC to record a credit repayment and update retail_sales balance_due safely.
CREATE OR REPLACE FUNCTION public.record_credit_payment(
  p_organization_id UUID,
  p_sale_id UUID,
  p_customer_id UUID,
  p_amount NUMERIC,
  p_payment_method TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_total NUMERIC(12, 2);
  v_current_paid NUMERIC(12, 2);
  v_current_balance NUMERIC(12, 2);
  v_applied NUMERIC(12, 2);
  v_next_paid NUMERIC(12, 2);
  v_next_balance NUMERIC(12, 2);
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
    RAISE EXCEPTION 'Only active organization members may record credit payments.';
  END IF;

  IF p_payment_method NOT IN ('cash', 'card', 'bank_transfer', 'cheque') THEN
    RAISE EXCEPTION 'Invalid payment method.';
  END IF;

  SELECT s.total, COALESCE(s.paid_amount, 0),
         COALESCE(s.balance_due, GREATEST(0, s.total - COALESCE(s.paid_amount, 0)))
  INTO v_total, v_current_paid, v_current_balance
  FROM public.retail_sales s
  WHERE s.id = p_sale_id
    AND s.organization_id = p_organization_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Credit bill not found.';
  END IF;

  v_applied := LEAST(p_amount, v_current_balance);
  v_next_paid := v_current_paid + v_applied;
  v_next_balance := GREATEST(0, v_current_balance - v_applied);

  INSERT INTO public.customer_credit_payments (
    organization_id, customer_id, sale_id, amount, payment_method, recorded_by
  ) VALUES (
    p_organization_id, p_customer_id, p_sale_id, v_applied, p_payment_method, v_user_id
  );

  UPDATE public.retail_sales
  SET paid_amount = v_next_paid,
      balance_due = v_next_balance
  WHERE id = p_sale_id
    AND organization_id = p_organization_id;

  RETURN jsonb_build_object('balance_due', v_next_balance);
END;
$$;

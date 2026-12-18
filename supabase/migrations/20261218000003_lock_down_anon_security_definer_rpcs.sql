-- Lock down internal SECURITY DEFINER RPCs so unauthenticated `anon` users cannot execute them
REVOKE EXECUTE ON FUNCTION public.complete_retail_sale(uuid, uuid, text, jsonb, jsonb, numeric, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_retail_sale(uuid, uuid, text, jsonb, jsonb, numeric, jsonb) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.create_custom_product(uuid, text, numeric, numeric, text, text, text, uuid, numeric, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_custom_product(uuid, text, numeric, numeric, text, text, text, uuid, numeric, date) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.update_custom_product(uuid, uuid, text, numeric, numeric, text, text, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_custom_product(uuid, uuid, text, numeric, numeric, text, text, text, date) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.record_credit_payment(uuid, uuid, uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_credit_payment(uuid, uuid, uuid, numeric, text) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.get_customer_bills(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_customer_bills(uuid, uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.get_cross_system_loyalty_points(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cross_system_loyalty_points(uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.get_retail_report_summary(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_retail_report_summary(uuid, timestamptz, timestamptz) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.get_tenant_overview_summary(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tenant_overview_summary(uuid, timestamptz, timestamptz) TO authenticated, service_role;

-- Fix mutable search_path on public.assign_tenant_sku
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT oid::regprocedure AS fn_sig
    FROM pg_proc
    WHERE proname = 'assign_tenant_sku'
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', r.fn_sig);
  END LOOP;
END;
$$;

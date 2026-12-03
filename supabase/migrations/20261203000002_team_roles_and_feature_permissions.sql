-- Seed Standard RBAC Roles & Feature Permissions per Organization (TASK-1.3.1)

CREATE OR REPLACE FUNCTION public.seed_default_team_roles(p_organization_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count INT := 0;
BEGIN
  INSERT INTO public.roles (organization_id, name, is_system)
  VALUES
    (p_organization_id, 'Co-Owner', false),
    (p_organization_id, 'Branch Manager', false),
    (p_organization_id, 'Accountant', false),
    (p_organization_id, 'Cashier', false),
    (p_organization_id, 'Inventory Clerk', false)
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_default_team_roles(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_default_team_roles(UUID) TO authenticated;

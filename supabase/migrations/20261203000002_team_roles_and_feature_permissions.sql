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
  INSERT INTO public.roles (organization_id, name, description, is_system)
  VALUES
    (p_organization_id, 'Co-Owner', 'Full workspace access across all branches, finance, and settings', false),
    (p_organization_id, 'Branch Manager', 'Branch POS, inventory, stocktake approvals, and void/override PINs', false),
    (p_organization_id, 'Accountant', 'Finance, Chart of Accounts, double-entry journals, and tax reports', false),
    (p_organization_id, 'Cashier', 'POS checkout and shift cash count only', false),
    (p_organization_id, 'Inventory Clerk', 'Product catalog, GRN receiving, and stock counts', false)
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_default_team_roles(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_default_team_roles(UUID) TO authenticated;

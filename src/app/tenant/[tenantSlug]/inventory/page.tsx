import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getBusinessConfiguration } from '../../../../lib/auth/business-config';
import { requireTenantAccess } from '../../../../lib/auth/tenant-guard';
import { supportsRetailOperations } from '../../../../lib/industry/category-features';
import { createClient } from '../../../../lib/supabase/server';
import { normalizeBranchRelation } from '../../../../lib/retail/branch-assignment';
import { RetailLiveWorkspace } from '../../../../components/tenant/retail-live-workspace';

export const dynamic = 'force-dynamic';

export default async function RetailOperationsPage(props: {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ section?: string | string[]; branch?: string | string[] }>;
}) {
  const [{ tenantSlug }, searchParams] = await Promise.all([props.params, props.searchParams]);
  const returnPath = `/w/${encodeURIComponent(tenantSlug)}/retail`;
  const access = await requireTenantAccess(tenantSlug, returnPath);

  if (!access.authorized) return null;

  const { organization, membership } = access.context;
  const supabase = await createClient();
  let branches: Array<{ id: string; name: string }> = [];
  let products: Array<{ id: string; name: string; sku: string; barcode: string | null; selling_price: number; cost_price?: number; category_name?: string; expiry_date?: string | null; quantity: number }> = [];
  let dashboard: { salesToday: number; grossSalesToday: number; itemsSoldToday: number; activeProducts: number; lowStockProducts: number; pendingDraftReviews: number; currency: string } | null = null;
  let loadError: string | undefined;
  let inventoryPermission = false;
  let salesPermission = false;
  let customerReadPermission = false;
  let customerManagePermission = false;
  let configuration: Awaited<ReturnType<typeof getBusinessConfiguration>> = null;
  try {
    const [configResult, { data: assignments, error: branchError }, { data: member }, { data: memberRoles }] = await Promise.all([
      getBusinessConfiguration(organization.id, membership.id),
      supabase.from('membership_branches').select('branch_id, branches(id, name)').eq('organization_id', organization.id).eq('membership_id', membership.id),
      supabase.from('organization_members').select('is_owner').eq('organization_id', organization.id).eq('id', membership.id).maybeSingle(),
      supabase.from('membership_roles').select('role_id').eq('organization_id', organization.id).eq('membership_id', membership.id),
    ]);
    configuration = configResult;
    if (branchError) throw branchError;
    branches = (assignments || []).flatMap((row) => normalizeBranchRelation(row.branches));
    const roleIds = (memberRoles || []).map((row) => row.role_id);
    if (member?.is_owner) { inventoryPermission = true; salesPermission = true; customerReadPermission = true; customerManagePermission = true; }
    else if (roleIds.length) {
      const { data: grants } = await supabase.from('role_permissions').select('permission_id').eq('organization_id', organization.id).in('role_id', roleIds);
      const permissions = new Set((grants || []).map((grant) => grant.permission_id));
      inventoryPermission = permissions.has('inventory_edit'); salesPermission = permissions.has('pos_checkout');
      customerReadPermission = permissions.has('customers_read') || permissions.has('customers_manage');
      customerManagePermission = permissions.has('customers_manage');
    }
    const requestedBranch = typeof searchParams.branch === 'string' ? searchParams.branch : null;
    const branchId = branches.find((branch) => branch.id === requestedBranch)?.id || branches[0]?.id || null;
    if (branchId) {
      const { data: totals, error: totalsError } = await supabase.rpc('get_retail_dashboard', {
        p_organization_id: organization.id,
        p_branch_id: branchId,
      });
      if (totalsError) throw totalsError;
      products = [];
      dashboard = totals as typeof dashboard;
    }
    if (!branches.length) loadError = 'No branch is assigned to this account.';
  } catch {
    loadError = 'Retail data could not be loaded. The retail database changes may not be installed in this environment.';
  }
  const requestedBranch = typeof searchParams.branch === 'string' ? searchParams.branch : null;
  const branchId = branches.find((branch) => branch.id === requestedBranch)?.id || branches[0]?.id || null;
  return <RetailLiveWorkspace organizationId={organization.id} organizationSlug={organization.slug} organizationName={organization.name} branchId={branchId} branches={branches} products={products} dashboard={dashboard} isOwner={membership.is_owner} inventoryPermission={inventoryPermission} salesPermission={salesPermission} customerReadPermission={customerReadPermission} customerManagePermission={customerManagePermission} customerWritesEnabled={process.env.VERCEL_ENV !== 'preview'} uberCommissionRate={configuration?.organization.uberCommissionRate ?? null} pickmeCommissionRate={configuration?.organization.pickmeCommissionRate ?? null} loadError={loadError} initialTab="inventory" hideTabSwitcher />;
}

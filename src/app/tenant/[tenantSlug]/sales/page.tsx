import { getBusinessConfiguration } from '../../../../lib/auth/business-config';
import { hasFeatureAccess } from '../../../../lib/auth/feature-access';
import { requireTenantAccess } from '../../../../lib/auth/tenant-guard';
import { TenantAccessDenied } from '../../../../components/tenant/access-denied';
import { createClient } from '../../../../lib/supabase/server';
import { normalizeBranchRelation } from '../../../../lib/retail/branch-assignment';
import { DailySalesLog } from '../../../../components/tenant/daily-sales-log';
import { getLocalTodayDateString, resolveBusinessTimezone } from '../../../../lib/localization/timezone';

export const dynamic = 'force-dynamic';

export default async function SalesPage(props: {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ date?: string | string[]; branch?: string | string[] }>;
}) {
  const [{ tenantSlug }, searchParams] = await Promise.all([props.params, props.searchParams]);
  const returnPath = `/w/${encodeURIComponent(tenantSlug)}/sales`;
  const access = await requireTenantAccess(tenantSlug, returnPath);

  if (!access.authorized) return null;

  const { organization, membership } = access.context;
  const canViewSales = await hasFeatureAccess(organization.id, membership.id, membership.is_owner, 'sales');
  if (!canViewSales) {
    return <TenantAccessDenied tenantSlug={tenantSlug} reason="not_a_member" />;
  }
  const configuration = await getBusinessConfiguration(organization.id, membership.id);
  const currency = configuration?.organization.currency || 'LKR';
  const timeZone = resolveBusinessTimezone(
    configuration?.organization.countryCode,
    configuration?.organization.timezone
  );

  const rawDate = typeof searchParams.date === 'string' ? searchParams.date : '';
  const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getLocalTodayDateString(timeZone);
  const requestedBranch = typeof searchParams.branch === 'string' ? searchParams.branch : 'all';

  const supabase = await createClient();
  const { data: assignments } = await supabase
    .from('membership_branches')
    .select('branch_id, branches(id, name)')
    .eq('organization_id', organization.id)
    .eq('membership_id', membership.id);

  const branches = (assignments || []).flatMap((row) => normalizeBranchRelation(row.branches));
  const selectedBranchId =
    requestedBranch !== 'all' && branches.some((b) => b.id === requestedBranch)
      ? requestedBranch
      : 'all';

  return (
    <div className="space-y-6">
      <DailySalesLog
        organizationId={organization.id}
        sales={[]}
        selectedDate={selectedDate}
        selectedBranchId={selectedBranchId}
        branches={branches}
        currency={currency}
        timeZone={timeZone}
        storeName={configuration?.organization.name || organization.name}
        todayRefundsTotal={0}
        todayCashRefundsTotal={0}
      />
    </div>
  );
}

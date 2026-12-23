import { getBusinessConfiguration } from '../../../../lib/auth/business-config';
import { hasFeatureAccess } from '../../../../lib/auth/feature-access';
import { requireTenantAccess } from '../../../../lib/auth/tenant-guard';
import { TenantAccessDenied } from '../../../../components/tenant/access-denied';
import { getBillActivityAction } from '../../../../lib/actions/sales-delta';
import { getPriceHistoryAction } from '../../../../lib/actions/retail';
import { BillActivityView } from '../../../../components/tenant/bill-activity-view';

export const dynamic = 'force-dynamic';

export default async function ActivityPage(props: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await props.params;
  const returnPath = `/w/${encodeURIComponent(tenantSlug)}/activity`;
  const access = await requireTenantAccess(tenantSlug, returnPath);

  if (!access.authorized) return null;

  const { organization, membership } = access.context;
  const canViewActivity = await hasFeatureAccess(organization.id, membership.id, membership.is_owner, 'activity');
  if (!canViewActivity) {
    return <TenantAccessDenied tenantSlug={tenantSlug} reason="not_a_member" />;
  }

  const configuration = await getBusinessConfiguration(organization.id, membership.id);
  const currency = configuration?.organization.currency || 'LKR';
  const [{ bills }, priceRes] = await Promise.all([
    getBillActivityAction(organization.id),
    getPriceHistoryAction(organization.id),
  ]);

  return <BillActivityView bills={bills} priceHistory={priceRes.data || []} currency={currency} />;
}

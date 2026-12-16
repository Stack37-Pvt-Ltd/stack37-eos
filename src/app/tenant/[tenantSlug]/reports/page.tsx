import { getBusinessConfiguration } from '../../../../lib/auth/business-config';
import { hasFeatureAccess } from '../../../../lib/auth/feature-access';
import { requireTenantAccess } from '../../../../lib/auth/tenant-guard';
import { TenantAccessDenied } from '../../../../components/tenant/access-denied';
import { getRetailReportAction } from '../../../../lib/actions/reports';
import { RetailReportsView } from '../../../../components/tenant/retail-reports-view';

export const dynamic = 'force-dynamic';

export default async function ReportsPage(props: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await props.params;
  const returnPath = `/w/${encodeURIComponent(tenantSlug)}/reports`;
  const access = await requireTenantAccess(tenantSlug, returnPath);
  if (!access.authorized) return null;

  const { organization, membership } = access.context;
  const canViewReports = await hasFeatureAccess(organization.id, membership.id, membership.is_owner, 'reports');
  if (!canViewReports) {
    return <TenantAccessDenied tenantSlug={tenantSlug} reason="not_a_member" />;
  }
  const configuration = await getBusinessConfiguration(organization.id, membership.id);
  const currency = configuration?.organization.currency || 'LKR';

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString();
  const res = await getRetailReportAction(organization.id, startOfMonth, now.toISOString());

  return (
    <RetailReportsView
      organizationId={organization.id}
      currency={currency}
      initialReport={
        res.data || {
          totalSales: 0,
          totalNetProfit: 0,
          orderCount: 0,
          aov: 0,
          totalDiscounts: 0,
          voidedCount: 0,
          voidedAmount: 0,
          refundedAmount: 0,
          topCustomers: [],
          topProducts: [],
          topPaymentMethods: [],
          dailyPayments: [],
          salesByCashier: [],
          stockValueCost: 0,
          stockValueRetail: 0,
          inventoryHealth: {
            low: [],
            out: [],
            negative: [],
            errors: [],
            expiring: [],
          },
        }
      }
    />
  );
}

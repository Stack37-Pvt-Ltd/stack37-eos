import { getBusinessConfiguration } from '../../../../lib/auth/business-config';
import { requireTenantAccess } from '../../../../lib/auth/tenant-guard';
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
  const configuration = await getBusinessConfiguration(organization.id, membership.id);
  const currency = configuration?.organization.currency || 'LKR';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString();
  const res = await getRetailReportAction(organization.id, startOfToday, now.toISOString());

  return (
    <RetailReportsView
      organizationId={organization.id}
      currency={currency}
      initialReport={
        res.data || {
          totalSales: 0,
          totalNetProfit: 0,
          orderCount: 0,
          topCustomers: [],
          topProducts: [],
          topPaymentMethods: [],
        }
      }
    />
  );
}

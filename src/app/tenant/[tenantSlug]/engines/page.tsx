import { requireTenantAccess } from '@/lib/auth/tenant-guard';
import { getBusinessConfiguration } from '@/lib/auth/business-config';
import { EnginesHubClient } from '@/components/tenant/engines-hub-client';

export const dynamic = 'force-dynamic';

export default async function EnginesHubPage(props: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await props.params;
  const auth = await requireTenantAccess(tenantSlug, `/w/${encodeURIComponent(tenantSlug)}/engines`);
  if (!auth.authorized) return null;

  const { organization, membership } = auth.context;
  const config = await getBusinessConfiguration(organization.id, membership.id);

  return (
    <EnginesHubClient
      organizationId={organization.id}
      organizationName={organization.name}
      currency={config?.organization.currency || 'LKR'}
    />
  );
}

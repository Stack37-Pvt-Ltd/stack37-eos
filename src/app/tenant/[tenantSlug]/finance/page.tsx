import { requireTenantAccess } from '@/lib/auth/tenant-guard';
import { getBusinessConfiguration } from '@/lib/auth/business-config';
import { createClient } from '@/lib/supabase/server';
import { FinanceCrmClient } from '@/components/tenant/finance-crm-client';

export const dynamic = 'force-dynamic';

export default async function FinanceCrmPage(props: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await props.params;
  const auth = await requireTenantAccess(tenantSlug, `/w/${encodeURIComponent(tenantSlug)}/finance`);
  if (!auth.authorized) return null;

  const { organization, membership } = auth.context;
  const supabase = await createClient();

  const [config, { data: orgRow }, { data: coaRows }, { data: customerRows }] = await Promise.all([
    getBusinessConfiguration(organization.id, membership.id),
    supabase.from('organizations').select('fiscal_period_lock_date').eq('id', organization.id).maybeSingle(),
    supabase
      .from('chart_of_accounts')
      .select('id, code, name, account_group, is_system_locked')
      .eq('organization_id', organization.id)
      .order('code'),
    supabase
      .from('customers')
      .select('id, full_name, phone, credit_limit, credit_balance, completed_orders_count')
      .eq('organization_id', organization.id)
      .limit(100),
  ]);

  const customers = (customerRows || []).map((c: any) => ({
    id: c.id,
    name: c.full_name || 'Customer',
    phone: c.phone || '',
    credit_limit: Number(c.credit_limit || 0),
    credit_balance: Number(c.credit_balance || 0),
    completed_orders_count: Number(c.completed_orders_count || 0),
  }));

  return (
    <FinanceCrmClient
      organizationId={organization.id}
      organizationSlug={organization.slug}
      organizationName={organization.name}
      currency={config?.organization.currency || 'LKR'}
      initialAccounts={coaRows || []}
      initialLockDate={(orgRow as any)?.fiscal_period_lock_date || null}
      customers={customers}
    />
  );
}

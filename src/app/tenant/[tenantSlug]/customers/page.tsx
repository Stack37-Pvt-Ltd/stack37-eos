import { requireTenantAccess } from '../../../../lib/auth/tenant-guard';
import { createClient } from '../../../../lib/supabase/server';
import { RetailCustomersSection } from '../../../../components/tenant/retail-customers-section';

export const dynamic = 'force-dynamic';

export default async function CustomersPage(props: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await props.params;
  const returnPath = `/w/${encodeURIComponent(tenantSlug)}/customers`;
  const access = await requireTenantAccess(tenantSlug, returnPath);

  if (!access.authorized) return null;

  const { organization, membership } = access.context;
  const supabase = await createClient();

  let customerReadPermission = false;
  let customerManagePermission = false;

  const [{ data: member }, { data: memberRoles }] = await Promise.all([
    supabase
      .from('organization_members')
      .select('is_owner, feature_access')
      .eq('organization_id', organization.id)
      .eq('id', membership.id)
      .maybeSingle(),
    supabase
      .from('membership_roles')
      .select('role_id')
      .eq('organization_id', organization.id)
      .eq('membership_id', membership.id),
  ]);

  const hasCustomerFeature =
    Array.isArray(member?.feature_access) && member.feature_access.includes('customers');

  if (member?.is_owner || hasCustomerFeature) {
    customerReadPermission = true;
    customerManagePermission = true;
  } else {
    const roleIds = (memberRoles || []).map((row) => row.role_id);
    if (roleIds.length > 0) {
      const { data: grants } = await supabase
        .from('role_permissions')
        .select('permission_id')
        .eq('organization_id', organization.id)
        .in('role_id', roleIds);
      const permissions = new Set((grants || []).map((grant) => grant.permission_id));
      customerReadPermission = permissions.has('customers_read') || permissions.has('customers_manage');
      customerManagePermission = permissions.has('customers_manage');
    }
  }

  const initialCustomers = customerReadPermission
    ? ((
        await supabase
          .from('customers')
          .select('id, name, phone, email, address, notes, credit_balance, loyalty_points, created_at')
          .eq('organization_id', organization.id)
          .order('created_at', { ascending: false })
          .limit(200)
      ).data || [])
    : [];

  return (
    <div className="space-y-6">
      <RetailCustomersSection
        organizationId={organization.id}
        canRead={customerReadPermission}
        canManage={customerManagePermission}
        writesEnabled={true}
        initialCustomers={initialCustomers as any}
      />
    </div>
  );
}

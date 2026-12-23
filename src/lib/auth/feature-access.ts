import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';

export type SidebarFeatureKey = 'pos' | 'sales' | 'customers' | 'inventory' | 'reports' | 'activity' | 'team';

export const FEATURE_ROUTE_ORDER: ReadonlyArray<{ key: string; path: string }> = [
  { key: 'overview', path: '' },
  { key: 'pos', path: '/retail' },
  { key: 'sales', path: '/sales' },
  { key: 'inventory', path: '/inventory' },
  { key: 'customers', path: '/customers' },
  { key: 'reports', path: '/reports' },
  { key: 'activity', path: '/activity' },
  { key: 'finance', path: '/finance' },
  { key: 'team', path: '/settings/team' },
  { key: 'settings', path: '/settings' },
];

export function resolveDefaultTenantRoute(
  tenantSlug: string,
  featureAccess: string[] | null | undefined,
  isOwner: boolean
): string {
  const base = `/w/${encodeURIComponent(tenantSlug)}`;
  if (isOwner) return base;
  const allowed = Array.isArray(featureAccess) ? featureAccess : ['pos'];
  for (const item of FEATURE_ROUTE_ORDER) {
    if (allowed.includes(item.key)) {
      return `${base}${item.path}`;
    }
  }
  const firstCustom = allowed.find(Boolean);
  return firstCustom ? `${base}/${encodeURIComponent(firstCustom)}` : `${base}/retail`;
}

export async function getMemberFeatureAccess(
  organizationId: string,
  membershipId: string,
  isOwner: boolean
): Promise<string[]> {
  if (isOwner) {
    return ['pos', 'sales', 'customers', 'inventory', 'reports', 'activity', 'team'];
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return ['pos'];
  }
  const admin = createSupabaseAdmin(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
  const { data } = await admin
    .from('organization_members')
    .select('feature_access')
    .eq('id', membershipId)
    .eq('organization_id', organizationId)
    .maybeSingle();

  return Array.isArray(data?.feature_access) ? data.feature_access : ['pos'];
}

export async function hasFeatureAccess(
  organizationId: string,
  membershipId: string,
  isOwner: boolean,
  feature: SidebarFeatureKey
): Promise<boolean> {
  if (isOwner) return true;
  const features = await getMemberFeatureAccess(organizationId, membershipId, false);
  return features.includes(feature);
}

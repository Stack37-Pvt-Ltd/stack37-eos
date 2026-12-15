import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';

export type SidebarFeatureKey = 'pos' | 'sales' | 'customers' | 'inventory' | 'reports' | 'team';

export async function getMemberFeatureAccess(
  organizationId: string,
  membershipId: string,
  isOwner: boolean
): Promise<string[]> {
  if (isOwner) {
    return ['pos', 'sales', 'customers', 'inventory', 'reports', 'team'];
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

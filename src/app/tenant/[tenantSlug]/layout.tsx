import * as React from 'react';
import type { Metadata } from 'next';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Workspace — Stackies',
  description: 'Multi-tenant isolated workspace on Stackies.',
};
import { requireTenantAccess, getUserOrganizations } from '../../../lib/auth/tenant-guard';
import { logoutAction } from '../../../lib/actions/auth';
import { TenantAccessDenied } from '../../../components/tenant/access-denied';

import { LogOut } from 'lucide-react';
import { WorkspaceFrame } from '../../../components/tenant/workspace-frame';
import { Button } from '../../../components/ui/button';
import { getBusinessConfiguration } from '../../../lib/auth/business-config';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function TenantLayout(props: {
  children: React.ReactNode;
  params: Promise<{ tenantSlug: string }>;
}) {
  const params = await props.params;
  const headerList = await headers();
  const currentPath = headerList.get('x-pathname') || `/w/${params.tenantSlug}`;
  const access = await requireTenantAccess(params.tenantSlug, currentPath);

  if (!access.authorized) {
    if (access.reason === 'unauthenticated') {
      return null;
    }
    if (access.reason === 'suspended') {
      return (
        <TenantAccessDenied
          tenantSlug={params.tenantSlug}
          reason="suspended"
          userEmail={access.user.email}
          organizationName={access.organizationName}
        />
      );
    }
    return (
      <TenantAccessDenied
        tenantSlug={params.tenantSlug}
        reason="not_a_member"
        userEmail={access.user.email}
      />
    );
  }

  const { organization, membership, user } = access.context;
  const userOrganizations = await getUserOrganizations();
  const businessConfiguration = await getBusinessConfiguration(organization.id, membership.id);
  const currentHost = headerList.get('host') || '';

  let featureAccess: string[] | null = null;
  if (!membership.is_owner && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { createClient: createAdmin } = await import('@supabase/supabase-js');
    const admin = createAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { data: memberRow } = await admin
      .from('organization_members')
      .select('feature_access')
      .eq('id', membership.id)
      .maybeSingle();
    if (Array.isArray(memberRow?.feature_access)) {
      featureAccess = memberRow.feature_access;
    }
  }

  async function handleSignOut() {
    'use server';
    await logoutAction({ scope: 'local' });
    redirect('/login');
  }

  return (
    <WorkspaceFrame organization={organization} organizations={userOrganizations} host={currentHost} email={user.email} isOwner={membership.is_owner} featureAccess={featureAccess} categoryName={businessConfiguration?.organization.categoryName}
      accountActions={<form action={handleSignOut}><Button variant="outline" size="sm" type="submit"><LogOut className="h-4 w-4" /><span>Sign out</span></Button></form>}>
      {props.children}
    </WorkspaceFrame>
  );
}

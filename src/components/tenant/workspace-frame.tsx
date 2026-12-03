import type { ReactNode } from 'react';
import { Brand } from '../ui/brand';
import { OrganizationSwitcher } from './organization-switcher';
import { WorkspaceShellClient } from './workspace-shell-client';
import type { UserOrganization } from '../../lib/auth/tenant-utils';

export function WorkspaceFrame({
  children,
  organization,
  organizations,
  host,
  email,
  isOwner,
  featureAccess,
  categoryName,
  accountActions,
}: {
  children: ReactNode;
  organization: { slug: string; name: string };
  organizations: UserOrganization[];
  host: string;
  email?: string;
  isOwner: boolean;
  featureAccess?: string[] | null;
  categoryName?: string | null;
  accountActions: ReactNode;
}) {
  return (
    <>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">
        Skip to content
      </a>
      <WorkspaceShellClient
        brand={<Brand compact href={`/w/${organization.slug}`} />}
        switcher={
          <OrganizationSwitcher
            currentSlug={organization.slug}
            currentOrgName={organization.name}
            organizations={organizations}
            currentHost={host}
          />
        }
        email={email}
        isOwner={isOwner}
        featureAccess={featureAccess}
        categoryName={categoryName}
        accountActions={accountActions}
        orgName={organization.name}
      >
        {children}
      </WorkspaceShellClient>
    </>
  );
}

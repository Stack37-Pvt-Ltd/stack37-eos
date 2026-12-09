import * as React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireTenantAccess } from '../../../../lib/auth/tenant-guard';
import { getBusinessConfiguration } from '../../../../lib/auth/business-config';
import { BusinessConfigurationForm } from '../../../../components/tenant/business-configuration-form';
import { BillSettingsForm } from '../../../../components/tenant/bill-settings-form';
import { CustomerDisplaySettingsForm } from '../../../../components/tenant/customer-display-settings-form';
import { CountrySettingsForm } from '../../../../components/tenant/country-settings-form';
import { ManagerPinSettingsCard } from '../../../../components/tenant/manager-pin-settings-card';
import { ArrowLeft, Printer } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Bill settings — Stackies',
  description: 'Customize your thermal receipt logo, address, phone numbers, and bottom tear-bar margin.',
};

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function TenantSettingsPage(props: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const params = await props.params;
  const access = await requireTenantAccess(params.tenantSlug);

  if (!access.authorized) {
    return null;
  }

  const { organization, membership } = access.context;
  const configData = await getBusinessConfiguration(organization.id, membership.id);

  if (!configData) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-none p-8 text-center">
        <p className="text-sm font-semibold text-slate-900">Workspace Configuration Unavailable</p>
        <p className="text-xs text-slate-500 mt-1">
          Unable to resolve business configuration for this workspace.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Settings</p>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
          Bill Settings
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Thermal receipt logo, address, phone numbers, and bottom feed margin.
        </p>
      </div>

      {/* Bill & Thermal Receipt Settings */}
      <BillSettingsForm
        organizationId={organization.id}
        organizationName={organization.name}
      />

      {/* Customer Display Settings */}
      <CustomerDisplaySettingsForm tenantSlug={organization.slug} />

      {/* Business Country & Timezone */}
      <CountrySettingsForm
        organizationId={organization.id}
        initialCountryCode={configData.organization.countryCode || 'LK'}
      />

      {/* Branch Manager PIN */}
      <ManagerPinSettingsCard
        organizationId={organization.id}
        role={membership.is_owner ? 'owner' : 'branch_manager'}
      />
    </div>
  );
}

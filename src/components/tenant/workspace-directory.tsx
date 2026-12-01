import Link from 'next/link';
import { ArrowRight, Building2, Plus } from 'lucide-react';
import { Button } from '../ui/button';
import { getTenantWorkspaceUrl, type UserOrganization } from '../../lib/auth/tenant-utils';

export function WorkspaceDirectory({ organizations, host }: { organizations: UserOrganization[]; host: string }) {
  return (
    <section className="bg-white border border-[#E5E7EB] rounded-[12px] p-6 sm:p-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#E5E7EB] pb-5">
        <div>
          <p className="eyebrow mb-2">Stackies</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Choose a workspace</h1>
          <p className="mt-1 text-sm text-slate-500">Select a store or business to open.</p>
        </div>
        <Button asChild variant="outline">
          <Link href="/registration">
            <Plus className="h-4 w-4" />
            Register a business
          </Link>
        </Button>
      </div>
      {organizations.length > 0 ? (
        <div className="divide-y divide-[#E5E7EB]">
          {organizations.map((org) => (
            <a
              key={org.id}
              href={getTenantWorkspaceUrl(org.slug, host)}
              className="group flex min-h-20 items-center gap-4 py-4 px-2 rounded-[8px] hover:bg-[#F9FAFB] transition-colors"
            >
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] border text-sm font-semibold"
                style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent-border)', color: 'var(--accent-text)' }}
              >
                {org.name.slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-slate-900">{org.name}</span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">stackies.stack37.com/w/{org.slug}</span>
              </span>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" strokeWidth={1.5} />
            </a>
          ))}
        </div>
      ) : (
        <div className="rounded-[10px] border border-dashed border-[#E5E7EB] p-8 text-center">
          <Building2 className="mx-auto mb-3 h-7 w-7 text-slate-400" strokeWidth={1.5} />
          <p className="font-medium text-slate-900">No workspace yet</p>
          <p className="mt-1 text-sm text-slate-500">Create your first store workspace to begin.</p>
          <Button asChild className="mt-5">
            <Link href="/registration">Register a business</Link>
          </Button>
        </div>
      )}
    </section>
  );
}

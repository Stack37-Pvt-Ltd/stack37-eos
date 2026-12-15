'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, Check, ChevronsUpDown, ExternalLink, Plus } from 'lucide-react';
import { UserOrganization, getTenantWorkspaceUrl } from '../../lib/auth/tenant-utils';

export interface OrganizationSwitcherProps {
  currentSlug: string;
  currentOrgName: string;
  organizations: UserOrganization[];
  currentHost?: string;
}

export function getOrganizationWorkspaceHref(slug: string, pathname: string, currentHost = '') {
  if (/^\/w\/[^/]+(?:\/|$)/.test(pathname)) return `/w/${encodeURIComponent(slug)}/`;
  return getTenantWorkspaceUrl(slug, currentHost);
}

export function OrganizationSwitcher({
  currentSlug,
  currentOrgName,
  organizations,
  currentHost = '',
}: OrganizationSwitcherProps) {
  const pathname = usePathname() || '';
  const [isOpen, setIsOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const panelId = React.useId();

  // Close dropdown when clicking outside
  React.useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && containerRef.current?.contains(document.activeElement)) {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex min-h-11 w-full items-center justify-between gap-2.5 rounded-xl border border-sky-100 bg-sky-50/70 px-3 text-sm text-brand-navy hover:bg-sky-50 transition cursor-pointer"
        aria-expanded={isOpen}
        aria-controls={panelId}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          {currentSlug === 'uk-super' ? (
            <img
              src="/logos/uk-super-display.png"
              alt={currentOrgName}
              className="h-6 w-6 shrink-0 rounded-lg object-contain bg-white"
            />
          ) : currentSlug === 'bella-italia' || currentOrgName.toLowerCase().includes('bella italia') ? (
            <img
              src="/bella-italia-bw.png"
              alt={currentOrgName}
              className="h-6 w-6 shrink-0 rounded-lg object-contain bg-white"
            />
          ) : (
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500 text-white font-bold text-[10px]">
              {currentOrgName.slice(0, 2).toUpperCase()}
            </span>
          )}
          <span className="truncate max-w-[160px] font-semibold">{currentOrgName}</span>
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 text-sky-600 shrink-0" />
      </button>

      {isOpen && (
        <div id={panelId} className="absolute left-0 z-50 mt-1.5 w-72 max-w-[calc(100vw-40px)] rounded-2xl border border-sky-100 bg-white py-2 shadow-lg" aria-label="Workspaces">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Workspaces ({organizations.length})
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {organizations.map((org) => {
              const isCurrent = org.slug === currentSlug;
              const targetUrl = getOrganizationWorkspaceHref(org.slug, pathname, currentHost);

              return (
                <a
                  key={org.id}
                  href={targetUrl}
                  className={`flex min-h-11 items-center justify-between px-3 py-2 text-sm hover:bg-slate-50 transition-colors ${
                    isCurrent ? 'bg-blue-50/50 text-blue-900 font-semibold' : 'text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2
                      className={`h-4 w-4 shrink-0 ${
                        isCurrent ? 'text-blue-600' : 'text-slate-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{org.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">{org.slug}</p>
                    </div>
                  </div>
                  {isCurrent ? (
                    <Check className="h-4 w-4 text-blue-600 shrink-0 ml-2" />
                  ) : (
                    <ExternalLink className="h-3 w-3 text-slate-500 shrink-0 ml-2" />
                  )}
                </a>
              );
            })}
          </div>

          <div className="border-t border-slate-100 mt-1 pt-1 px-1">
            <Link
              href="/select-organization"
              className="flex min-h-11 items-center gap-2 px-2.5 text-sm text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              onClick={() => setIsOpen(false)}
            >
              <Plus className="h-3.5 w-3.5 text-slate-500" />
              <span>Workspace Directory</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

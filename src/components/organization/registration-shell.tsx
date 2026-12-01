import type { ReactNode } from 'react';
import Link from 'next/link';
import { Brand } from '../ui/brand';

export function RegistrationShell({ children, email }: { children: ReactNode; email?: string }) {
  return (
    <div className="min-h-screen bg-[#F9FAFB]">
      <header className="app-header">
        <div className="app-container flex flex-wrap items-center justify-between gap-4 py-3">
          <Brand compact />
          <div className="flex items-center gap-5 text-xs">
            <span className="hidden max-w-60 truncate text-slate-600 sm:block">{email}</span>
            <Link href="/select-organization" className="inline-flex min-h-9 items-center font-medium text-[var(--accent-text)] hover:underline">
              Workspaces
            </Link>
          </div>
        </div>
      </header>
      <main className="app-container py-8 sm:py-12">
        <div className="mx-auto max-w-xl bg-white border border-[#E5E7EB] rounded-[12px] p-6 sm:p-8 shadow-2xs">
          <p className="eyebrow mb-4">Quick Store Setup</p>
          {children}
        </div>
      </main>
    </div>
  );
}

'use client';

import * as React from 'react';
import { BookOpen, Lock, ShieldCheck, Users } from 'lucide-react';
import { Button } from '../ui/button';
import { ensureChartOfAccounts, updateFiscalPeriodLock } from '@/lib/actions/phase1-finance';

type CoaAccount = {
  id: string;
  code: string;
  name: string;
  account_group: string;
  is_system_locked: boolean;
};

export function FinanceCrmClient({
  organizationId,
  organizationSlug,
  organizationName,
  currency,
  initialAccounts,
  initialLockDate,
  customers,
}: {
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  currency: string;
  initialAccounts: CoaAccount[];
  initialLockDate: string | null;
  customers: Array<{
    id: string;
    name: string;
    phone: string;
    credit_limit: number;
    credit_balance: number;
    completed_orders_count: number;
  }>;
}) {
  const [viewMode, setViewMode] = React.useState<'owner' | 'accountant'>('owner');
  const [accounts, setAccounts] = React.useState<CoaAccount[]>(initialAccounts);
  const [lockDate, setLockDate] = React.useState(initialLockDate || '');
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  async function handleSeedCoa() {
    setBusy(true);
    setNotice(null);
    const res = await ensureChartOfAccounts(organizationId);
    setBusy(false);
    if (res.ok) {
      setNotice(`Chart of Accounts verified (${res.seededCount} default accounts added). Refresh to view all codes.`);
    } else {
      setNotice(res.error);
    }
  }

  async function handleSaveLockDate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const res = await updateFiscalPeriodLock(organizationId, lockDate || null, organizationSlug);
    setBusy(false);
    setNotice(res.ok ? 'Fiscal period lock updated.' : res.error);
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 rounded-xl border border-brand-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-brand-navy">Finance, Accounting &amp; Customer Credit</h1>
          <p className="text-xs text-slate-500">
            Dual-Mode Chart of Accounts (`TASK-2.4.1`), Fiscal Period Lock (`TASK-2.3.4`), and 3-Order Credit Guardrails (`TASK-2.1.2`) for {organizationName}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('owner')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              viewMode === 'owner' ? 'bg-brand-blue text-white' : 'border border-slate-200 text-slate-700'
            }`}
          >
            Owner Plain-English
          </button>
          <button
            type="button"
            onClick={() => setViewMode('accountant')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              viewMode === 'accountant' ? 'bg-brand-blue text-white' : 'border border-slate-200 text-slate-700'
            }`}
          >
            Accountant (1000–6000)
          </button>
        </div>
      </header>

      {notice && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-900">
          {notice}
        </div>
      )}

      {/* Dual-Mode Accounting Section */}
      <section className="rounded-xl border border-brand-line bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-brand-blue" />
            <h2 className="text-sm font-bold text-brand-navy">
              {viewMode === 'owner' ? 'Money Buckets Overview' : 'Chart of Accounts (Double-Entry GL)'}
            </h2>
          </div>
          <Button size="sm" variant="outline" type="button" disabled={busy} onClick={handleSeedCoa}>
            Sync Default 5-Group COA
          </Button>
        </div>

        {viewMode === 'owner' ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Cash in Drawer & Safe', code: '1010–1020' },
              { label: 'Bank & Clearing', code: '1030–1040' },
              { label: 'Customer Receivables', code: '1100' },
              { label: 'Tax & Supplier Payables', code: '2010–2200' },
            ].map((bucket) => (
              <div key={bucket.label} className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] font-medium text-slate-500">{bucket.label}</p>
                <p className="mt-1 font-mono text-xs font-semibold text-brand-navy">GL {bucket.code}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Account Name</th>
                  <th className="px-3 py-2">Group</th>
                  <th className="px-3 py-2">Lock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((acc) => (
                  <tr key={acc.id}>
                    <td className="px-3 py-2 font-mono font-semibold">{acc.code}</td>
                    <td className="px-3 py-2 text-brand-navy font-medium">{acc.name}</td>
                    <td className="px-3 py-2 text-slate-600">{acc.account_group}</td>
                    <td className="px-3 py-2">
                      {acc.is_system_locked ? (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> System
                        </span>
                      ) : (
                        'Custom'
                      )}
                    </td>
                  </tr>
                ))}
                {accounts.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                      Click “Sync Default 5-Group COA” to initialize accounts 1010–6030.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Fiscal Period Lock */}
      <section className="rounded-xl border border-brand-line bg-white p-4">
        <form onSubmit={handleSaveLockDate} className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-brand-blue" />
            <div>
              <h2 className="text-sm font-bold text-brand-navy">Fiscal Period Lock (`TASK-2.3.4`)</h2>
              <p className="text-xs text-slate-500">
                Blocks any journal posting, invoice, or reversal on or before the locked date.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={lockDate}
              onChange={(e) => setLockDate(e.target.value)}
              className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs"
            />
            <Button size="sm" type="submit" disabled={busy}>
              Save Lock Date
            </Button>
          </div>
        </form>
      </section>

      {/* Customer CRM & 3-Order Credit Eligibility */}
      <section className="rounded-xl border border-brand-line bg-white p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-brand-blue" />
          <h2 className="text-sm font-bold text-brand-navy">Customer Credit &amp; 3-Order Eligibility (`TASK-2.1.2`)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">Orders</th>
                <th className="px-3 py-2">Credit Status</th>
                <th className="px-3 py-2">Balance / Limit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => {
                const eligible = c.completed_orders_count >= 3;
                return (
                  <tr key={c.id}>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-brand-navy">{c.name}</p>
                      <p className="text-[11px] text-slate-400">{c.phone}</p>
                    </td>
                    <td className="px-3 py-2 font-mono">{c.completed_orders_count}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          eligible
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {eligible ? 'Credit Eligible' : `${c.completed_orders_count}/3 Orders`}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {currency} {c.credit_balance.toLocaleString()} / {c.credit_limit.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
              {customers.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                    No registered customers yet. Registered customers unlock credit after 3 completed orders.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

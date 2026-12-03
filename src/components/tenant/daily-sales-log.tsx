'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Receipt } from 'lucide-react';
import { formatInvoiceNumber } from '../../lib/hardware/escpos-bridge';

export type DailySaleEntry = {
  id: string;
  receipt_number: string;
  customer_label: string;
  payment_method: string;
  subtotal: number;
  tax_total: number;
  total: number;
  created_at: string;
  branch_name: string | null;
};

function formatCurrency(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'LKR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency || 'LKR'} ${amount.toFixed(2)}`;
  }
}

function formatTime(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(iso));
}

function formatPaymentMethod(method: string) {
  if (method === 'external_card') return 'Card';
  if (method === 'cash') return 'Cash';
  return method.replace(/_/g, ' ');
}

export function DailySalesLog({
  sales,
  selectedDate,
  selectedBranchId,
  branches,
  currency,
}: {
  sales: DailySaleEntry[];
  selectedDate: string;
  selectedBranchId: string;
  branches: Array<{ id: string; name: string }>;
  currency: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const totalRevenue = sales.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const transactionCount = sales.length;

  function updateFilters(nextDate: string, nextBranch: string) {
    const params = new URLSearchParams();
    if (nextDate) params.set('date', nextDate);
    if (nextBranch && nextBranch !== 'all') params.set('branch', nextBranch);
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1">
            <label htmlFor="sales-log-date" className="block text-xs font-medium text-slate-600">
              Date
            </label>
            <input
              id="sales-log-date"
              type="date"
              value={selectedDate}
              onChange={(e) => updateFilters(e.target.value, selectedBranchId)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-brand-blue focus:outline-none"
            />
          </div>

          {branches.length > 1 && (
            <div className="space-y-1">
              <label htmlFor="sales-log-branch" className="block text-xs font-medium text-slate-600">
                Branch
              </label>
              <select
                id="sales-log-branch"
                value={selectedBranchId}
                onChange={(e) => updateFilters(selectedDate, e.target.value)}
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-brand-blue focus:outline-none"
              >
                <option value="all">All branches</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-6">
          <div className="text-right">
            <p className="text-xs font-medium text-slate-500">Transactions</p>
            <p className="text-lg font-semibold text-slate-900">{transactionCount}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-slate-500">Daily Total</p>
            <p className="text-lg font-semibold text-slate-900">{formatCurrency(totalRevenue, currency)}</p>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {sales.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <Receipt className="h-8 w-8 text-slate-400" strokeWidth={1.5} />
            <p className="text-sm font-medium text-slate-900">No sales recorded for {selectedDate}</p>
            <p className="text-xs text-slate-500">
              Completed POS transactions for this date will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Customer</th>
                  {branches.length > 1 && <th className="px-4 py-3">Branch</th>}
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Subtotal</th>
                  <th className="px-4 py-3 text-right">Tax</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatTime(sale.created_at)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {formatInvoiceNumber(sale.receipt_number)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{sale.customer_label}</td>
                    {branches.length > 1 && (
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{sale.branch_name || '—'}</td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {formatPaymentMethod(sale.payment_method)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                      {formatCurrency(Number(sale.subtotal || 0), currency)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                      {formatCurrency(Number(sale.tax_total || 0), currency)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                      {formatCurrency(Number(sale.total || 0), currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

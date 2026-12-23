'use client';

import * as React from 'react';
import { History, Receipt, Tag } from 'lucide-react';
import type { BillActivityEntry } from '../../lib/actions/sales-delta';
import type { PriceHistoryEntry } from '../../lib/actions/retail';

export function BillActivityView({
  bills,
  priceHistory = [],
  currency,
}: {
  bills: BillActivityEntry[];
  priceHistory?: PriceHistoryEntry[];
  currency: string;
}) {
  const [filter, setFilter] = React.useState<'all' | 'voided' | 'edited'>('all');

  const filtered = React.useMemo(() => {
    if (filter === 'voided') return bills.filter((b) => b.status === 'voided');
    if (filter === 'edited') return bills.filter((b) => Boolean(b.payment_edited_at));
    return bills;
  }, [bills, filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-blue/10 text-brand-blue">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Activity</h1>
            <p className="text-xs text-slate-500">Bill history — edited &amp; voided bills</p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-brand-line bg-white p-4 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-900">Bill</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'voided', label: 'Voided Bills' },
                { key: 'edited', label: 'Edited Bills' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  filter === tab.key
                    ? 'bg-brand-blue text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">No bill activity found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3">Invoice</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Payment</th>
                  <th className="py-2 pr-3">Reason / Note</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((b) => {
                  const isVoided = b.status === 'voided';
                  const isEdited = Boolean(b.payment_edited_at);
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        <div>{b.receipt_number}</div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(b.voided_at || b.payment_edited_at || b.created_at).toLocaleString()}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex flex-wrap gap-1">
                          {isVoided && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                              VOIDED
                            </span>
                          )}
                          {isEdited && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              EDITED
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">{b.customer_name || 'Walk-in'}</td>
                      <td className="py-2.5 pr-3 capitalize text-slate-700">{b.payment_method}</td>
                      <td className="py-2.5 pr-3 text-slate-500">
                        {b.void_reason || (isEdited ? 'Payment method edited' : '—')}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-slate-900">
                        {currency} {b.total.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-brand-line bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
          <Tag className="h-4 w-4 text-slate-600" />
          <h2 className="text-sm font-semibold text-slate-900">Price Changes</h2>
        </div>

        {priceHistory.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">No price changes recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Old Price</th>
                  <th className="py-2 pr-3">New Price</th>
                  <th className="py-2 text-right">Changed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {priceHistory.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      <div>{p.product_name}</div>
                      {p.product_sku && <div className="text-[11px] text-slate-400">{p.product_sku}</div>}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-500">
                      {currency} {Number(p.old_selling_price || 0).toFixed(2)}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {currency} {Number(p.new_selling_price || 0).toFixed(2)}
                    </td>
                    <td className="py-2.5 text-right text-slate-500">
                      {new Date(p.created_at).toLocaleString()}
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

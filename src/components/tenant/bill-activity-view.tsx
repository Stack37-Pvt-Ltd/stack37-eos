'use client';

import * as React from 'react';
import { History, Receipt, Tag, TrendingDown, TrendingUp } from 'lucide-react';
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
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-blue/10 text-brand-blue">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">Activity</h1>
            <p className="text-xs text-slate-500">Audit log of edited/voided bills and product price changes</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        {/* Left: Bills */}
        <div className="rounded-2xl border border-brand-line bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Receipt className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">Bills</h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {filtered.length}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'voided', label: 'Voided' },
                  { key: 'edited', label: 'Edited' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    filter === tab.key
                      ? 'bg-brand-blue text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">No bill activity found.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((b) => {
                const isVoided = b.status === 'voided';
                const isEdited = Boolean(b.payment_edited_at);
                return (
                  <div key={b.id} className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900">{b.receipt_number}</span>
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
                      <div className="text-[11px] text-slate-500">
                        {b.customer_name || 'Walk-in'} · <span className="capitalize">{b.payment_method}</span>
                        {b.void_reason ? ` · ${b.void_reason}` : isEdited ? ' · Payment edited' : ''}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(b.voided_at || b.payment_edited_at || b.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs font-semibold text-slate-900">
                      {currency} {b.total.toFixed(2)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Price Changes */}
        <div className="rounded-2xl border border-brand-line bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Tag className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">Price Changes</h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {priceHistory.length}
              </span>
            </div>
          </div>

          {priceHistory.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">No price changes recorded.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {priceHistory.map((p) => {
                const oldP = Number(p.old_selling_price || 0);
                const newP = Number(p.new_selling_price || 0);
                const diff = newP - oldP;
                const isUp = diff > 0;
                return (
                  <div key={p.id} className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-xs font-semibold text-slate-900">{p.product_name}</span>
                        {p.product_sku && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                            {p.product_sku}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="line-through text-slate-400">
                          {currency} {oldP.toFixed(2)}
                        </span>
                        <span>→</span>
                        <span className="font-semibold text-slate-800">
                          {currency} {newP.toFixed(2)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(p.created_at).toLocaleString()}
                      </div>
                    </div>
                    {diff !== 0 && (
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          isUp ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {isUp ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        {isUp ? '+' : ''}
                        {diff.toFixed(2)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

'use client';

import * as React from 'react';
import { AlertTriangle, BarChart3, Clock, CreditCard, DollarSign, Download, Package, TrendingUp, Users } from 'lucide-react';
import { getReportsFingerprintAction, getRetailReportAction, type RetailReportData } from '../../lib/actions/reports';
import { idbGet, idbSet } from '../../lib/cache/idb-cache';
import { useOrgRealtimeSync } from '../../lib/realtime/org-sync';

type PresetKey =
  | '15m'
  | '1h'
  | 'today'
  | 'yesterday'
  | '7d'
  | 'this_week'
  | '30d'
  | 'this_month'
  | 'last_month'
  | '3m'
  | 'this_year'
  | 'prev_year'
  | 'all'
  | 'custom';

const PRIMARY_PRESETS: Array<{ key: PresetKey; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7d', label: 'Last 7d' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Previous Month' },
];

const MORE_PRESETS: Array<{ key: PresetKey; label: string }> = [
  { key: '15m', label: 'Last 15m' },
  { key: '1h', label: '1 Hour' },
  { key: 'this_week', label: 'This Week' },
  { key: '30d', label: 'Last 30d' },
  { key: '3m', label: 'Last 3m' },
  { key: 'this_year', label: 'This Year' },
  { key: 'prev_year', label: 'Previous Year' },
  { key: 'all', label: 'All Time' },
  { key: 'custom', label: 'Custom' },
];

function computeRange(preset: PresetKey, customFrom: string, customTo: string): { startIso: string | null; endIso: string | null } {
  const now = new Date();
  const endIso = now.toISOString();

  if (preset === '15m') return { startIso: new Date(now.getTime() - 15 * 60 * 1000).toISOString(), endIso };
  if (preset === '1h') return { startIso: new Date(now.getTime() - 60 * 60 * 1000).toISOString(), endIso };
  if (preset === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    return { startIso: start.toISOString(), endIso };
  }
  if (preset === 'yesterday') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }
  if (preset === '7d') return { startIso: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString(), endIso };
  if (preset === 'this_week') {
    const day = now.getDay();
    const diff = day === 0 ? 6 : day - 1;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff, 0, 0, 0, 0);
    return { startIso: start.toISOString(), endIso };
  }
  if (preset === '30d') return { startIso: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(), endIso };
  if (preset === 'this_month') {
    return { startIso: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString(), endIso };
  }
  if (preset === 'last_month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }
  if (preset === '3m') {
    return { startIso: new Date(now.getFullYear(), now.getMonth() - 3, now.getDate(), 0, 0, 0, 0).toISOString(), endIso };
  }
  if (preset === 'this_year') {
    return { startIso: new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0).toISOString(), endIso };
  }
  if (preset === 'prev_year') {
    const start = new Date(now.getFullYear() - 1, 0, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }
  if (preset === 'custom') {
    return {
      startIso: customFrom ? new Date(`${customFrom}T00:00:00`).toISOString() : null,
      endIso: customTo ? new Date(`${customTo}T23:59:59.999`).toISOString() : null,
    };
  }
  return { startIso: null, endIso: null };
}

export function RetailReportsView({
  organizationId,
  branchId,
  currency,
  initialReport,
}: {
  organizationId: string;
  branchId?: string | null;
  currency: string;
  initialReport: RetailReportData;
}) {
  const [preset, setPreset] = React.useState<PresetKey>('this_month');
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [customFrom, setCustomFrom] = React.useState('');
  const [customTo, setCustomTo] = React.useState('');
  const [report, setReport] = React.useState<RetailReportData>(initialReport);
  const [loading, setLoading] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<'overview' | 'daily' | 'inventory' | 'cashiers'>('overview');
  const [invTab, setInvTab] = React.useState<'low' | 'out' | 'negative' | 'errors' | 'expiring'>('low');
  const [showAllCustomers, setShowAllCustomers] = React.useState(false);
  const [showAllProducts, setShowAllProducts] = React.useState(false);
  const [showAllInv, setShowAllInv] = React.useState(false);
  const fetchSeqRef = React.useRef(0);

  // Hydrate Inventory Health & Stock Value directly from IndexedDB catalog (0 bytes Supabase egress)
  const applyLocalInventoryHealth = React.useCallback(async (baseReport: RetailReportData): Promise<RetailReportData> => {
    const key = `catalog:${organizationId}:${branchId || 'default'}`;
    const catalog = await idbGet<Array<{
      name: string;
      sku: string;
      selling_price?: number;
      cost_price?: number;
      expiry_date?: string | null;
      quantity?: number;
    }>>(key);
    if (!catalog || catalog.length === 0) return baseReport;

    let stockValueCost = 0;
    let stockValueRetail = 0;
    const low: Array<{ name: string; sku: string; detail: string }> = [];
    const out: Array<{ name: string; sku: string; detail: string }> = [];
    const negative: Array<{ name: string; sku: string; detail: string }> = [];
    const errors: Array<{ name: string; sku: string; detail: string }> = [];
    const expiring: Array<{ name: string; sku: string; detail: string }> = [];
    const in30Days = Date.now() + 30 * 86400000;

    for (const p of catalog) {
      const qty = Number(p.quantity ?? 0);
      const cost = Number(p.cost_price ?? 0);
      const sell = Number(p.selling_price ?? 0);
      if (qty > 0) {
        stockValueCost += qty * cost;
        stockValueRetail += qty * sell;
      }
      if (qty < 0) negative.push({ name: p.name, sku: p.sku, detail: `${qty} qty` });
      else if (qty === 0) out.push({ name: p.name, sku: p.sku, detail: '0 qty' });
      else if (qty <= 5) low.push({ name: p.name, sku: p.sku, detail: `${qty} left` });
      if (sell <= 0 || (cost > 0 && sell < cost)) {
        errors.push({ name: p.name, sku: p.sku, detail: sell <= 0 ? 'Missing price' : 'Price < cost' });
      }
      if (p.expiry_date) {
        const expMs = Date.parse(p.expiry_date);
        if (!Number.isNaN(expMs) && expMs <= in30Days) {
          expiring.push({ name: p.name, sku: p.sku, detail: p.expiry_date });
        }
      }
    }

    return {
      ...baseReport,
      stockValueCost,
      stockValueRetail,
      inventoryHealth: { low, out, negative, errors, expiring },
    };
  }, [organizationId, branchId]);

  React.useEffect(() => {
    void loadPreset('this_month');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);

  useOrgRealtimeSync(organizationId, branchId, () => {
    void loadPreset(preset, customFrom, customTo);
  });

  async function loadPreset(nextPreset: PresetKey, fromVal = customFrom, toVal = customTo) {
    const seq = ++fetchSeqRef.current;
    setPreset(nextPreset);
    if (nextPreset === 'custom' && !fromVal && !toVal) {
      setLoading(false);
      return;
    }

    const cacheKey = `report:${organizationId}:${nextPreset}:${fromVal}:${toVal}`;
    const fpKey = `report_fp:${organizationId}`;

    // 1. Instant render from IndexedDB if cached
    const cached = await idbGet<{ fp: string; data: RetailReportData }>(cacheKey);
    if (seq !== fetchSeqRef.current) return;
    if (cached?.data) {
      const enriched = await applyLocalInventoryHealth(cached.data);
      if (seq !== fetchSeqRef.current) return;
      setReport(enriched);
      const liveFp = await getReportsFingerprintAction(organizationId);
      if (seq !== fetchSeqRef.current) return;
      const fpStr = `${liveFp.count}:${liveFp.completedCount}:${liveFp.latestCreatedAt || ''}:${liveFp.latestVoidedAt || ''}`;
      if (liveFp.count >= 0 && cached.fp === fpStr) {
        setLoading(false);
        return; // Zero egress: nothing changed on server
      }
    }

    setLoading(true);
    try {
      const { startIso, endIso } = computeRange(nextPreset, fromVal, toVal);
      const [res, liveFp] = await Promise.all([
        getRetailReportAction(organizationId, startIso, endIso),
        getReportsFingerprintAction(organizationId),
      ]);
      if (res.data) {
        const enriched = await applyLocalInventoryHealth(res.data);
        if (seq === fetchSeqRef.current) {
          setReport(enriched);
        }
        const fpStr = `${liveFp.count}:${liveFp.completedCount}:${liveFp.latestCreatedAt || ''}:${liveFp.latestVoidedAt || ''}`;
        await idbSet(cacheKey, { fp: fpStr, data: enriched });
        await idbSet(fpKey, fpStr);
      }
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }

  function downloadCsv() {
    const lines: string[] = [
      'Section,Label,Count/Qty,Amount',
      `Summary,Total Sales,${report.orderCount},${report.totalSales.toFixed(2)}`,
      `Summary,Total Sales Profit,${report.orderCount},${report.totalNetProfit.toFixed(2)}`,
      `Summary,Average Order Value (AOV),1,${report.aov.toFixed(2)}`,
      `Summary,Total Discounts Given,,${report.totalDiscounts.toFixed(2)}`,
      `Summary,Voided Bills,${report.voidedCount},${report.voidedAmount.toFixed(2)}`,
      `Summary,Refunded Amount,,${report.refundedAmount.toFixed(2)}`,
      `Inventory,Stock Value (Cost),,"${report.stockValueCost.toFixed(2)}"`,
      `Inventory,Stock Value (Retail),,"${report.stockValueRetail.toFixed(2)}"`,
      ...report.topPaymentMethods.map((m) => `Payment Method,${m.method},${m.count},${m.total.toFixed(2)}`),
      ...report.dailyPayments.map((d) => `Daily Sales,${d.date},,${d.total.toFixed(2)}`),
      ...report.salesByCashier.map((c) => `Cashier,"${c.cashier.replace(/"/g, '""')}",${c.orders},${c.total.toFixed(2)}`),
      ...report.topCustomers.map((c) => `Top Customer,"${c.name.replace(/"/g, '""')}",${c.orders},${c.total.toFixed(2)}`),
      ...report.topProducts.map((p) => `Top Product,"${p.name.replace(/"/g, '""')}",${p.quantity},${p.revenue.toFixed(2)}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stackies-report-${preset}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const allDailyMethods = React.useMemo(() => {
    const set = new Set<string>();
    for (const d of report.dailyPayments) {
      for (const k of Object.keys(d.methods)) set.add(k);
    }
    return Array.from(set);
  }, [report.dailyPayments]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-sky-600" />
          <h1 className="text-lg font-bold text-slate-900">Reports</h1>
        </div>
        <div className="flex items-center gap-2">
          {loading && <span className="text-xs text-slate-500">Updating...</span>}
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-50 cursor-pointer transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Minimal Time Filter Bar */}
      <div className="rounded-2xl border border-sky-100 bg-white p-3 shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {PRIMARY_PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                setMoreOpen(false);
                void loadPreset(p.key);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                preset === p.key
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              MORE_PRESETS.some((m) => m.key === preset) || moreOpen
                ? 'bg-sky-100 text-sky-700'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {MORE_PRESETS.find((m) => m.key === preset)?.label || 'More'} ▾
          </button>
        </div>

        {moreOpen && (
          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
            {MORE_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  if (p.key !== 'custom') setMoreOpen(false);
                  void loadPreset(p.key);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  preset === p.key
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800"
            />
            <button
              type="button"
              onClick={() => void loadPreset('custom', customFrom, customTo)}
              className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
            >
              Apply
            </button>
          </div>
        )}
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>TOTAL SALES</span>
            <DollarSign className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900">
            {currency} {report.totalSales.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs text-slate-500">{report.orderCount} orders</div>
        </div>

        <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>TOTAL SALES PROFIT</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-xl font-bold text-emerald-700">
            {currency} {report.totalNetProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs text-slate-500">Sales minus product cost</div>
        </div>

        <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">AVG ORDER VALUE</div>
          <div className="mt-2 text-xl font-bold text-slate-900">
            {currency} {report.aov.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs text-slate-500">Per order average</div>
        </div>

        <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">DISCOUNTS GIVEN</div>
          <div className="mt-2 text-xl font-bold text-amber-700">
            {currency} {report.totalDiscounts.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs text-slate-500">Total markdowns</div>
        </div>

        <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">VOIDED / REFUNDED</div>
          <div className="mt-2 text-xl font-bold text-rose-700">
            {currency} {(report.voidedAmount + report.refundedAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs text-slate-500">{report.voidedCount} voided bills</div>
        </div>
      </div>

      {/* Segmented Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-sky-100 bg-white p-1.5 shadow-2xs w-fit">
        {([
          { id: 'overview', label: 'Overview' },
          { id: 'daily', label: 'Daily Breakdown' },
          { id: 'inventory', label: 'Inventory Health' },
          { id: 'cashiers', label: 'Cashiers' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
              activeTab === t.id
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview (Top 5) */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Users className="w-4 h-4 text-sky-600" />
                <span>Top Customers</span>
              </div>
              {report.topCustomers.length > 9 && (
                <button
                  type="button"
                  onClick={() => setShowAllCustomers((v) => !v)}
                  className="text-xs font-semibold text-sky-600 hover:underline cursor-pointer"
                >
                  {showAllCustomers ? 'Show top 9' : `Show all (${report.topCustomers.length})`}
                </button>
              )}
            </div>
            {report.topCustomers.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No customer sales in this period.</p>
            ) : (
              <div className={`divide-y divide-slate-100 ${showAllCustomers ? 'max-h-80 overflow-y-auto pr-1' : ''}`}>
                {(showAllCustomers ? report.topCustomers : report.topCustomers.slice(0, 9)).map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between py-2 text-xs">
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-slate-800 truncate">{c.name}</div>
                      <div className="text-[11px] text-slate-400">{c.orders} orders</div>
                    </div>
                    <div className="font-bold text-slate-900 tabular-nums shrink-0">
                      {currency} {c.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Package className="w-4 h-4 text-sky-600" />
                <span>Top Selling Products</span>
              </div>
              {report.topProducts.length > 9 && (
                <button
                  type="button"
                  onClick={() => setShowAllProducts((v) => !v)}
                  className="text-xs font-semibold text-sky-600 hover:underline cursor-pointer"
                >
                  {showAllProducts ? 'Show top 9' : `Show all (${report.topProducts.length})`}
                </button>
              )}
            </div>
            {report.topProducts.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No products sold in this period.</p>
            ) : (
              <div className={`divide-y divide-slate-100 ${showAllProducts ? 'max-h-80 overflow-y-auto pr-1' : ''}`}>
                {(showAllProducts ? report.topProducts : report.topProducts.slice(0, 9)).map((p, idx) => (
                  <div key={idx} className="flex items-center justify-between py-2 text-xs">
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-slate-800 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-400">{p.quantity} sold</div>
                    </div>
                    <div className="font-bold text-slate-900 tabular-nums shrink-0">
                      {currency} {p.revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CreditCard className="w-4 h-4 text-sky-600" />
              <span>Top Payment Methods</span>
            </div>
            {report.topPaymentMethods.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No payments in this period.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {report.topPaymentMethods.map((m, idx) => (
                  <div key={idx} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <div className="font-semibold text-slate-800 capitalize">{m.method.replace('_', ' ')}</div>
                      <div className="text-[11px] text-slate-400">{m.count} transactions</div>
                    </div>
                    <div className="font-bold text-slate-900 tabular-nums shrink-0">
                      {currency} {m.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Daily Payment Methods Breakdown */}
      {activeTab === 'daily' && (
        <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <CreditCard className="w-4 h-4 text-sky-600" />
            <span>Daily Payment Methods Breakdown</span>
          </div>
          {report.dailyPayments.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">No daily sales in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Date</th>
                    {allDailyMethods.map((m) => (
                      <th key={m} className="py-2 px-2 capitalize">{m.replace('_', ' ')}</th>
                    ))}
                    <th className="py-2 pl-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.dailyPayments.map((d) => (
                    <tr key={d.date}>
                      <td className="py-2 pr-3 font-semibold text-slate-800">{d.date}</td>
                      {allDailyMethods.map((m) => (
                        <td key={m} className="py-2 px-2 text-slate-600 tabular-nums">
                          {(d.methods[m] || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      ))}
                      <td className="py-2 pl-2 text-right font-bold text-slate-900 tabular-nums">
                        {currency} {d.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50/80 font-bold text-slate-900">
                    <td className="py-2.5 pr-3">Total</td>
                    {allDailyMethods.map((m) => {
                      const colSum = report.dailyPayments.reduce((sum, d) => sum + (d.methods[m] || 0), 0);
                      return (
                        <td key={m} className="py-2.5 px-2 tabular-nums">
                          {colSum.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      );
                    })}
                    <td className="py-2.5 pl-2 text-right tabular-nums">
                      {currency}{' '}
                      {report.dailyPayments
                        .reduce((sum, d) => sum + d.total, 0)
                        .toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Inventory Health */}
      {activeTab === 'inventory' && (
        <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Inventory Health</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-slate-500 tabular-nums">
                Stock: {currency} {report.stockValueCost.toLocaleString(undefined, { maximumFractionDigits: 0 })} cost / {report.stockValueRetail.toLocaleString(undefined, { maximumFractionDigits: 0 })} retail
              </span>
              {report.inventoryHealth[invTab].length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllInv((v) => !v)}
                  className="text-xs font-semibold text-sky-600 hover:underline cursor-pointer"
                >
                  {showAllInv ? 'Show top 5' : `Show all (${report.inventoryHealth[invTab].length})`}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {([
              { key: 'low', label: 'Low', activeClass: 'bg-amber-500 text-white' },
              { key: 'out', label: 'Out', activeClass: 'bg-slate-800 text-white' },
              { key: 'negative', label: 'Negative', activeClass: 'bg-rose-600 text-white' },
              { key: 'errors', label: 'Errors', activeClass: 'bg-orange-600 text-white' },
              { key: 'expiring', label: 'Expiring', activeClass: 'bg-sky-600 text-white' },
            ] as const).map((tab) => {
              const count = report.inventoryHealth[tab.key].length;
              const active = invTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setInvTab(tab.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                    active ? tab.activeClass : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          {report.inventoryHealth[invTab].length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No items in this category.</p>
          ) : (
            <div className={`divide-y divide-slate-100 ${showAllInv ? 'max-h-80 overflow-y-auto pr-1' : ''}`}>
              {(showAllInv ? report.inventoryHealth[invTab] : report.inventoryHealth[invTab].slice(0, 5)).map((item, idx) => (
                <div key={idx} className="flex items-center justify-between py-2 text-xs">
                  <div className="min-w-0 pr-2">
                    <div className="font-semibold text-slate-800 truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-400">{item.sku}</div>
                  </div>
                  <span className="font-bold text-slate-700 tabular-nums shrink-0">{item.detail}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Sales by Cashier */}
      {activeTab === 'cashiers' && (
        <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs space-y-2.5 max-w-lg">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Users className="w-4 h-4 text-sky-600" />
            <span>Sales by Cashier</span>
          </div>
          {report.salesByCashier.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">No cashier sales in this period.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {report.salesByCashier.map((c, idx) => (
                <div key={idx} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-800">{c.cashier}</div>
                    <div className="text-[11px] text-slate-400">{c.orders} orders</div>
                  </div>
                  <div className="font-bold text-slate-900 tabular-nums">
                    {currency} {c.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

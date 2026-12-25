'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Eye, Lock, MoreVertical, Printer, Receipt } from 'lucide-react';
import {
  refundSaleItemsWithManagerPinAction,
  setMyManagerPinAction,
  updateSalePaymentWithManagerPinAction,
  verifyManagerPinAction,
  voidSaleWithManagerPinAction,
} from '../../lib/actions/sales-manager';
import { formatInvoiceNumber, printShiftClosingBill, printThermalReceiptIframe } from '../../lib/hardware/escpos-bridge';
import { buildSaleReceiptPayload } from '../../lib/hardware/receipt-builder';
import { idbGet, idbSet } from '../../lib/cache/idb-cache';
import { stackiesDb } from '../../lib/db/dexie';
import { getDailySalesDeltaAction } from '../../lib/actions/sales-delta';
import { broadcastOrgSync, useOrgRealtimeSync } from '../../lib/realtime/org-sync';
import { RefreshCw } from 'lucide-react';
import { getBillSettings } from '../../lib/hardware/bill-settings';

export type DailySaleEntry = {
  id: string;
  receipt_number: string;
  status?: string | null;
  void_reason?: string | null;
  payment_edited_at?: string | null;
  refunded_amount?: number;
  customer_label: string;
  customer_phone?: string | null;
  payment_method: string;
  subtotal: number;
  discount_total?: number;
  loyalty_points_redeemed?: number;
  store_credit_used?: number;
  tax_total: number;
  total: number;
  cash_tendered?: number | null;
  change_due?: number | null;
  provider_invoice_number?: string | null;
  cheque_number?: string | null;
  cheque_bank?: string | null;
  cheque_date?: string | null;
  created_at: string;
  branch_name: string | null;
  items: Array<{
    name: string;
    sku?: string;
    qty: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  tenders: Array<{
    tender_type: string;
    amount: number;
  }>;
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

function formatTime(iso: string, timeZone = 'Asia/Colombo') {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(iso));
}

function formatPaymentMethod(method: string) {
  if (method === 'external_card') return 'Card';
  if (method === 'cash') return 'Cash';
  if (method === 'bank_transfer') return 'Account Transfer';
  if (method === 'credit') return 'Credit';
  if (method === 'cheque') return 'Cheque';
  if (method === 'uber') return 'Uber';
  if (method === 'pickme') return 'PickMe';
  return method
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function DailySalesLog({
  organizationId,
  sales: initialSales,
  selectedDate: initialDate,
  selectedBranchId: initialBranchId,
  branches,
  currency,
  timeZone = 'Asia/Colombo',
  storeName,
  storeAddress,
  storePhone,
  logoUrl,
  todayRefundsTotal = 0,
  todayCashRefundsTotal = 0,
}: {
  organizationId?: string;
  sales: DailySaleEntry[];
  selectedDate: string;
  selectedBranchId: string;
  branches: Array<{ id: string; name: string }>;
  currency: string;
  timeZone?: string;
  storeName: string;
  storeAddress?: string | null;
  storePhone?: string | null;
  logoUrl?: string | null;
  todayRefundsTotal?: number;
  todayCashRefundsTotal?: number;
}) {
  const [sales, setSales] = React.useState<DailySaleEntry[]>(initialSales);
  const [selectedDate, setSelectedDate] = React.useState(initialDate);
  const [selectedBranchId, setSelectedBranchId] = React.useState(initialBranchId);
  const [syncing, setSyncing] = React.useState(false);
  const loadSeqRef = React.useRef(0);

  const branchNamesMap = React.useMemo(
    () => Object.fromEntries(branches.map((b) => [b.id, b.name])),
    [branches]
  );

  const loadDateSales = React.useCallback(
    async (targetDate: string, targetBranch: string, forceFull = false) => {
      if (!organizationId) return;
      const seq = ++loadSeqRef.current;
      const cacheKey = `sales:${organizationId}:${targetBranch}:${targetDate}`;
      const cached = await idbGet<DailySaleEntry[]>(cacheKey);
      if (seq !== loadSeqRef.current) return;

      const todayStr = new Date().toLocaleDateString('en-CA', { timeZone });

      if (cached && !forceFull) {
        setSales(cached);
        setSelectedDate(targetDate);
        setSelectedBranchId(targetBranch);
        window.history.replaceState(null, '', buildUrl(targetDate, targetBranch));

        // Past dates: 0 bytes from Supabase!
        if (targetDate !== todayStr) return;

        // Today: delta sync only bills created/edited after latest cached bill (~2 KB)
        const latestCached = cached.reduce((max, s) => (s.created_at > max ? s.created_at : max), '');
        setSyncing(true);
        try {
          const res = await getDailySalesDeltaAction({
            organizationId,
            date: targetDate,
            branchId: targetBranch,
            timeZone,
            sinceIso: latestCached || null,
            branchNames: branchNamesMap,
          });
          if (seq !== loadSeqRef.current) return;
          const nextCount = res.sales.length > 0 ? new Set([...cached.map((s) => s.id), ...res.sales.map((s) => s.id)]).size : cached.length;
          if (typeof res.totalCount === 'number' && nextCount !== res.totalCount) {
            void loadDateSales(targetDate, targetBranch, true);
            return;
          }
          if (res.sales.length > 0) {
            const byId = new Map(cached.map((s) => [s.id, s]));
            for (const s of res.sales) byId.set(s.id, s);
            const merged = Array.from(byId.values()).sort((a, b) =>
              b.created_at.localeCompare(a.created_at)
            );
            // Re-number walk-ins chronologically across the full merged day so delta syncs never reset to 001
            let walkinSeq = 0;
            for (let i = merged.length - 1; i >= 0; i--) {
              const row = merged[i];
              if (!row.customer_label || row.customer_label.startsWith('Walk-in')) {
                walkinSeq += 1;
                merged[i] = {
                  ...row,
                  customer_label: `Walk-in-${String(walkinSeq).padStart(3, '0')}`,
                };
              }
            }
            setSales(merged);
            await idbSet(cacheKey, merged);
          }
        } finally {
          if (seq === loadSeqRef.current) setSyncing(false);
        }
        return;
      }

      // Uncached date or manual refresh: fetch full day once and cache in IndexedDB
      setSelectedDate(targetDate);
      setSelectedBranchId(targetBranch);
      window.history.replaceState(null, '', buildUrl(targetDate, targetBranch));
      setSyncing(true);
      try {
        const res = await getDailySalesDeltaAction({
          organizationId,
          date: targetDate,
          branchId: targetBranch,
          timeZone,
          sinceIso: null,
          branchNames: branchNamesMap,
        });
        if (seq !== loadSeqRef.current) return;
        setSales(res.sales);
        await idbSet(cacheKey, res.sales);
      } finally {
        if (seq === loadSeqRef.current) setSyncing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [organizationId, timeZone, branchNamesMap]
  );

  React.useEffect(() => {
    void loadDateSales(initialDate, initialBranchId, false);
  }, [initialDate, initialBranchId, loadDateSales]);

  const realtimeDebounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  useOrgRealtimeSync(organizationId || '', selectedBranchId, () => {
    if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
    realtimeDebounceRef.current = setTimeout(() => {
      void loadDateSales(selectedDate, selectedBranchId, true);
    }, 500);
  });
  React.useEffect(() => {
    return () => {
      if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
    };
  }, []);
  const router = useRouter();
  const pathname = usePathname();
  const [printingId, setPrintingId] = React.useState<string | null>(null);
  const [invoiceSearch, setInvoiceSearch] = React.useState('');
  const [paymentFilter, setPaymentFilter] = React.useState<string>('all');
  const [showCloseShift, setShowCloseShift] = React.useState(false);
  const [showPinGate, setShowPinGate] = React.useState(false);
  const [pinTarget, setPinTarget] = React.useState<'close_shift' | 'daily_total'>('close_shift');
  const [dailyTotalUnlocked, setDailyTotalUnlocked] = React.useState(false);
  const [pinInput, setPinInput] = React.useState('');
  const [pinError, setPinError] = React.useState<string | null>(null);
  const [pinBusy, setPinBusy] = React.useState(false);
  const [showSetPin, setShowSetPin] = React.useState(false);
  const [newManagerPin, setNewManagerPin] = React.useState('');

  const [openMenuId, setOpenMenuId] = React.useState<string | null>(null);
  const [voidTarget, setVoidTarget] = React.useState<DailySaleEntry | null>(null);
  const [voidReason, setVoidReason] = React.useState('Duplicate Bill');
  const [editInvoiceTarget, setEditInvoiceTarget] = React.useState<DailySaleEntry | null>(null);
  const [editInvoicePin, setEditInvoicePin] = React.useState('');
  const [editInvoiceError, setEditInvoiceError] = React.useState<string | null>(null);
  const [editInvoiceBusy, setEditInvoiceBusy] = React.useState(false);
  const [voidCustomNote, setVoidCustomNote] = React.useState('');
  const [voidPin, setVoidPin] = React.useState('');
  const [voidError, setVoidError] = React.useState<string | null>(null);
  const [voidBusy, setVoidBusy] = React.useState(false);

  const [editPayTarget, setEditPayTarget] = React.useState<DailySaleEntry | null>(null);
  const [editTenders, setEditTenders] = React.useState<Array<{ method: string; amount: string }>>([]);
  const [editPayPin, setEditPayPin] = React.useState('');
  const [editPayError, setEditPayError] = React.useState<string | null>(null);
  const [editPayBusy, setEditPayBusy] = React.useState(false);

  const [refundTarget, setRefundTarget] = React.useState<DailySaleEntry | null>(null);
  const [refundQtys, setRefundQtys] = React.useState<Record<number, number>>({});
  const [refundMethod, setRefundMethod] = React.useState<'cash' | 'card' | 'store_credit'>('cash');
  const [refundReason, setRefundReason] = React.useState('Customer Return / Exchange');
  const [refundPin, setRefundPin] = React.useState('');
  const [refundError, setRefundError] = React.useState<string | null>(null);
  const [refundBusy, setRefundBusy] = React.useState(false);
  const [openingCash, setOpeningCash] = React.useState<number>(0);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`stackies_shift_${selectedDate}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.openingCash === 'number') setOpeningCash(parsed.openingCash);
      }
    } catch {}
  }, [selectedDate]);

  const sumTender = React.useCallback(
    (methods: string[]) =>
      sales.reduce((sum, s) => {
        if (s.status === 'voided') return sum;
        if (Array.isArray(s.tenders) && s.tenders.length > 0) {
          const matching = s.tenders
            .filter((t) => methods.includes(t.tender_type))
            .reduce((tSum, t) => tSum + Number(t.amount || 0), 0);
          return sum + matching;
        }
        return methods.includes(s.payment_method) ? sum + Number(s.total || 0) : sum;
      }, 0),
    [sales]
  );

  const cashSales = sumTender(['cash']);
  const cardSales = sumTender(['card', 'external_card']);
  const bankTransferSales = sumTender(['bank_transfer']);
  const creditSales = sumTender(['credit']);
  const chequeSales = sumTender(['cheque']);
  const uberSales = sumTender(['uber']);
  const pickmeSales = sumTender(['pickme']);
  const loyaltyRedeemedTotal = sales
    .filter((r) => r.status !== 'voided')
    .reduce((s, r) => s + Number(r.loyalty_points_redeemed || 0), 0);
  const storeCreditUsedTotal = sales
    .filter((r) => r.status !== 'voided')
    .reduce((s, r) => s + Number(r.store_credit_used || 0), 0);
  const voidedSales = React.useMemo(
    () => sales.reduce((sum, s) => (s.status === 'voided' ? sum + Number(s.total || 0) : sum), 0),
    [sales]
  );
  const voidedCount = React.useMemo(
    () => sales.filter((s) => s.status === 'voided').length,
    [sales]
  );
  const voidedReceipts = React.useMemo(
    () =>
      sales
        .filter((s) => s.status === 'voided')
        .map((s) => formatInvoiceNumber(s.receipt_number)),
    [sales]
  );

  async function handleReprint(sale: DailySaleEntry) {
    setPrintingId(sale.id);
    const custom = getBillSettings(organizationId || storeName);
    const isBellaItalia = storeName.toLowerCase().includes('bella');
    const isUkSuper = storeName.toLowerCase().includes('uk');
    const resolvedAddress =
      custom.storeAddress ||
      storeAddress ||
      (isBellaItalia
        ? 'No 47 Pagoda Road, Nugegoda'
        : isUkSuper
        ? '272 Kotte Rd, Nugegoda'
        : undefined);
    const resolvedPhone =
      custom.storePhone ||
      storePhone ||
      (isBellaItalia ? '074 255 1725' : isUkSuper ? '078 381 7872 / 077 166 6661' : undefined);
    const resolvedLogo =
      custom.logoDataUrl ||
      logoUrl ||
      (typeof window !== 'undefined'
        ? isBellaItalia
          ? `${window.location.origin}/bella-italia-bw.png`
          : isUkSuper
          ? `${window.location.origin}/logos/uk-super-receipt.png`
          : undefined
        : undefined);
    try {
      await printThermalReceiptIframe(
        buildSaleReceiptPayload({
          organizationId,
          storeName,
          branchName: sale.branch_name || storeName,
          currency,
          receiptNumber: sale.receipt_number,
          createdAt: sale.created_at,
          lines: sale.items.map((item) => ({
            name: item.name,
            quantity: item.qty,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
          })),
          subtotal: Number(sale.subtotal || 0),
          discountAmount: Number(sale.discount_total || 0),
          loyaltyPointsRedeemed: Number(sale.loyalty_points_redeemed || 0),
          storeCreditUsed: Number(sale.store_credit_used || 0),
          total: Number(sale.total || 0),
          customerName: sale.customer_label,
          customerPhone: sale.customer_phone || undefined,
          paymentMethod: sale.payment_method,
          tenders: sale.tenders.map((t) => ({
            method: t.tender_type,
            amount: t.amount,
          })),
          cashTendered: sale.cash_tendered ?? undefined,
          changeDue: sale.change_due ?? undefined,
          providerInvoiceNumber: sale.provider_invoice_number || undefined,
          chequeNumber: sale.cheque_number || undefined,
          chequeBank: sale.cheque_bank || undefined,
          chequeDate: sale.cheque_date || undefined,
          fallbackAddress: storeAddress,
          fallbackPhone: storePhone,
          fallbackLogoUrl: logoUrl,
        })
      );
    } finally {
      setPrintingId(null);
    }
  }

  const totalRevenue = Math.max(
    0,
    sales.reduce((sum, s) => (s.status === 'voided' ? sum : sum + Number(s.total || 0)), 0) -
      todayRefundsTotal
  );
  const transactionCount = sales.length;

  const [isPending, startTransition] = React.useTransition();

  function addDays(dateStr: string, days: number): string {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
    return dt.toISOString().slice(0, 10);
  }

  function buildUrl(nextDate: string, nextBranch: string) {
    const params = new URLSearchParams();
    if (nextDate) params.set('date', nextDate);
    if (nextBranch && nextBranch !== 'all') params.set('branch', nextBranch);
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }

  function updateFilters(nextDate: string, nextBranch: string) {
    void loadDateSales(nextDate, nextBranch, false);
  }

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateFilters(addDays(selectedDate, -1), selectedBranchId);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateFilters(addDays(selectedDate, 1), selectedBranchId);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDate, selectedBranchId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-100 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Daily Sales Log</h2>
          <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-600">
            {sales.length}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="text-right">
            <p className="text-xs font-medium text-slate-500">Transactions</p>
            <p className="text-lg font-semibold text-slate-900">{transactionCount}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-slate-500">Daily Total</p>
            <div className="flex items-center justify-end gap-1.5">
              <p className="text-lg font-semibold text-slate-900">
                {dailyTotalUnlocked ? formatCurrency(totalRevenue, currency) : '••••••'}
              </p>
              {!dailyTotalUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    setPinTarget('daily_total');
                    setPinInput('');
                    setPinError(null);
                    setShowSetPin(false);
                    setShowPinGate(true);
                  }}
                  aria-label="Reveal Daily Total"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 w-full">
          <div className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50/60 px-1">
            <button
              type="button"
              onClick={() => updateFilters(addDays(selectedDate, -1), selectedBranchId)}
              disabled={isPending}
              title="Previous day (Left Arrow)"
              aria-label="Previous day"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-50 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              id="sales-log-date"
              type="date"
              aria-label="Date"
              value={selectedDate}
              onChange={(e) => updateFilters(e.target.value, selectedBranchId)}
              className="h-8 bg-transparent px-2 text-sm font-medium text-slate-800 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => updateFilters(addDays(selectedDate, 1), selectedBranchId)}
              disabled={isPending}
              title="Next day (Right Arrow)"
              aria-label="Next day"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-50 transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadDateSales(selectedDate, selectedBranchId, true)}
            disabled={isPending || syncing}
            title="Sync sales from server"
            aria-label="Sync sales"
            className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50/60 text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`h-4 w-4 ${isPending || syncing ? 'animate-spin' : ''}`} />
          </button>

          <input
            id="sales-log-invoice"
            type="search"
            aria-label="Search receipt or customer"
            placeholder="Search receipt or customer..."
            value={invoiceSearch}
            onChange={(e) => setInvoiceSearch(e.target.value)}
            className="h-10 w-56 rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
            {([
              ['all', 'All'],
              ['cash', 'Cash'],
              ['card', 'Card'],
              ['credit', 'Credit'],
              ['uber', 'Uber'],
              ['pickme', 'PickMe'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPaymentFilter(key)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
                  paymentFilter === key
                    ? 'bg-sky-500 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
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

      </div>

      {showCloseShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Close Shift Summary ({selectedDate})</h3>
              <button
                type="button"
                onClick={() => setShowCloseShift(false)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-600 font-medium">Starting Balance (Locked)</span>
                <span className="font-bold font-mono text-slate-900">{formatCurrency(openingCash, currency)}</span>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <span className="text-slate-600">Cash Sales</span>
                <span className="font-semibold font-mono text-slate-900">{formatCurrency(cashSales, currency)}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2">
                <span className="font-semibold text-emerald-900">Cash in Drawer</span>
                <span className="font-bold font-mono text-emerald-900">{formatCurrency(openingCash + cashSales, currency)}</span>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <span className="text-slate-600">Card Sales</span>
                <span className="font-semibold font-mono text-slate-900">{formatCurrency(cardSales, currency)}</span>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <span className="text-slate-600">Account Transfer</span>
                <span className="font-semibold font-mono text-slate-900">{formatCurrency(bankTransferSales, currency)}</span>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <span className="text-slate-600">Credit Sales</span>
                <span className="font-semibold font-mono text-slate-900">{formatCurrency(creditSales, currency)}</span>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <span className="text-slate-600">Cheque Sales</span>
                <span className="font-semibold font-mono text-slate-900">{formatCurrency(chequeSales, currency)}</span>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <span className="text-slate-600">Uber Sales</span>
                <span className="font-semibold font-mono text-slate-900">{formatCurrency(uberSales, currency)}</span>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <span className="text-slate-600">PickMe Sales</span>
                <span className="font-semibold font-mono text-slate-900">{formatCurrency(pickmeSales, currency)}</span>
              </div>
              <div className="flex items-center justify-between bg-rose-50/70 px-3 py-1">
                <span className="text-rose-700">
                  Voided Sales (Excluded · {voidedCount} {voidedCount === 1 ? 'bill' : 'bills'})
                </span>
                <span className="font-semibold font-mono text-rose-700">{formatCurrency(voidedSales, currency)}</span>
              </div>
              {todayRefundsTotal > 0 && (
                <div className="flex items-center justify-between bg-purple-50/70 px-3 py-1">
                  <span className="text-purple-700">Refunds (Deducted)</span>
                  <span className="font-semibold font-mono text-purple-700">
                    -{formatCurrency(todayRefundsTotal, currency)}
                  </span>
                </div>
              )}
              {loyaltyRedeemedTotal > 0 && (
                <div className="flex items-center justify-between bg-sky-50/70 px-3 py-1">
                  <span className="text-sky-700">Loyalty Redeemed</span>
                  <span className="font-semibold font-mono text-sky-700">{formatCurrency(loyaltyRedeemedTotal, currency)}</span>
                </div>
              )}
              {storeCreditUsedTotal > 0 && (
                <div className="flex items-center justify-between bg-sky-50/70 px-3 py-1">
                  <span className="text-sky-700">Store Credit Used</span>
                  <span className="font-semibold font-mono text-sky-700">{formatCurrency(storeCreditUsedTotal, currency)}</span>
                </div>
              )}
              <div className="flex items-center justify-between bg-slate-50 px-3 py-1.5 font-bold">
                <span className="text-slate-800">Total Sales</span>
                <span className="font-mono text-brand-blue">{formatCurrency(totalRevenue, currency)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setShowCloseShift(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const closedAt = new Date().toISOString();
                  try {
                    window.localStorage.setItem(
                      `stackies_shift_${selectedDate}`,
                      JSON.stringify({ openingCash, closed: true, closedAt })
                    );
                  } catch {}
                  setShowCloseShift(false);
                  const custom = getBillSettings(organizationId || storeName);
                  const isBellaItalia = storeName.toLowerCase().includes('bella');
                  const isUkSuper = storeName.toLowerCase().includes('uk');
                  void printShiftClosingBill({
                    storeName,
                    storeAddress:
                      custom.storeAddress ||
                      storeAddress ||
                      (isBellaItalia ? 'No 47 Pagoda Road, Nugegoda' : isUkSuper ? '272 Kotte Rd, Nugegoda' : undefined),
                    storePhone:
                      custom.storePhone ||
                      storePhone ||
                      (isBellaItalia ? '074 255 1725' : isUkSuper ? '078 381 7872 / 077 166 6661' : undefined),
                    logoUrl:
                      custom.logoDataUrl ||
                      logoUrl ||
                      (typeof window !== 'undefined'
                        ? isBellaItalia
                          ? `${window.location.origin}/bella-italia-bw.png`
                          : isUkSuper
                          ? `${window.location.origin}/logos/uk-super-receipt.png`
                          : undefined
                        : undefined),
                    dateLabel: selectedDate,
                    closedAt,
                    currency,
                    transactionCount,
                    openingCash,
                    cashSales,
                    cashInDrawer: openingCash + cashSales,
                    cardSales,
                    bankTransferSales,
                    creditSales,
                    chequeSales,
                    uberSales,
                    pickmeSales,
                    voidedSales,
                    voidedCount,
                    voidedReceipts,
                    totalSales: totalRevenue,
                    bottomMarginMm: custom.bottomMarginMm,
                  });
                }}
                className="rounded-lg bg-brand-blue px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-blue/90"
              >
                Confirm Close Shift
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-sky-100 bg-white p-2 shadow-2xs">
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
              <thead className="sr-only">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Customer</th>
                  {branches.length > 1 && <th className="px-4 py-3">Branch</th>}
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Subtotal</th>
                  <th className="px-4 py-3 text-right">Tax</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales
                  .filter((sale) => {
                    if (paymentFilter !== 'all') {
                      const matchesMethod =
                        sale.payment_method === paymentFilter ||
                        sale.tenders?.some((t) => t.tender_type === paymentFilter);
                      if (!matchesMethod) return false;
                    }
                    const q = invoiceSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      formatInvoiceNumber(sale.receipt_number).toLowerCase().includes(q) ||
                      sale.receipt_number.toLowerCase().includes(q) ||
                      sale.customer_label.toLowerCase().includes(q)
                    );
                  })
                  .map((sale) => (
                  <tr key={sale.id} className="hover:bg-sky-50/40 transition">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatTime(sale.created_at, timeZone)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      <span>{formatInvoiceNumber(sale.receipt_number)}</span>
                      {sale.status === 'voided' && (
                        <span
                          title={sale.void_reason || 'Voided'}
                          className="ml-2 inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700"
                        >
                          Voided
                        </span>
                      )}
                      {sale.payment_edited_at && sale.status !== 'voided' && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                          Edited
                        </span>
                      )}
                      {(sale.refunded_amount ?? 0) > 0 && sale.status !== 'voided' && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-purple-700">
                          Partial Refund
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">{sale.customer_label}</td>
                    {branches.length > 1 && (
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{sale.branch_name || '—'}</td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {formatPaymentMethod(sale.payment_method)}
                      {sale.provider_invoice_number && (
                        <span className="ml-1.5 text-xs font-mono text-slate-500">
                          (#{sale.provider_invoice_number})
                        </span>
                      )}
                      {sale.cheque_number && (
                        <span className="ml-1.5 text-xs font-mono text-slate-500">
                          (Chq #{sale.cheque_number})
                        </span>
                      )}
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
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="relative inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleReprint(sale)}
                          disabled={printingId === sale.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
                        >
                          <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                          {printingId === sale.id ? 'Printing...' : 'Reprint'}
                        </button>
                        {sale.status !== 'voided' && (
                          <button
                            type="button"
                            onClick={() => setOpenMenuId((cur) => (cur === sale.id ? null : sale.id))}
                            aria-label="Order actions"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                        )}
                        {openMenuId === sale.id && (
                          <div className="absolute right-0 top-9 z-30 w-44 rounded-xl border border-slate-200 bg-white py-1 text-left shadow-lg">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setEditInvoiceTarget(sale);
                                setEditInvoicePin('');
                                setEditInvoiceError(null);
                              }}
                              className="block w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Edit Invoice
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setRefundTarget(sale);
                                setRefundQtys({});
                                setRefundMethod('cash');
                                setRefundReason('Customer Return / Exchange');
                                setRefundPin('');
                                setRefundError(null);
                              }}
                              className="block w-full px-3 py-2 text-left text-xs font-medium text-purple-700 hover:bg-purple-50"
                            >
                              Refund / Return Item
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setVoidTarget(sale);
                                setVoidReason('Duplicate Bill');
                                setVoidCustomNote('');
                                setVoidPin('');
                                setVoidError(null);
                              }}
                              className="block w-full px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              Void Order
                            </button>
                            <button
                              type="button"
                              onClick={() => setOpenMenuId(null)}
                              className="block w-full border-t border-slate-100 px-3 py-2 text-left text-xs font-medium text-slate-500 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {/* Manager PIN Gate for Close Shift */}
      {showPinGate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Branch Manager PIN Required</h3>
              <button
                type="button"
                onClick={() => setShowPinGate(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                Close
              </button>
            </div>
            {pinError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {pinError}
              </div>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPinError(null);
                setPinBusy(true);
                const res = await verifyManagerPinAction({ organizationId: organizationId || '', pin: pinInput });
                setPinBusy(false);
                if (!res.ok) {
                  setPinError(res.error || 'Invalid PIN');
                  return;
                }
                setShowPinGate(false);
                if (pinTarget === 'daily_total') {
                  setDailyTotalUnlocked(true);
                } else {
                  setShowCloseShift(true);
                }
              }}
              className="space-y-3"
            >
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter Manager PIN (4-6 digits)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tracking-widest focus:border-brand-blue focus:outline-none"
              />
              <button
                type="submit"
                disabled={pinBusy}
                className="w-full rounded-lg bg-brand-blue py-2 text-xs font-semibold text-white hover:bg-brand-blue/90 disabled:opacity-60"
              >
                {pinBusy ? 'Verifying...' : 'Unlock Sales Balance'}
              </button>
            </form>

            <div className="border-t border-slate-200 pt-2">
              <button
                type="button"
                onClick={() => setShowSetPin((v) => !v)}
                className="text-xs font-semibold text-brand-blue hover:underline"
              >
                {showSetPin ? 'Hide Set Manager PIN' : 'Set / Change My Manager PIN'}
              </button>
              {showSetPin && (
                <div className="mt-2 flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={newManagerPin}
                    onChange={(e) => setNewManagerPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="New 4-6 digit PIN"
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await setMyManagerPinAction({ organizationId: organizationId || '', pin: newManagerPin });
                      if (!res.ok) {
                        setPinError(res.error || 'Could not set PIN');
                      } else {
                        setPinError(null);
                        setNewManagerPin('');
                        setShowSetPin(false);
                      }
                    }}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Save PIN
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Void Order Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Void Order {formatInvoiceNumber(voidTarget.receipt_number)}
            </h3>
            {voidError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {voidError}
              </div>
            )}
            <div className="space-y-2 text-xs">
              <label className="block font-semibold text-slate-600">Void Reason *</label>
              <select
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="Duplicate Bill">Duplicate Bill</option>
                <option value="Customer Cancelled">Customer Cancelled</option>
                <option value="Wrong Item / Quantity">Wrong Item / Quantity</option>
                <option value="Wrong Price / Discount">Wrong Price / Discount</option>
                <option value="Payment Failed">Payment Failed</option>
                <option value="Other">Other</option>
              </select>
              {voidReason === 'Other' && (
                <input
                  type="text"
                  value={voidCustomNote}
                  onChange={(e) => setVoidCustomNote(e.target.value)}
                  placeholder="Enter reason..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              )}
              <label className="block font-semibold text-slate-600">Branch Manager PIN *</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={voidPin}
                onChange={(e) => setVoidPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter Manager PIN"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tracking-widest"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={voidBusy}
                onClick={async () => {
                  setVoidError(null);
                  const finalReason = voidReason === 'Other' ? voidCustomNote.trim() : voidReason;
                  setVoidBusy(true);
                  const res = await voidSaleWithManagerPinAction({
                    organizationId: organizationId || '',
                    tenantSlug: pathname?.split('/')[2] || undefined,
                    saleId: voidTarget.id,
                    pin: voidPin,
                    reason: finalReason,
                  });
                  setVoidBusy(false);
                  if (!res.ok) {
                    setVoidError(res.error || 'Could not void order.');
                    return;
                  }
                  setSales((prev) => {
                    const updated = prev.map((s) =>
                      s.id === voidTarget.id ? { ...s, status: 'voided', void_reason: finalReason } : s
                    );
                    void idbSet(`sales:${organizationId}:${selectedBranchId}:${selectedDate}`, updated);
                    return updated;
                  });
                  if (organizationId) {
                    void idbSet(`catalog:${organizationId}:${selectedBranchId}`, []);
                    void idbSet(`catalog_sync:${organizationId}:${selectedBranchId}`, '');
                    void broadcastOrgSync(organizationId, { type: 'sale:changed', saleId: voidTarget.id });
                    if (res.productIds && res.productIds.length > 0) {
                      if (stackiesDb) {
                        void stackiesDb.inventory_balances.where('product_id').anyOf(res.productIds).delete();
                      }
                      void broadcastOrgSync(organizationId, { type: 'stock:updated', productIds: res.productIds });
                    }
                    if (res.customerId) {
                      void broadcastOrgSync(organizationId, { type: 'customer:updated', customerId: res.customerId });
                    }
                  }
                  setVoidTarget(null);
                }}
                className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {voidBusy ? 'Voiding...' : 'Confirm Void'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change / Split Payment Modal */}
      {editPayTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Change Payment · {formatInvoiceNumber(editPayTarget.receipt_number)}
            </h3>
            <p className="text-xs text-slate-500">
              Bill Total: <strong>{formatCurrency(Number(editPayTarget.total || 0), currency)}</strong>
            </p>
            {editPayError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {editPayError}
              </div>
            )}
            <div className="space-y-2">
              {editTenders.map((t, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={t.method}
                    onChange={(e) =>
                      setEditTenders((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, method: e.target.value } : row))
                      )
                    }
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Account Transfer</option>
                    <option value="credit">Credit</option>
                    <option value="cheque">Cheque</option>
                    <option value="uber">Uber</option>
                    <option value="pickme">PickMe</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    value={t.amount}
                    onChange={(e) =>
                      setEditTenders((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, amount: e.target.value } : row))
                      )
                    }
                    className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  {editTenders.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setEditTenders((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-xs font-semibold text-rose-600"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => setEditTenders((prev) => [...prev, { method: 'cash', amount: '0' }])}
                className="text-xs font-semibold text-brand-blue hover:underline"
              >
                + Add Split Payment
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Branch Manager PIN *</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={editPayPin}
                onChange={(e) => setEditPayPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter Manager PIN"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tracking-widest"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditPayTarget(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editPayBusy}
                onClick={async () => {
                  setEditPayError(null);
                  setEditPayBusy(true);
                  const res = await updateSalePaymentWithManagerPinAction({
                    organizationId: organizationId || '',
                    saleId: editPayTarget.id,
                    pin: editPayPin,
                    tenders: editTenders.map((t) => ({ method: t.method, amount: Number(t.amount || 0) })),
                  });
                  setEditPayBusy(false);
                  if (!res.ok) {
                    setEditPayError(res.error || 'Could not update payment.');
                    return;
                  }
                  setEditPayTarget(null);
                }}
                className="rounded-lg bg-brand-blue px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-blue/90 disabled:opacity-60"
              >
                {editPayBusy ? 'Saving...' : 'Save Payment'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Refund / Return Item Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Refund / Return · {formatInvoiceNumber(refundTarget.receipt_number)}
            </h3>
            {refundError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {refundError}
              </div>
            )}
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs border border-slate-200 rounded-lg p-2">
              {refundTarget.items.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between py-2 gap-2">
                  <div>
                    <p className="font-semibold text-slate-800">{it.name}</p>
                    <p className="text-[11px] text-slate-500">
                      Sold: {it.qty} × {formatCurrency(it.unitPrice, currency)}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={it.qty}
                    value={refundQtys[idx] ?? 0}
                    onChange={(e) =>
                      setRefundQtys((prev) => ({
                        ...prev,
                        [idx]: Math.max(0, Math.min(it.qty, Number(e.target.value || 0))),
                      }))
                    }
                    className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs text-right"
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block font-semibold text-slate-600">Refund Method</label>
                <select
                  value={refundMethod}
                  onChange={(e) => setRefundMethod(e.target.value as 'cash' | 'card' | 'store_credit')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="cash">Cash Refund</option>
                  <option value="card">Card Refund</option>
                  <option value="store_credit">Exchange / Store Credit</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600">Branch Manager PIN *</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={refundPin}
                  onChange={(e) => setRefundPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Manager PIN"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tracking-widest"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Reason *</label>
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={refundBusy}
                onClick={async () => {
                  setRefundError(null);
                  setRefundBusy(true);
                  const items = refundTarget.items
                    .map((it, idx) => ({
                      name: it.name,
                      sku: it.sku,
                      qty: refundQtys[idx] ?? 0,
                      unitPrice: it.unitPrice,
                    }))
                    .filter((it) => it.qty > 0);
                  const res = await refundSaleItemsWithManagerPinAction({
                    organizationId: organizationId || '',
                    tenantSlug: pathname?.split('/')[2] || undefined,
                    saleId: refundTarget.id,
                    pin: refundPin,
                    paymentMethod: refundMethod,
                    reason: refundReason,
                    items,
                  });
                  setRefundBusy(false);
                  if (!res.ok) {
                    setRefundError(res.error || 'Could not process refund.');
                    return;
                  }
                  if (stackiesDb) {
                    void stackiesDb.inventory_balances.clear();
                  }
                  if (organizationId) {
                    void idbSet(`catalog:${organizationId}:${selectedBranchId}`, []);
                    void idbSet(`catalog_sync:${organizationId}:${selectedBranchId}`, '');
                    void broadcastOrgSync(organizationId, { type: 'sale:changed', saleId: refundTarget.id });
                  }
                  setRefundTarget(null);
                }}
                className="rounded-lg bg-purple-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
              >
                {refundBusy ? 'Processing...' : 'Confirm Refund'}
              </button>
            </div>
          </div>
        </div>
      )}
      {editInvoiceTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Edit Invoice · {formatInvoiceNumber(editInvoiceTarget.receipt_number)}
            </h3>
            <p className="text-xs text-slate-500">Enter Branch Manager PIN to open this invoice in POS.</p>
            {editInvoiceError && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{editInvoiceError}</div>
            )}
            <input
              type="password"
              inputMode="numeric"
              value={editInvoicePin}
              onChange={(e) => setEditInvoicePin(e.target.value)}
              placeholder="Branch Manager PIN"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-blue"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditInvoiceTarget(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editInvoiceBusy}
                onClick={async () => {
                  setEditInvoiceError(null);
                  setEditInvoiceBusy(true);
                  const res = await verifyManagerPinAction({
                    organizationId: organizationId || '',
                    pin: editInvoicePin,
                  });
                  setEditInvoiceBusy(false);
                  if (!res.ok) {
                    setEditInvoiceError(res.error || 'Invalid Branch Manager PIN.');
                    return;
                  }
                  const slug = pathname?.split('/')[2] || '';
                  const targetId = editInvoiceTarget.id;
                  setEditInvoiceTarget(null);
                  if (slug) {
                    router.push(`/w/${encodeURIComponent(slug)}/retail?editSaleId=${encodeURIComponent(targetId)}`);
                  }
                }}
                className="rounded-lg bg-brand-blue px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-blue/90 disabled:opacity-60"
              >
                {editInvoiceBusy ? 'Verifying...' : 'Open in POS'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

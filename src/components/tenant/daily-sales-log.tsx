'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Printer, Receipt } from 'lucide-react';
import { formatInvoiceNumber, printShiftClosingBill, printThermalReceiptIframe } from '../../lib/hardware/escpos-bridge';
import { getBillSettings } from '../../lib/hardware/bill-settings';

export type DailySaleEntry = {
  id: string;
  receipt_number: string;
  status?: string | null;
  customer_label: string;
  customer_phone?: string | null;
  payment_method: string;
  subtotal: number;
  discount_total?: number;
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
  sales,
  selectedDate,
  selectedBranchId,
  branches,
  currency,
  timeZone = 'Asia/Colombo',
  storeName,
  storeAddress,
  storePhone,
  logoUrl,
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
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [printingId, setPrintingId] = React.useState<string | null>(null);
  const [invoiceSearch, setInvoiceSearch] = React.useState('');
  const [showCloseShift, setShowCloseShift] = React.useState(false);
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
      await printThermalReceiptIframe({
        storeName,
        branchName: sale.branch_name || storeName,
        storeAddress: resolvedAddress,
        storePhone: resolvedPhone,
        logoUrl: resolvedLogo,
        bottomMarginMm: custom.bottomMarginMm,
        receiptNumber: sale.receipt_number,
        createdAt: sale.created_at,
        currency,
        lines: sale.items.map((item) => ({
          name: item.name,
          quantity: item.qty,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
        })),
        subtotal: Number(sale.subtotal || 0),
        discountAmount: Number(sale.discount_total || 0),
        total: Number(sale.total || 0),
        customerName: sale.customer_label,
        customerPhone: sale.customer_phone || undefined,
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
      });
    } finally {
      setPrintingId(null);
    }
  }

  const totalRevenue = sales.reduce(
    (sum, s) => (s.status === 'voided' ? sum : sum + Number(s.total || 0)),
    0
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
    startTransition(() => {
      router.push(buildUrl(nextDate, nextBranch));
    });
  }

  React.useEffect(() => {
    if (!selectedDate) return;
    router.prefetch(buildUrl(addDays(selectedDate, -1), selectedBranchId));
    router.prefetch(buildUrl(addDays(selectedDate, 1), selectedBranchId));
  }, [selectedDate, selectedBranchId]);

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
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1">
            <label htmlFor="sales-log-date" className="block text-xs font-medium text-slate-600">
              Date
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => updateFilters(addDays(selectedDate, -1), selectedBranchId)}
                disabled={isPending}
                title="Previous day (Left Arrow)"
                aria-label="Previous day"
                className="h-10 w-9 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                id="sales-log-date"
                type="date"
                value={selectedDate}
                onChange={(e) => updateFilters(e.target.value, selectedBranchId)}
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-brand-blue focus:outline-none"
              />
              <button
                type="button"
                onClick={() => updateFilters(addDays(selectedDate, 1), selectedBranchId)}
                disabled={isPending}
                title="Next day (Right Arrow)"
                aria-label="Next day"
                className="h-10 w-9 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="sales-log-invoice" className="block text-xs font-medium text-slate-600">
              Scan Receipt Barcode / Invoice #
            </label>
            <input
              id="sales-log-invoice"
              type="search"
              placeholder="Scan INV-261203-001..."
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              className="h-10 w-56 rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900 focus:border-brand-blue focus:outline-none"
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
          <button
            type="button"
            onClick={() => setShowCloseShift(true)}
            className="h-10 rounded-lg bg-brand-blue px-4 text-xs font-semibold text-white hover:bg-brand-blue/90 transition cursor-pointer"
          >
            Close Shift
          </button>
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
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales
                  .filter((sale) => {
                    const q = invoiceSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      formatInvoiceNumber(sale.receipt_number).toLowerCase().includes(q) ||
                      sale.receipt_number.toLowerCase().includes(q) ||
                      sale.customer_label.toLowerCase().includes(q)
                    );
                  })
                  .map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatTime(sale.created_at, timeZone)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      <span>{formatInvoiceNumber(sale.receipt_number)}</span>
                      {sale.status === 'voided' && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700">
                          Voided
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
                      <button
                        type="button"
                        onClick={() => handleReprint(sale)}
                        disabled={printingId === sale.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
                      >
                        <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {printingId === sale.id ? 'Printing...' : 'Reprint'}
                      </button>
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

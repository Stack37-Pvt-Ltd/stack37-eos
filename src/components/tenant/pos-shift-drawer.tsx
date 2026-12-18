'use client';

import * as React from 'react';
import { Banknote, CheckCircle2, Lock, Printer, X } from 'lucide-react';
import { Button } from '../ui/button';
import { closePosShiftBlindAction, openPosShiftAction } from '../../lib/actions/stackies';
import { printShiftClosingBill } from '../../lib/hardware/escpos-bridge';
import { getBillSettings } from '../../lib/hardware/bill-settings';

export function PosShiftDrawer({
  organizationId,
  organizationName = 'Store',
  branchId,
  currency = 'LKR',
  initialShiftId = null,
  initialOpeningFloat,
  onShiftOpened,
  onShiftClosed,
  onClose,
}: {
  organizationId: string;
  organizationName?: string;
  branchId: string;
  currency?: string;
  initialShiftId?: string | null;
  initialOpeningFloat?: number;
  onShiftOpened?: (shiftId: string, openingFloat: number) => void;
  onShiftClosed?: () => void;
  onClose: () => void;
}) {
  const [shiftId, setShiftId] = React.useState<string | null>(initialShiftId);
  const [openingFloat, setOpeningFloat] = React.useState(
    initialOpeningFloat != null ? String(initialOpeningFloat) : '10000'
  );
  const [countedCash, setCountedCash] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [summary, setSummary] = React.useState<{
    expectedCash: number;
    countedCash: number;
    variance: number;
  } | null>(null);

  async function handleOpenShift(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await openPosShiftAction(organizationId, branchId, Number(openingFloat) || 0);
    setBusy(false);
    if (!res.success || !res.shiftId) {
      setError(res.error || 'Could not open shift.');
      return;
    }
    const floatVal = Number(openingFloat) || 0;
    setShiftId(res.shiftId);
    onShiftOpened?.(res.shiftId, floatVal);
  }

  function triggerShiftClosePrint(s: { expectedCash: number; countedCash: number; variance: number }) {
    const custom = getBillSettings(organizationId);
    const isBellaItalia = organizationName.toLowerCase().includes('bella');
    const isUkSuper = organizationName.toLowerCase().includes('uk');
    const nowIso = new Date().toISOString();
    void printShiftClosingBill({
      storeName: organizationName,
      storeAddress:
        custom.storeAddress ||
        (isBellaItalia ? 'No 47 Pagoda Road, Nugegoda' : isUkSuper ? '272 Kotte Rd, Nugegoda' : undefined),
      storePhone:
        custom.storePhone ||
        (isBellaItalia ? '074 255 1725' : isUkSuper ? '078 381 7872 / 077 166 6661' : undefined),
      logoUrl:
        custom.logoDataUrl ||
        (typeof window !== 'undefined'
          ? isBellaItalia
            ? `${window.location.origin}/bella-italia-bw.png`
            : isUkSuper
            ? `${window.location.origin}/logos/uk-super-receipt.png`
            : undefined
          : undefined),
      dateLabel: nowIso.slice(0, 10),
      closedAt: nowIso,
      currency,
      transactionCount: 0,
      openingCash: Number(openingFloat) || 0,
      cashSales: Math.max(0, s.expectedCash - (Number(openingFloat) || 0)),
      cashInDrawer: s.countedCash,
      cardSales: 0,
      uberSales: 0,
      pickmeSales: 0,
      totalSales: s.expectedCash,
      bottomMarginMm: custom.bottomMarginMm,
    });
  }

  async function handleCloseBlind(e: React.FormEvent) {
    e.preventDefault();
    if (!shiftId) return;
    setBusy(true);
    setError(null);
    const res = await closePosShiftBlindAction(shiftId, Number(countedCash) || 0);
    setBusy(false);
    if (!res.success || !res.summary) {
      setError(res.error || 'Could not close shift.');
      return;
    }
    setSummary(res.summary);
    onShiftClosed?.();
    triggerShiftClosePrint(res.summary);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/20 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-[460px] bg-white border border-[#E5E7EB] rounded-[12px] p-6 space-y-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-[#E5E7EB] pb-3">
          <div>
            <h3 className="text-[16px] font-semibold text-slate-900">Shift Cash Count (Blind Close)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Expected drawer cash stays hidden until you submit your physical count.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[6px] border border-[#E5E7EB] text-slate-500 inline-flex items-center justify-center"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {error && (
          <div className="rounded-[8px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </div>
        )}

        {summary ? (
          <div className="space-y-3">
            <div className="rounded-[8px] border border-emerald-200 bg-emerald-50/70 p-3 flex items-center gap-2 text-sm text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" strokeWidth={1.5} />
              <span className="font-medium">Shift Closed &amp; Z-Report Recorded</span>
            </div>
            <div className="divide-y divide-[#E5E7EB] text-sm border border-[#E5E7EB] rounded-[8px] px-3">
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Expected Drawer Cash</span>
                <span className="font-medium tabular-nums">{currency} {summary.expectedCash.toFixed(2)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-500">Your Physical Count</span>
                <span className="font-medium tabular-nums">{currency} {summary.countedCash.toFixed(2)}</span>
              </div>
              <div className="py-2.5 flex justify-between font-semibold">
                <span>Variance</span>
                <span className={`tabular-nums ${summary.variance === 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {currency} {summary.variance.toFixed(2)}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => triggerShiftClosePrint(summary)} className="w-full">
                <Printer className="w-4 h-4" strokeWidth={1.5} />
                <span>Print Closing Bill</span>
              </Button>
              <Button onClick={onClose} className="w-full">Done</Button>
            </div>
          </div>
        ) : !shiftId ? (
          <form onSubmit={handleOpenShift} className="space-y-4">
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Opening Cash Float ({currency})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
                className="w-full h-11 px-3.5 text-sm border border-[#E5E7EB] rounded-[8px] tabular-nums"
              />
            </div>
            <Button type="submit" isLoading={busy} className="w-full">
              <Banknote className="w-4 h-4" strokeWidth={1.5} />
              <span>Open Shift</span>
            </Button>
          </form>
        ) : (
          <form onSubmit={handleCloseBlind} className="space-y-4">
            <div className="rounded-[8px] border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" strokeWidth={1.5} />
              <span>Blind Count Active — Count the physical cash in your drawer and enter the total below.</span>
            </div>
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Physical Cash Counted ({currency})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={countedCash}
                onChange={(e) => setCountedCash(e.target.value)}
                placeholder="0.00"
                className="w-full h-11 px-3.5 text-sm border border-[#E5E7EB] rounded-[8px] tabular-nums"
              />
            </div>
            <Button type="submit" isLoading={busy} className="w-full">
              Submit Blind Count &amp; Close Shift
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

'use client';

import * as React from 'react';
import { Banknote, CheckCircle2, Lock, X } from 'lucide-react';
import { Button } from '../ui/button';
import { closePosShiftBlindAction, openPosShiftAction } from '../../lib/actions/stackies';

export function PosShiftDrawer({
  organizationId,
  branchId,
  currency = 'LKR',
  onClose,
}: {
  organizationId: string;
  branchId: string;
  currency?: string;
  onClose: () => void;
}) {
  const [shiftId, setShiftId] = React.useState<string | null>(null);
  const [openingFloat, setOpeningFloat] = React.useState('10000');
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
    setShiftId(res.shiftId);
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
            <Button onClick={onClose} className="w-full">Done</Button>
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

'use client';

import * as React from 'react';
import { CheckCircle2, Shield } from 'lucide-react';
import { Button } from '../ui/button';
import { getCountryTaxPack } from '../../lib/tax/country-tax-pack';
import { updateStackiesOrgSettingsAction } from '../../lib/actions/stackies';

export function StackiesStoreControlsPanel({
  organizationId,
  countryCode,
  canEdit,
}: {
  organizationId: string;
  countryCode?: string | null;
  canEdit: boolean;
}) {
  const taxPack = getCountryTaxPack(countryCode);
  const [vatRegistered, setVatRegistered] = React.useState(false);
  const [ssclRegistered, setSsclRegistered] = React.useState(false);
  const [taxInclusive, setTaxInclusive] = React.useState(true);
  const [creditEnabled, setCreditEnabled] = React.useState(false);
  const [creditMinOrders, setCreditMinOrders] = React.useState(3);
  const [cardMdr, setCardMdr] = React.useState('2.20');
  const [mainHelpline, setMainHelpline] = React.useState('');
  const [liveScale, setLiveScale] = React.useState(true);
  const [bottleReturn, setBottleReturn] = React.useState(true);
  const [mrpCeiling, setMrpCeiling] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [status, setStatus] = React.useState<{ ok: boolean; msg: string } | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || busy) return;
    setBusy(true);
    setStatus(null);
    const res = await updateStackiesOrgSettingsAction({
      organizationId,
      vatRegistered,
      ssclRegistered,
      taxInclusivePricing: taxInclusive,
      creditSalesEnabled: creditEnabled,
      creditMinCompletedOrders: creditMinOrders,
      cardMdrPercent: Number(cardMdr) || 0,
      periodLockDate: null,
      usdFxRate: null,
      mainHelpline: mainHelpline || null,
      storeWorkflowToggles: {
        live_scale: liveScale,
        bottle_return: bottleReturn,
        mrp_ceiling_enforced: mrpCeiling,
      },
    });
    setBusy(false);
    setStatus(
      res.success
        ? { ok: true, msg: 'Tax, credit, and counter toggles saved.' }
        : { ok: false, msg: res.error || 'Could not save settings.' }
    );
  }

  return (
    <form onSubmit={handleSave} className="mt-6 bg-white border border-[#E5E7EB] rounded-[12px] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">
            Universal Tax ({taxPack.countryName}), Credit Gate &amp; Counter Toggles
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Primary Owner only. Controls statutory tax rules, 3-order credit gate, and POS hardware options.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-slate-600">
          <Shield className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>{taxPack.countryCode} Tax Pack</span>
        </span>
      </div>

      {status && (
        <div
          className={`rounded-[8px] border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
            status.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {status.ok && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" strokeWidth={1.5} />}
          <span>{status.msg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div className="space-y-2.5 p-3.5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB]">
          <div className="font-medium text-slate-900 text-xs uppercase tracking-wider">Tax &amp; Credit Rules</div>
          <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
            <span className="text-[13px] text-slate-800">
              {taxPack.primaryTaxLabel} ({taxPack.primaryTaxRatePercent}%)
            </span>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={vatRegistered}
              onChange={(e) => setVatRegistered(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
          {taxPack.secondaryTaxLabel && (
            <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
              <span className="text-[13px] text-slate-800">
                {taxPack.secondaryTaxLabel} ({taxPack.secondaryTaxRatePercent}%)
              </span>
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={ssclRegistered}
                onChange={(e) => setSsclRegistered(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
          )}
          <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
            <span className="text-[13px] text-slate-800">Tax-Inclusive Shelf Pricing</span>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={taxInclusive}
              onChange={(e) => setTaxInclusive(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
            <span className="text-[13px] text-slate-800">Enable Customer Credit Accounts</span>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={creditEnabled}
              onChange={(e) => setCreditEnabled(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[13px] text-slate-700">Min Completed Orders for Credit</span>
            <input
              type="number"
              min={0}
              max={50}
              disabled={!canEdit}
              value={creditMinOrders}
              onChange={(e) => setCreditMinOrders(Number(e.target.value))}
              className="w-20 h-9 px-2 text-right border border-[#E5E7EB] rounded-[6px] bg-white tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-2.5 p-3.5 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB]">
          <div className="font-medium text-slate-900 text-xs uppercase tracking-wider">Counter &amp; Receipt Controls</div>
          <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
            <span className="text-[13px] text-slate-800">Live Weighing Scale on POS</span>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={liveScale}
              onChange={(e) => setLiveScale(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
            <span className="text-[13px] text-slate-800">Empty Bottle Deposit Return</span>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={bottleReturn}
              onChange={(e) => setBottleReturn(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
            <span className="text-[13px] text-slate-800">Enforce Maximum Retail Price (MRP)</span>
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={mrpCeiling}
              onChange={(e) => setMrpCeiling(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <span className="block text-[11px] text-slate-500 mb-1">Card MDR %</span>
              <input
                type="number"
                step="0.01"
                disabled={!canEdit}
                value={cardMdr}
                onChange={(e) => setCardMdr(e.target.value)}
                className="w-full h-9 px-2.5 border border-[#E5E7EB] rounded-[6px] bg-white tabular-nums"
              />
            </div>
            <div>
              <span className="block text-[11px] text-slate-500 mb-1">Receipt Main Helpline</span>
              <input
                type="tel"
                disabled={!canEdit}
                value={mainHelpline}
                onChange={(e) => setMainHelpline(e.target.value)}
                placeholder="011-2448800"
                className="w-full h-9 px-2.5 border border-[#E5E7EB] rounded-[6px] bg-white"
              />
            </div>
          </div>
        </div>
      </div>

      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" isLoading={busy}>
            Save Store &amp; Tax Controls
          </Button>
        </div>
      )}
    </form>
  );
}

'use client';

import * as React from 'react';
import { Lock, CheckCircle2 } from 'lucide-react';
import { setMyManagerPinAction } from '../../lib/actions/sales-manager';

export function ManagerPinSettingsCard({
  organizationId,
  role,
}: {
  organizationId: string;
  role: string;
}) {
  const allowed = ['owner', 'admin', 'branch_manager'].includes(role.toLowerCase());
  const [pin, setPin] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  if (!allowed) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
      <div className="flex items-center gap-2">
        <Lock className="h-4 w-4 text-brand-blue" />
        <h2 className="text-sm font-bold text-slate-900">Branch Manager PIN</h2>
      </div>
      <p className="text-xs text-slate-500">
        Set a 4–6 digit Manager PIN to unlock Sales Balance, Close Shift, Void Order, and Change Payment.
      </p>
      {notice && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            notice.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {notice.text}
        </div>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setNotice(null);
          setBusy(true);
          const res = await setMyManagerPinAction({ organizationId, pin });
          setBusy(false);
          if (!res.ok) {
            setNotice({ kind: 'error', text: res.error || 'Could not save Manager PIN.' });
            return;
          }
          setPin('');
          setNotice({ kind: 'success', text: 'Manager PIN saved successfully.' });
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          required
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="Enter 4–6 digit PIN"
          className="h-10 w-52 rounded-lg border border-slate-300 px-3 text-sm tracking-widest focus:border-brand-blue focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-blue px-4 text-xs font-semibold text-white hover:bg-brand-blue/90 disabled:opacity-60"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {busy ? 'Saving...' : 'Save Manager PIN'}
        </button>
      </form>
    </div>
  );
}

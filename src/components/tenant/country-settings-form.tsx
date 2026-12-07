'use client';

import * as React from 'react';
import { Globe, Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { COUNTRY_TIMEZONE_OPTIONS, resolveBusinessTimezone } from '../../lib/localization/timezone';
import { updateOrganizationCountryAction } from '../../lib/actions/organization';

export function CountrySettingsForm({
  organizationId,
  initialCountryCode,
}: {
  organizationId: string;
  initialCountryCode?: string | null;
}) {
  const router = useRouter();
  const [countryCode, setCountryCode] = React.useState((initialCountryCode || 'LK').toUpperCase());
  const [busy, setBusy] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const selectedTimezone = resolveBusinessTimezone(countryCode);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const res = await updateOrganizationCountryAction(organizationId, countryCode);
    setBusy(false);
    if (!res.success) {
      setError(res.error || 'Could not save business country.');
      return;
    }
    setSaved(true);
    router.refresh();
    setTimeout(() => setSaved(false), 3000);
  }

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-50 border border-blue-200/60 flex items-center justify-center">
            <Globe className="h-5 w-5 text-blue-600" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Business Country &amp; Timezone</h2>
            <p className="text-xs text-slate-500">
              Sales Log dates and daily invoice rollover follow your selected country&apos;s local time.
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4 max-w-md">
        <div className="space-y-1.5">
          <label htmlFor="business-country" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Country
          </label>
          <select
            id="business-country"
            value={countryCode}
            onChange={(e) => {
              setCountryCode(e.target.value);
              setSaved(false);
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
          >
            {COUNTRY_TIMEZONE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label} ({opt.timezone})
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-500">
            Active timezone: <span className="font-mono font-semibold text-slate-700">{selectedTimezone}</span>
          </p>
        </div>

        {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {busy ? 'Saving...' : 'Save Country & Timezone'}
          </button>
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <Check className="h-3.5 w-3.5" />
              Saved
            </span>
          )}
        </div>
      </form>
    </section>
  );
}

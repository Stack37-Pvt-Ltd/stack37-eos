'use client';

import * as React from 'react';
import { Monitor, Upload, Trash2, Check } from 'lucide-react';
import { getCustomerDisplaySettings, saveCustomerDisplaySettings } from '../../lib/hardware/display-settings';

export function CustomerDisplaySettingsForm({ tenantSlug }: { tenantSlug: string }) {
  const [pin, setPin] = React.useState('1234');
  const [logoDataUrl, setLogoDataUrl] = React.useState('');
  const [welcomeText, setWelcomeText] = React.useState('Welcome!');
  const [saved, setSaved] = React.useState(false);
  const [pinError, setPinError] = React.useState('');

  React.useEffect(() => {
    const current = getCustomerDisplaySettings(tenantSlug);
    setPin(current.pin);
    setLogoDataUrl(current.logoDataUrl);
    setWelcomeText(current.welcomeText);
  }, [tenantSlug]);

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
        setSaved(false);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin)) {
      setPinError('PIN must be exactly 4 digits (e.g. 1234).');
      return;
    }
    setPinError('');
    saveCustomerDisplaySettings(tenantSlug, {
      pin,
      logoDataUrl,
      welcomeText,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200/60 flex items-center justify-center">
            <Monitor className="h-5 w-5 text-emerald-600" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Customer Display Settings</h2>
            <p className="text-xs text-slate-500">
              Set the 4-digit access PIN (default: 1234), display logo, and welcome message.
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5 max-w-2xl">
        {/* Display Logo */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Customer Display Logo
          </label>
          <div className="flex items-center gap-4">
            {logoDataUrl ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 flex items-center justify-center">
                <img
                  src={logoDataUrl}
                  alt="Customer display logo preview"
                  className="max-h-16 max-w-40 object-contain"
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-400">
                No custom logo
              </div>
            )}
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer transition-colors">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Logo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              {logoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoDataUrl('');
                    setSaved(false);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 4-digit PIN */}
        <div className="space-y-1.5">
          <label htmlFor="display-pin" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Access PIN (4 Digits)
          </label>
          <input
            id="display-pin"
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPin(digits);
              setPinError('');
              setSaved(false);
            }}
            placeholder="1234"
            className="w-36 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
          />
          {pinError && <p className="text-xs text-rose-600 font-medium">{pinError}</p>}
          <p className="text-[11px] text-slate-500">
            Required to open the Customer Display screen (default: 1234).
          </p>
        </div>

        {/* Welcome Text */}
        <div className="space-y-1.5">
          <label htmlFor="display-welcome" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Idle Welcome Message
          </label>
          <input
            id="display-welcome"
            type="text"
            value={welcomeText}
            onChange={(e) => {
              setWelcomeText(e.target.value);
              setSaved(false);
            }}
            placeholder="Welcome!"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            Save Display Settings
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

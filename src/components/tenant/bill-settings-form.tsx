'use client';

import * as React from 'react';
import { Upload, Trash2, Check, Plus, X } from 'lucide-react';
import { getBillSettings, saveBillSettings } from '../../lib/hardware/bill-settings';

export function BillSettingsForm({
  organizationId,
  organizationName = '',
  defaultAddress = '',
  defaultPhone = '',
}: {
  organizationId: string;
  organizationName?: string;
  defaultAddress?: string;
  defaultPhone?: string;
}) {
  const [logoDataUrl, setLogoDataUrl] = React.useState('');
  const [showStoreNameWithLogo, setShowStoreNameWithLogo] = React.useState(false);
  const [storeAddress, setStoreAddress] = React.useState('');
  const [phoneNumbers, setPhoneNumbers] = React.useState<string[]>(['']);
  const [bottomMarginMm, setBottomMarginMm] = React.useState(24);
  const [saved, setSaved] = React.useState(false);

  React.useEffect(() => {
    const current = getBillSettings(organizationId);
    const lowerName = organizationName.toLowerCase();
    const isBellaItalia = lowerName.includes('bella');
    const isUkSuper = lowerName.includes('uk');

    const fallbackLogo = isBellaItalia
      ? `${window.location.origin}/bella-italia-bw.png`
      : isUkSuper
      ? `${window.location.origin}/logos/uk-super-receipt.png`
      : '';
    const fallbackAddress = isBellaItalia
      ? 'No 47 Pagoda Road, Nugegoda'
      : isUkSuper
      ? '272 Kotte Rd, Nugegoda'
      : defaultAddress;
    const fallbackPhone = isBellaItalia
      ? '074 255 1725'
      : isUkSuper
      ? '078 381 7872 / 077 166 6661'
      : defaultPhone;

    const resolvedPhoneStr = current.storePhone || fallbackPhone;
    const parsedPhones = resolvedPhoneStr
      .split('/')
      .map((p) => p.trim())
      .filter(Boolean);

    setLogoDataUrl(current.logoDataUrl || fallbackLogo);
    setShowStoreNameWithLogo(
      typeof current.showStoreNameWithLogo === 'boolean' ? current.showStoreNameWithLogo : isBellaItalia
    );
    setStoreAddress(current.storeAddress || fallbackAddress);
    setPhoneNumbers(parsedPhones.length > 0 ? parsedPhones : ['']);
    setBottomMarginMm(current.bottomMarginMm);
  }, [organizationId, organizationName, defaultAddress, defaultPhone]);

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
    const joinedPhones = phoneNumbers
      .map((p) => p.trim())
      .filter(Boolean)
      .join(' / ');
    saveBillSettings(organizationId, {
      logoDataUrl,
      showStoreNameWithLogo,
      storeAddress,
      storePhone: joinedPhones,
      bottomMarginMm,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-sm">

      <form onSubmit={handleSave} className="space-y-5 max-w-2xl">
        {/* Logo Upload */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Receipt Logo
          </label>
          <p className="text-xs text-slate-500">
            Recommended: <strong>Black &amp; white</strong> PNG or JPG for crisp thermal printing.
          </p>
          <div className="flex items-center gap-4">
            {logoDataUrl ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 flex items-center justify-center">
                <img
                  src={logoDataUrl}
                  alt="Receipt logo preview"
                  className="max-h-16 max-w-40 object-contain grayscale contrast-200"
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
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showStoreNameWithLogo}
                onChange={(e) => {
                  setShowStoreNameWithLogo(e.target.checked);
                  setSaved(false);
                }}
                className="h-3.5 w-3.5 rounded border-slate-300 text-brand-blue"
              />
              Show shop name below logo
            </label>
          </div>
        </div>

        {/* Store Address */}
        <div className="space-y-1.5">
          <label htmlFor="bill-store-address" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Address on Bill
          </label>
          <input
            id="bill-store-address"
            type="text"
            value={storeAddress}
            onChange={(e) => {
              setStoreAddress(e.target.value);
              setSaved(false);
            }}
            placeholder="e.g. 123 Main Street, City"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
          />
        </div>

        {/* Store Phone Numbers */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Phone Number(s) on Bill
            </label>
            <button
              type="button"
              onClick={() => {
                setPhoneNumbers((prev) => [...prev, '']);
                setSaved(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Number</span>
            </button>
          </div>
          <div className="space-y-2">
            {phoneNumbers.map((num, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={num}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPhoneNumbers((prev) => prev.map((item, i) => (i === idx ? val : item)));
                    setSaved(false);
                  }}
                  placeholder="e.g. +94 11 000 0000"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
                {phoneNumbers.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhoneNumbers((prev) => prev.filter((_, i) => i !== idx));
                      setSaved(false);
                    }}
                    aria-label="Remove phone number"
                    className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Margin */}
        <div className="space-y-1.5">
          <label htmlFor="bill-bottom-margin" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Bottom Feed Margin (cm)
          </label>
          <input
            id="bill-bottom-margin"
            type="number"
            min={-6}
            max={10}
            step={0.1}
            value={Number((bottomMarginMm / 10).toFixed(1))}
            onChange={(e) => {
              setBottomMarginMm(Math.round(Number(e.target.value) * 10));
              setSaved(false);
            }}
            className="w-32 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
          />
          <p className="text-[11px] text-slate-500">
            Extra paper feed below the barcode so the printer&apos;s tear bar never cuts through it (default: 2.4 cm; supports negative values).
          </p>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            Save Bill Settings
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

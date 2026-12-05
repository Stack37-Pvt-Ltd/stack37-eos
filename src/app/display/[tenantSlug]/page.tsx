'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '../../../lib/supabase/client';
import { getCustomerDisplaySettings } from '../../../lib/hardware/display-settings';

type DisplayPayload = {
  storeName?: string;
  currency?: string;
  lines?: Array<{ name: string; quantity: number; unitPrice: number; lineTotal: number }>;
  subtotal?: number;
  discountAmount?: number;
  total?: number;
  status?: 'idle' | 'scanning' | 'completed';
  receiptNumber?: string;
};

export default function PublicCustomerDisplayPage() {
  const params = useParams<{ tenantSlug: string }>();
  const slug = params?.tenantSlug || 'store';
  const [data, setData] = React.useState<DisplayPayload>({
    status: 'idle',
    lines: [],
    total: 0,
    currency: 'LKR',
  });
  const [unlocked, setUnlocked] = React.useState(false);
  const [pinInput, setPinInput] = React.useState('');
  const [pinError, setPinError] = React.useState('');
  const [displaySettings, setDisplaySettings] = React.useState(() => getCustomerDisplaySettings(slug));

  React.useEffect(() => {
    setDisplaySettings(getCustomerDisplaySettings(slug));
    try {
      if (window.sessionStorage.getItem(`stack37:display_unlocked:${slug}`) === '1') {
        setUnlocked(true);
      }
    } catch {}
  }, [slug]);

  React.useEffect(() => {
    const key = `stackies_customer_display_${slug}`;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) setData(JSON.parse(raw));
    } catch {}

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(key);
      channel.onmessage = (event) => {
        if (event.data) setData(event.data);
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === key && e.newValue) {
        try {
          setData(JSON.parse(e.newValue));
        } catch {}
      }
    };
    window.addEventListener('storage', onStorage);

    const onDisplayClick = () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    };
    document.addEventListener('click', onDisplayClick);

    const sb = createClient();
    const rtChannel = sb
      .channel(`customer_display_${slug}`)
      .on('broadcast', { event: 'cart' }, ({ payload }) => {
        if (payload) setData(payload as DisplayPayload);
      })
      .subscribe();

    return () => {
      channel?.close();
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('click', onDisplayClick);
      void sb.removeChannel(rtChannel);
    };
  }, [slug]);

  const currency = data.currency || 'LKR';
  const lines = data.lines || [];
  const total = Number(data.total || 0);
  const subtotal = Number(data.subtotal || 0);
  const discountAmount = Number(data.discountAmount || 0);

  function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    const expected = displaySettings.pin || '1234';
    if (pinInput === expected) {
      setUnlocked(true);
      setPinError('');
      try {
        window.sessionStorage.setItem(`stack37:display_unlocked:${slug}`, '1');
      } catch {}
    } else {
      setPinError('Incorrect PIN. Try again.');
      setPinInput('');
    }
  }

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center space-y-5 shadow-2xl"
        >
          {displaySettings.logoDataUrl && (
            <div className="flex justify-center">
              <img
                src={displaySettings.logoDataUrl}
                alt={data.storeName || slug}
                className="h-16 object-contain bg-white rounded-xl px-4 py-2"
              />
            </div>
          )}
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-400">Customer Display</p>
            <h1 className="text-xl font-bold text-white mt-1">Enter 4-Digit PIN</h1>
          </div>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
              setPinError('');
            }}
            placeholder="••••"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-center text-2xl font-mono tracking-[0.5em] text-white focus:outline-none focus:border-blue-500"
          />
          {pinError && <p className="text-xs text-rose-400 font-medium">{pinError}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            Unlock Display
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between p-8">
      <header className="flex items-center justify-between border-b border-slate-800 pb-6">
        <div className="flex items-center gap-4">
          {displaySettings.logoDataUrl && (
            <img
              src={displaySettings.logoDataUrl}
              alt={data.storeName || slug}
              className="h-12 object-contain bg-white rounded-xl px-3 py-1.5"
            />
          )}
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-400">
              {displaySettings.welcomeText || 'Customer Display'}
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              {data.storeName || slug.replace(/-/g, ' ').toUpperCase()}
            </h1>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-widest text-slate-400">Total Due</p>
          <p className="text-5xl font-extrabold font-mono text-emerald-400">
            {currency} {total.toFixed(2)}
          </p>
        </div>
      </header>

      <main className="flex-1 py-8 overflow-y-auto">
        {data.status === 'completed' ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-3 py-16">
            <p className="text-4xl font-bold text-emerald-400">Thank you for shopping with us!</p>
            {data.receiptNumber && (
              <p className="text-lg font-mono text-slate-300">Receipt: {data.receiptNumber}</p>
            )}
          </div>
        ) : lines.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-2 py-16">
            <p className="text-3xl font-semibold text-slate-300">Welcome!</p>
            <p className="text-base text-slate-500">Items will appear here as they are scanned.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {lines.map((line, idx) => (
              <div
                key={`${line.name}-${idx}`}
                className="flex items-center justify-between rounded-xl bg-slate-900/80 border border-slate-800 px-5 py-4"
              >
                <div>
                  <p className="text-xl font-semibold text-white">{line.name}</p>
                  <p className="text-sm text-slate-400 font-mono">
                    {line.quantity} × {currency} {Number(line.unitPrice).toFixed(2)}
                  </p>
                </div>
                <p className="text-2xl font-bold font-mono text-white">
                  {currency} {Number(line.lineTotal).toFixed(2)}
                </p>
              </div>
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-800 pt-5 flex items-center justify-between text-lg">
        <div className="flex gap-8 text-slate-300">
          <span>
            Subtotal: <strong className="font-mono text-white">{currency} {subtotal.toFixed(2)}</strong>
          </span>
          {discountAmount > 0 && (
            <span className="text-amber-400">
              Discount: <strong className="font-mono">-{currency} {discountAmount.toFixed(2)}</strong>
            </span>
          )}
        </div>
        <span className="text-sm text-slate-500">Billed with Stackies</span>
      </footer>
    </div>
  );
}

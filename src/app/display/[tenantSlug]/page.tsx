'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '../../../lib/supabase/client';
import { formatInvoiceNumber } from '../../../lib/hardware/escpos-bridge';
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
  customerName?: string | null;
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
  const cartListRef = React.useRef<HTMLDivElement | null>(null);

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

  React.useEffect(() => {
    if (cartListRef.current) {
      cartListRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [lines]);

  React.useEffect(() => {
    if (data.status !== 'completed') return;
    const timer = window.setTimeout(() => {
      setData((prev) => ({
        storeName: prev.storeName,
        currency: prev.currency || 'LKR',
        status: 'idle',
        lines: [],
        subtotal: 0,
        discountAmount: 0,
        total: 0,
        customerName: null,
      }));
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [data.status]);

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
          <div className="grid grid-cols-3 gap-2.5 pt-1">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => {
                  setPinInput((prev) => (prev.length < 4 ? prev + digit : prev));
                  setPinError('');
                }}
                className="h-12 rounded-xl border border-slate-700 bg-slate-800/80 text-lg font-bold text-white hover:bg-slate-700 active:scale-95 transition"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPinInput('');
                setPinError('');
              }}
              className="h-12 rounded-xl border border-slate-700 bg-slate-800/40 text-xs font-semibold text-slate-300 hover:bg-slate-700 active:scale-95 transition"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                setPinInput((prev) => (prev.length < 4 ? prev + '0' : prev));
                setPinError('');
              }}
              className="h-12 rounded-xl border border-slate-700 bg-slate-800/80 text-lg font-bold text-white hover:bg-slate-700 active:scale-95 transition"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => {
                setPinInput((prev) => prev.slice(0, -1));
                setPinError('');
              }}
              className="h-12 rounded-xl border border-slate-700 bg-slate-800/40 text-sm font-semibold text-slate-300 hover:bg-slate-700 active:scale-95 transition"
            >
              ⌫
            </button>
          </div>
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
    <div className="h-screen overflow-hidden bg-slate-50 text-slate-900 flex flex-col p-6 gap-5">
      {/* Top Header (Pinned) */}
      <header className="shrink-0 flex items-center justify-between border-b border-slate-200 pb-4">
        <div className="flex items-center gap-4">
          {displaySettings.logoDataUrl && (
            <img
              src={displaySettings.logoDataUrl}
              alt={data.storeName || slug}
              className="h-12 object-contain bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-sm"
            />
          )}
          <div>
            <p className="text-[11px] uppercase tracking-widest text-slate-500">Customer Display</p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {data.storeName || slug.replace(/-/g, ' ').toUpperCase()}
            </h1>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-widest text-slate-500">Total Due</p>
          <p className="text-4xl font-extrabold font-mono text-emerald-600">
            {currency} {total.toFixed(2)}
          </p>
        </div>
      </header>

      {/* Main Split Area */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Scrollable Cart Items */}
        <div className="lg:col-span-8 flex flex-col min-h-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {data.status === 'completed' ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3">
              <p className="text-4xl font-bold text-emerald-600">Thank you for shopping with us!</p>
              {data.receiptNumber && (
                <p className="text-lg font-mono text-slate-600">Receipt: {formatInvoiceNumber(data.receiptNumber)}</p>
              )}
            </div>
          ) : lines.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center space-y-2">
              <p className="text-3xl font-bold text-slate-900">
                {displaySettings.welcomeText || 'Welcome!'}
              </p>
              <p className="text-sm text-slate-500">Items will appear here as they are scanned.</p>
            </div>
          ) : (
            <div ref={cartListRef} className="flex-1 overflow-y-auto pr-2 space-y-2.5">
              {lines.map((line, idx) => (
                <div
                  key={`${line.name}-${idx}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
                >
                  <div className="min-w-0 pr-4">
                    <p className="text-base font-semibold text-slate-900 truncate">{line.name}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      {line.quantity} × {currency} {Number(line.unitPrice).toFixed(2)}
                    </p>
                  </div>
                  <p className="shrink-0 text-lg font-bold font-mono text-slate-900">
                    {currency} {Number(line.lineTotal).toFixed(2)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Pinned Totals & Loyalty Card */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-4 min-h-0">
          {/* Loyalty / Customer Portal Card */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-700">
              Loyalty &amp; Rewards
            </p>
            {(data as DisplayPayload & { customerName?: string | null }).customerName ? (
              <>
                <p className="text-xl font-bold text-slate-900">
                  Welcome, {(data as DisplayPayload & { customerName?: string | null }).customerName}!
                </p>
                <p className="text-xs text-slate-600">
                  Your loyalty points will be updated automatically on checkout.
                </p>
              </>
            ) : (
              <>
                <p className="text-lg font-bold text-slate-900">Register &amp; Earn Points</p>
                <p className="text-xs text-slate-600">
                  Share your mobile number with the cashier to join our loyalty portal and redeem rewards.
                </p>
              </>
            )}
          </div>

          {/* Pinned Price & Discount Summary */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between text-sm text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold font-mono text-slate-900">{currency} {subtotal.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between text-sm text-emerald-600">
              <span>Discount</span>
              <span className="font-semibold font-mono">− {currency} {discountAmount.toFixed(2)}</span>
            </div>
            <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
              <span className="text-base font-bold text-slate-900">Total Due</span>
              <span className="text-2xl font-extrabold font-mono text-emerald-600">
                {currency} {total.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-end gap-1.5 pt-1 text-[11px] text-slate-500">
              <span className="font-bold text-blue-600 tracking-tight">Stackies</span>
              <span>· Billed with Stackies</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

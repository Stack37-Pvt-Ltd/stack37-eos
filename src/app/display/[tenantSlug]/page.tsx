'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '../../../lib/supabase/client';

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

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between p-8">
      <header className="flex items-center justify-between border-b border-slate-800 pb-6">
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-400">Customer Display</p>
          <h1 className="text-3xl font-bold tracking-tight text-white">
            {data.storeName || slug.replace(/-/g, ' ').toUpperCase()}
          </h1>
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

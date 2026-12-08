'use client';

import * as React from 'react';
import { Award, CheckCircle2, Lock, Receipt, ShieldCheck, Store, UserPlus, LogIn, LogOut } from 'lucide-react';

type CustomerSession = {
  firstName: string;
  lastName: string;
  phone: string;
  consent: boolean;
};

type PaidVendor = {
  id: string;
  name: string;
  slug: string;
  visits: number;
  lastPaidAt: string;
  points: number;
};

type EBill = {
  id: string;
  receiptNumber: string;
  vendorName: string;
  date: string;
  total: number;
  currency: string;
  paymentMethod: string;
};

function formatShopName(slug?: string) {
  if (!slug) return null;
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function CustomerPortal({ shopSlug }: { shopSlug?: string }) {
  const shopName = formatShopName(shopSlug);
  const [mode, setMode] = React.useState<'register' | 'login'>('register');
  const [session, setSession] = React.useState<CustomerSession | null>(null);

  // Form states
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [pin, setPin] = React.useState('');
  const [consent, setConsent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Sample state for paid vendors & e-bills (will be backed by Supabase in the next step)
  const paidVendors: PaidVendor[] = shopName
    ? [
        {
          id: '1',
          name: shopName,
          slug: shopSlug || 'uk-super',
          visits: 1,
          lastPaidAt: 'Today',
          points: 35,
        },
      ]
    : [];

  const ebills: EBill[] = [];

  function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!firstName.trim() || !lastName.trim()) {
      setError('Please enter your first and last name.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 9) {
      setError('Please enter a valid phone number.');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError('Please enter a 4-digit PIN.');
      return;
    }
    if (!consent) {
      setError('Please agree to the Stack37 cross-business consent to continue.');
      return;
    }
    setSession({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: phone.trim(),
      consent: true,
    });
  }

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (phone.replace(/\D/g, '').length < 9 || !/^\d{4}$/.test(pin)) {
      setError('Enter your phone number and 4-digit PIN.');
      return;
    }
    setSession({
      firstName: 'Valued',
      lastName: 'Customer',
      phone: phone.trim(),
      consent: true,
    });
  }

  if (session) {
    const totalPoints = paidVendors.reduce((sum, v) => sum + v.points, 0);
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900">
        <div className="mx-auto max-w-md space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-xs border border-slate-200">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">Stackies Portal</p>
              <h1 className="text-lg font-bold text-slate-900">
                Hi, {session.firstName} {session.lastName}
              </h1>
              <p className="text-xs text-slate-500">{session.phone}</p>
            </div>
            <button
              type="button"
              onClick={() => setSession(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>

          {/* Loyalty Points Card */}
          <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 p-5 text-white shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-100">
                Loyalty Balance
              </span>
              <Award className="h-5 w-5 text-blue-100" />
            </div>
            <p className="mt-2 text-3xl font-bold">{totalPoints} pts</p>
            <p className="mt-1 text-xs text-blue-100">
              Earn points every time you check out at Stack37 partner stores.
            </p>
          </div>

          {/* Paid Vendors */}
          <div className="rounded-2xl bg-white p-4 shadow-xs border border-slate-200 space-y-3">
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Shops You&apos;ve Paid At</h2>
            </div>
            {paidVendors.length === 0 ? (
              <p className="text-xs text-slate-500">
                No paid shop visits recorded yet. Scan a store QR at checkout to link your bills.
              </p>
            ) : (
              <div className="space-y-2">
                {paidVendors.map((vendor) => (
                  <div
                    key={vendor.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{vendor.name}</p>
                      <p className="text-xs text-slate-500">
                        {vendor.visits} paid visit · Last: {vendor.lastPaidAt}
                      </p>
                    </div>
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                      {vendor.points} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* E-Bills */}
          <div className="rounded-2xl bg-white p-4 shadow-xs border border-slate-200 space-y-3">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">My E-Bills</h2>
            </div>
            {ebills.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center">
                <p className="text-xs font-medium text-slate-600">No e-bills yet</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Your future digital receipts from paid checkouts will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {ebills.map((bill) => (
                  <div key={bill.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                    <div>
                      <p className="text-xs font-bold text-slate-900">{bill.receiptNumber}</p>
                      <p className="text-[11px] text-slate-500">
                        {bill.vendorName} · {bill.date}
                      </p>
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      {bill.currency} {bill.total.toFixed(2)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-4 py-8 text-slate-900 flex items-center justify-center">
      <div className="w-full max-w-md space-y-4">
        {/* Brand Header */}
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold text-blue-200 backdrop-blur-xs">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Stackies by Stack37</span>
          </div>
          {shopName ? (
            <>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Thanks for shopping with {shopName}
              </h1>
              <p className="text-sm text-slate-300">
                Create your Stackies account for e-bills &amp; loyalty rewards
              </p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Stackies Customer Portal
              </h1>
              <p className="text-sm text-slate-300">
                View your e-bills, paid stores &amp; loyalty points
              </p>
            </>
          )}
        </div>

        <div className="rounded-3xl bg-white p-6 shadow-2xl border border-slate-200/80 space-y-5">

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {mode === 'register' ? (
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-600">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-600">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last name"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07X XXX XXXX"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  4-Digit Login PIN *
                </label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm tracking-widest focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>
                  I agree to receive e-bills and allow Stack37 &amp; partner businesses to use my details for
                  loyalty rewards and marketing updates.
                </span>
              </label>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
              >
                <CheckCircle2 className="h-4 w-4" />
                Save &amp; Open My Portal
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07X XXX XXXX"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  4-Digit PIN *
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tracking-widest focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
              >
                Sign In to Stackies
              </button>
            </form>
          )}

          <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Powered by Stack37</span>
          </div>
        </div>
      </div>
    </div>
  );
}

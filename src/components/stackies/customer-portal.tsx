'use client';

import * as React from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  Receipt,
  ShieldCheck,
  Store,
  UserPlus,
} from 'lucide-react';
import {
  formatInvoiceNumber,
  renderCode128Svg,
} from '../../lib/hardware/escpos-bridge';

type CustomerSession = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
};

type PaidVendor = {
  id: string;
  name: string;
  slug: string;
  visits: number;
  lastPaidAt: string;
  points: number;
};

type EBillItem = {
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

type EBill = {
  id: string;
  receiptNumber: string;
  vendorName: string;
  date: string;
  subtotal: number;
  discountAmount: number;
  taxTotal: number;
  total: number;
  cashTendered?: number | null;
  changeDue?: number | null;
  tenders?: Array<{ method: string; amount: number }>;
  currency: string;
  paymentMethod: string;
  items: EBillItem[];
};

const BUSINESS_WHATSAPP = '94726656670';

function formatShopName(slug?: string) {
  if (!slug) return null;
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => (w.toLowerCase() === 'uk' ? 'UK' : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

export function CustomerPortal({ shopSlug }: { shopSlug?: string }) {
  const shopName = formatShopName(shopSlug);
  const [mode, setMode] = React.useState<'choose' | 'register' | 'login' | 'reset'>('choose');
  const [registerStep, setRegisterStep] = React.useState<'phone' | 'details'>('phone');
  const [checkingPhone, setCheckingPhone] = React.useState(false);
  const [session, setSession] = React.useState<CustomerSession | null>(null);
  const [checkingSession, setCheckingSession] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);

  // Form states
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [pin, setPin] = React.useState('');
  const [tempCode, setTempCode] = React.useState('');
  const [newPin, setNewPin] = React.useState('');
  const [consent, setConsent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    fetch('/api/stackies/session', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user?: CustomerSession | null }) => {
        if (active && data.user) setSession(data.user);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const [paidVendors, setPaidVendors] = React.useState<PaidVendor[]>([]);
  const [ebills, setEbills] = React.useState<EBill[]>([]);
  const [showAllVendors, setShowAllVendors] = React.useState(false);
  const [showAllBills, setShowAllBills] = React.useState(false);
  const [ebillOnlyMode, setEbillOnlyMode] = React.useState(false);
  const [birthday, setBirthday] = React.useState('');
  const [birthdayPreview, setBirthdayPreview] = React.useState(false);
  const [birthdayLocked, setBirthdayLocked] = React.useState(false);
  const [selectedBill, setSelectedBill] = React.useState<EBill | null>(null);
  const [editingName, setEditingName] = React.useState(false);
  const [editFirstName, setEditFirstName] = React.useState('');
  const [editLastName, setEditLastName] = React.useState('');
  const [savingName, setSavingName] = React.useState(false);

  React.useEffect(() => {
    if (!session) {
      setPaidVendors([]);
      setEbills([]);
      return;
    }
    let active = true;
    fetch('/api/stackies/dashboard', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { paidVendors: [], ebills: [] }))
      .then((data: { paidVendors?: PaidVendor[]; ebills?: EBill[] }) => {
        if (!active) return;
        setPaidVendors(data.paidVendors || []);
        setEbills(data.ebills || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [session?.id]);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    if (!editFirstName.trim() || !editLastName.trim()) return;
    setSavingName(true);
    try {
      const res = await fetch('/api/stackies/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName: editFirstName, lastName: editLastName }),
      });
      const data = (await res.json()) as { user?: CustomerSession };
      if (res.ok && data.user) {
        setSession(data.user);
        setEditingName(false);
      }
    } finally {
      setSavingName(false);
    }
  }

  async function handleCheckPhone(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (phone.replace(/\D/g, '').length < 9) {
      setError('Please enter a valid phone number.');
      return;
    }
    setCheckingPhone(true);
    try {
      const res = await fetch(`/api/stackies/check-phone?phone=${encodeURIComponent(phone)}`, {
        cache: 'no-store',
      });
      const data = (await res.json()) as { exists?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Please enter a valid phone number.');
        return;
      }
      if (data.exists) {
        setMode('login');
        setError('You already have a Stackies account. Please sign in with your 4-digit PIN.');
        return;
      }
      setRegisterStep('details');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setCheckingPhone(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/stackies/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, phone, pin, consent, shopSlug }),
      });
      const data = (await res.json()) as { user?: CustomerSession; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not create account.');
        return;
      }
      setSession(data.user);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/stackies/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, pin }),
      });
      const data = (await res.json()) as { user?: CustomerSession; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Invalid phone number or 4-digit PIN.');
        return;
      }
      setSession(data.user);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/stackies/reset-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, tempCode, newPin }),
      });
      const data = (await res.json()) as { user?: CustomerSession; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not reset PIN.');
        return;
      }
      setSession(data.user);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleForgotPin() {
    setError(null);
    const cleaned = phone.trim();
    if (cleaned.replace(/\D/g, '').length < 9) {
      setMode('reset');
      setError('Enter your registered phone number first, then tap Request Temp Code.');
      return;
    }
    const msg = encodeURIComponent(
      `Hi Stackies Support, I forgot my 4-digit PIN for phone number ${cleaned}. Please send me a temporary PIN reset code.`
    );
    window.open(`https://wa.me/${BUSINESS_WHATSAPP}?text=${msg}`, '_blank', 'noopener,noreferrer');
    setMode('reset');
  }

  async function handleSignOut() {
    await fetch('/api/stackies/session', { method: 'DELETE' }).catch(() => {});
    setSession(null);
    setPin('');
  }

  if (session) {
    const totalPoints = paidVendors.reduce((sum, v) => sum + v.points, 0);
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-200 via-sky-100 to-blue-100 px-4 py-5 text-slate-900">
        <div className="mx-auto max-w-md space-y-4">
          {/* Header */}
          <div className="rounded-2xl bg-white p-4 shadow-md shadow-sky-200/60 border border-sky-100 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <img
                  src="/logos/stackies-logo-transparent.png"
                  alt="Stackies"
                  className="h-6 w-auto mb-1.5"
                />
                <h1 className="text-lg font-bold text-slate-900">
                  Hi, {session.firstName} {session.lastName}
                </h1>
                <p className="text-xs text-slate-500">{session.phone}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditFirstName(session.firstName);
                    setEditLastName(session.lastName);
                    setEditingName((v) => !v);
                  }}
                  className="rounded-lg border border-sky-200 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-50"
                >
                  Edit Name
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-sky-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
            {editingName && (
              <form onSubmit={handleSaveName} className="grid grid-cols-2 gap-2 pt-2 border-t border-sky-100">
                <input
                  type="text"
                  required
                  value={editFirstName}
                  onChange={(e) => setEditFirstName(e.target.value)}
                  placeholder="First name"
                  className="rounded-lg border border-sky-200 px-2.5 py-1.5 text-xs focus:border-sky-500 focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                  placeholder="Last name"
                  className="rounded-lg border border-sky-200 px-2.5 py-1.5 text-xs focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="col-span-2 rounded-lg bg-sky-600 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
                >
                  {savingName ? 'Saving...' : 'Save Name'}
                </button>
              </form>
            )}

            {/* E-Bill Only Mode & Birthday */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sky-100 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={ebillOnlyMode}
                  onChange={(e) => setEbillOnlyMode(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-sky-300 text-sky-600"
                />
                <span>E-Bill Only Mode</span>
              </label>

              {birthdayLocked ? (
                <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-800 border border-sky-100">
                  🎂 Birthday:{' '}
                  {new Date(`${birthday}T00:00:00`).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              ) : birthdayPreview ? (
                <div className="w-full rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2 text-xs">
                  <p className="font-bold text-slate-900">Confirm Your Birthday: {birthday}</p>
                  <p className="text-[11px] text-slate-600">
                    Your birthday can only be set <strong>once</strong> and will be locked for birthday offers. Are you sure this is correct?
                  </p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setBirthdayPreview(false)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBirthdayLocked(true);
                        setBirthdayPreview(false);
                      }}
                      className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                    >
                      Confirm &amp; Lock
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={birthday}
                    onChange={(e) => setBirthday(e.target.value)}
                    aria-label="Birthday"
                    className="rounded-lg border border-sky-200 px-2 py-1 text-[11px] text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (birthday) setBirthdayPreview(true);
                    }}
                    className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                  >
                    Save B&apos;day
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Loyalty Points Card */}
          <div className="rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 p-5 text-white shadow-md shadow-sky-300/50">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-sky-100">
                Loyalty Balance
              </span>
              <Award className="h-5 w-5 text-sky-100" />
            </div>
            <p className="mt-1.5 text-3xl font-bold">{totalPoints} pts</p>
            <p className="mt-1 text-xs text-sky-100">
              Earn points every time you check out at Stackies partner stores.
            </p>
          </div>

          {/* Paid Vendors */}
          <div className="rounded-2xl bg-white p-4 shadow-md shadow-sky-200/60 border border-sky-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Store className="h-4 w-4 text-sky-600" />
                <h2 className="text-sm font-bold text-slate-900">Shops You&apos;ve Paid At</h2>
              </div>
              {paidVendors.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllVendors((v) => !v)}
                  className="text-xs font-semibold text-sky-600 hover:text-sky-700 hover:underline"
                >
                  {showAllVendors ? 'Show Less' : `Full View (${paidVendors.length})`}
                </button>
              )}
            </div>
            {paidVendors.length === 0 ? (
              <p className="text-xs text-slate-500">
                No paid shop visits recorded yet. Scan a store QR at checkout to link your bills.
              </p>
            ) : (
              <div className="space-y-2">
                {(showAllVendors ? paidVendors : paidVendors.slice(0, 3)).map((vendor) => (
                  <div
                    key={vendor.id}
                    className="flex items-center justify-between rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{vendor.name}</p>
                      <p className="text-xs text-slate-500">
                        {vendor.visits} paid visit · Last: {vendor.lastPaidAt}
                      </p>
                    </div>
                    <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-700">
                      {vendor.points} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* E-Bills */}
          <div className="rounded-2xl bg-white p-4 shadow-md shadow-sky-200/60 border border-sky-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-sky-600" />
                <h2 className="text-sm font-bold text-slate-900">My E-Bills</h2>
              </div>
              {ebills.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllBills((v) => !v)}
                  className="text-xs font-semibold text-sky-600 hover:text-sky-700 hover:underline"
                >
                  {showAllBills ? 'Show Less' : `Full View (${ebills.length})`}
                </button>
              )}
            </div>
            {ebills.length === 0 ? (
              <div className="rounded-xl border border-dashed border-sky-200 bg-sky-50/40 p-4 text-center">
                <p className="text-xs font-medium text-slate-600">No e-bills yet</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Your future digital receipts from paid checkouts will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {(showAllBills ? ebills : ebills.slice(0, 5)).map((bill) => (
                  <button
                    key={bill.id}
                    type="button"
                    onClick={() => setSelectedBill(bill)}
                    className="flex w-full items-center justify-between rounded-xl border border-sky-100 p-3 text-left hover:bg-sky-50/70 transition"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900">{bill.receiptNumber}</p>
                      <p className="text-[11px] text-slate-500">
                        {bill.vendorName} · {bill.date}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-slate-900">
                        {bill.currency} {bill.total.toFixed(2)}
                      </p>
                      <p className="text-[10px] font-semibold text-sky-600">View bill →</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {selectedBill && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            onClick={() => setSelectedBill(null)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase text-sky-600">{selectedBill.vendorName}</p>
                  <h3 className="text-base font-bold text-slate-900">{selectedBill.receiptNumber}</h3>
                  <p className="text-[11px] text-slate-500">
                    {selectedBill.date} · {selectedBill.paymentMethod.toUpperCase()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBill(null)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>

              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
                {selectedBill.items.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-semibold text-slate-800">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.quantity} × {item.unitPrice.toFixed(2)}
                      </p>
                    </div>
                    <p className="font-semibold text-slate-900">{item.lineTotal.toFixed(2)}</p>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 pt-2.5 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>
                    {selectedBill.currency} {selectedBill.subtotal.toFixed(2)}
                  </span>
                </div>
                {selectedBill.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>
                      -{selectedBill.currency} {selectedBill.discountAmount.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1 border-t border-slate-100">
                  <span>Total</span>
                  <span>
                    {selectedBill.currency} {selectedBill.total.toFixed(2)}
                  </span>
                </div>

                {/* Split / Payment Breakdown */}
                <div className="pt-1.5 border-t border-dashed border-slate-200 space-y-1">
                  {selectedBill.tenders && selectedBill.tenders.length > 0 ? (
                    selectedBill.tenders.map((t, i) => (
                      <div key={i} className="flex justify-between text-slate-600">
                        <span className="capitalize">
                          Paid by {t.method === 'bank_transfer' ? 'Transfer' : t.method.replace('_', ' ')}
                        </span>
                        <span className="font-medium text-slate-800">
                          {selectedBill.currency} {t.amount.toFixed(2)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="flex justify-between text-slate-600">
                      <span className="capitalize">Paid by {selectedBill.paymentMethod.replace('_', ' ')}</span>
                      <span className="font-medium text-slate-800">
                        {selectedBill.currency} {selectedBill.total.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {selectedBill.cashTendered != null && selectedBill.cashTendered > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Cash Given</span>
                      <span>
                        {selectedBill.currency} {selectedBill.cashTendered.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {selectedBill.changeDue != null && selectedBill.changeDue > 0 && (
                    <div className="flex justify-between text-slate-700 font-semibold">
                      <span>Cash Balance</span>
                      <span>
                        {selectedBill.currency} {selectedBill.changeDue.toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Real Scannable Code128 Barcode */}
                <div className="pt-3 text-center">
                  <div
                    className="mx-auto flex justify-center overflow-hidden"
                    dangerouslySetInnerHTML={{
                      __html: renderCode128Svg(formatInvoiceNumber(selectedBill.receiptNumber)),
                    }}
                  />
                  <p className="mt-1 font-mono text-[10px] tracking-widest text-slate-600">
                    {formatInvoiceNumber(selectedBill.receiptNumber)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const { jsPDF } = await import('jspdf');
                    const inv = formatInvoiceNumber(selectedBill.receiptNumber);
                    const isBella = selectedBill.vendorName.toLowerCase().includes('bella');
                    const isUk = selectedBill.vendorName.toLowerCase().includes('uk');
                    const addr = isBella
                      ? 'No 47 Pagoda Road, Nugegoda'
                      : isUk
                      ? '272 Kotte Rd, Nugegoda'
                      : '';
                    const phones = isBella
                      ? ['074 255 1725']
                      : isUk
                      ? ['078 381 7872', '077 166 6661']
                      : [];
                    const estHeight = Math.max(185, 145 + selectedBill.items.length * 10);
                    const doc = new jsPDF({ unit: 'mm', format: [80, estHeight] });
                    let y = 8;

                    // Load & draw store logo centered on 80mm receipt
                    const logoPath = isBella
                      ? '/bella-italia-bw.png'
                      : isUk
                      ? '/logos/uk-super-receipt.png'
                      : '';
                    if (logoPath) {
                      try {
                        const imgRes = await fetch(logoPath);
                        const blob = await imgRes.blob();
                        const dataUrl = await new Promise<string>((resolve) => {
                          const reader = new FileReader();
                          reader.onloadend = () => resolve(String(reader.result || ''));
                          reader.readAsDataURL(blob);
                        });
                        if (dataUrl) {
                          const dims = await new Promise<{ w: number; h: number }>((resolve) => {
                            const img = new Image();
                            img.onload = () => resolve({ w: img.naturalWidth || 40, h: img.naturalHeight || 16 });
                            img.onerror = () => resolve({ w: 40, h: 16 });
                            img.src = dataUrl;
                          });
                          const maxW = 42;
                          const maxH = 22;
                          const ratio = Math.min(maxW / dims.w, maxH / dims.h);
                          const drawW = dims.w * ratio;
                          const drawH = dims.h * ratio;
                          doc.addImage(dataUrl, 'PNG', (80 - drawW) / 2, y, drawW, drawH);
                          y += drawH + 3;
                        }
                      } catch {}
                    }

                    doc.setFont('helvetica', 'bold');
                    if (!logoPath || !isUk) {
                      doc.setFontSize(14);
                      doc.text(selectedBill.vendorName, 40, y, { align: 'center' });
                      y += 5;
                    }
                    doc.setFontSize(8.5);
                    if (addr) {
                      doc.text(addr, 40, y, { align: 'center' });
                      y += 4;
                    }
                    for (const p of phones) {
                      doc.text(p, 40, y, { align: 'center' });
                      y += 4;
                    }
                    if (isUk) {
                      doc.text('Open: 10 AM - 11 PM', 40, y, { align: 'center' });
                      y += 4;
                    }

                    y += 4;
                    doc.setFontSize(10);
                    doc.text(inv, 6, y);
                    y += 4.5;
                    doc.setFontSize(8.5);
                    doc.text(selectedBill.date, 6, y);
                    y += 4.5;
                    if (session) {
                      doc.text(`Customer: ${session.firstName} ${session.lastName}`, 6, y);
                      y += 4.5;
                    }
                    doc.setLineDashPattern([1, 1], 0);
                    doc.line(6, y, 74, y);
                    y += 4.5;

                    doc.setFont('helvetica', 'normal');
                    for (const it of selectedBill.items) {
                      doc.setFontSize(9);
                      doc.text(it.name.slice(0, 26), 6, y);
                      doc.text(it.lineTotal.toFixed(2), 74, y, { align: 'right' });
                      y += 4;
                      doc.setFontSize(8);
                      doc.text(`${it.quantity} x ${it.unitPrice.toFixed(2)}`, 6, y);
                      y += 4.5;
                    }

                    doc.line(6, y, 74, y);
                    y += 4.5;

                    doc.text('Subtotal', 6, y);
                    doc.text(`${selectedBill.currency} ${selectedBill.subtotal.toFixed(2)}`, 74, y, { align: 'right' });
                    y += 4.5;

                    if (selectedBill.discountAmount > 0) {
                      doc.text('Discount', 6, y);
                      doc.text(`-${selectedBill.currency} ${selectedBill.discountAmount.toFixed(2)}`, 74, y, { align: 'right' });
                      y += 4.5;
                    }

                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(11);
                    doc.text('TOTAL', 6, y);
                    doc.text(`${selectedBill.currency} ${selectedBill.total.toFixed(2)}`, 74, y, { align: 'right' });
                    y += 5.5;

                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(8.5);
                    const tenders =
                      selectedBill.tenders && selectedBill.tenders.length > 0
                        ? selectedBill.tenders
                        : [{ method: selectedBill.paymentMethod, amount: selectedBill.total }];
                    for (const t of tenders) {
                      const label = t.method === 'bank_transfer' ? 'TRANSFER' : t.method.replace('_', ' ').toUpperCase();
                      doc.text(`Paid by ${label}`, 6, y);
                      doc.text(`(${selectedBill.currency} ${t.amount.toFixed(2)})`, 74, y, { align: 'right' });
                      y += 4.5;
                    }

                    const given =
                      selectedBill.cashTendered != null && selectedBill.cashTendered > 0
                        ? selectedBill.cashTendered
                        : selectedBill.total;
                    const balance =
                      selectedBill.changeDue != null && selectedBill.changeDue >= 0
                        ? selectedBill.changeDue
                        : Math.max(0, given - selectedBill.total);
                    doc.text('Balance', 6, y);
                    doc.text(`${selectedBill.currency} ${balance.toFixed(2)}`, 74, y, { align: 'right' });
                    y += 4;
                    doc.line(6, y, 74, y);
                    y += 4;

                    const svgHtml = renderCode128Svg(inv);
                    const rectMatches = [...svgHtml.matchAll(/x="([\d.]+)"[^>]*width="([\d.]+)"/g)];
                    if (rectMatches.length > 0) {
                      const scale = 0.24;
                      const startX = 16;
                      doc.setFillColor(0, 0, 0);
                      for (const m of rectMatches) {
                        const rx = startX + Number(m[1]) * scale;
                        const rw = Math.max(0.2, Number(m[2]) * scale);
                        doc.rect(rx, y, rw, 10, 'F');
                      }
                      y += 13;
                    }

                    doc.setFontSize(8);
                    doc.text(inv, 40, y, { align: 'center' });
                    y += 5;
                    doc.setFontSize(9);
                    doc.text('Thank you for shopping with us!', 40, y, { align: 'center' });
                    y += 4;
                    doc.setFontSize(8);
                    doc.text('Billed with Stackies', 40, y, { align: 'center' });

                    doc.save(`${inv}.pdf`);
                  }}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-2.5 text-xs font-semibold text-white hover:bg-sky-700 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Bill (PDF)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-sky-50 px-4 py-8 text-slate-900 flex flex-col items-center justify-center">
      <div className="w-full max-w-md sm:max-w-lg space-y-5">
        {/* Stackies Brand Header */}
        <div className="text-center">
          <img
            src="/logos/stackies-logo-transparent.png"
            alt="Stackies"
            className="mx-auto h-9 w-auto"
          />
        </div>

        {mode === 'choose' ? (
          <div className="rounded-3xl border border-sky-200/80 bg-white p-6 sm:p-7 shadow-xl shadow-sky-100/80 space-y-5">
            <h1 className="text-center text-lg sm:text-xl font-bold tracking-tight text-sky-700">
              Receipts. Rewards. All in One Place.
            </h1>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setRegisterStep('phone');
                  setError(null);
                }}
                className="flex w-full items-center justify-between rounded-2xl bg-sky-500 px-5 py-4 text-left text-white shadow-md shadow-sky-200 hover:bg-sky-600 transition"
              >
                <div className="flex items-center gap-3">
                  <UserPlus className="h-5 w-5 text-sky-100 shrink-0" />
                  <div>
                    <p className="text-base font-bold">Create Account</p>
                    <p className="text-xs text-sky-100">Register in seconds</p>
                  </div>
                </div>
                <span className="text-lg font-semibold text-sky-100">→</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className="flex w-full items-center justify-between rounded-2xl border-2 border-sky-400 bg-sky-50 px-5 py-4 text-left text-sky-900 hover:bg-sky-100 transition"
              >
                <div className="flex items-center gap-3">
                  <LogIn className="h-5 w-5 text-sky-600 shrink-0" />
                  <div>
                    <p className="text-base font-bold">Sign In</p>
                    <p className="text-xs text-sky-700">Use phone &amp; PIN</p>
                  </div>
                </div>
                <span className="text-lg font-semibold text-sky-600">→</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-sky-100 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Receipt className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                <span>Paperless E-Bills</span>
              </div>
              <div className="flex items-center gap-2">
                <Award className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                <span>Cross-Store Loyalty</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                <span>Member-Only Deals</span>
              </div>
              <div className="flex items-center gap-2">
                <Store className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                <span>Instant Checkout</span>
              </div>
            </div>
          </div>
        ) : (
        <div className="rounded-3xl bg-white p-5 sm:p-6 text-slate-900 shadow-xl shadow-sky-100 border border-sky-100 space-y-3.5">
          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-sky-50 p-1 border border-sky-100">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'register' ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-600'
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
                mode === 'login' || mode === 'reset' ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-600'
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

          {mode === 'register' && registerStep === 'phone' && (
            <form onSubmit={handleCheckPhone} autoComplete="on" className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  name="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07X XXX XXXX"
                  className="mt-1 w-full rounded-lg border border-sky-200 bg-sky-50/30 px-3 py-2 text-sm focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={checkingPhone}
                className="w-full rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60 transition"
              >
                {checkingPhone ? 'Checking...' : 'Next →'}
              </button>
            </form>
          )}

          {mode === 'register' && registerStep === 'details' && (
            <form onSubmit={handleRegister} autoComplete="on" className="space-y-2.5">
              {/* Keep phone in DOM for Google/iCloud password manager username association */}
              <input
                type="tel"
                name="username"
                autoComplete="username tel"
                value={phone}
                readOnly
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold uppercase text-slate-600">
                    4-Digit Login PIN *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setRegisterStep('phone');
                      setError(null);
                    }}
                    aria-label="Change phone number"
                    className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700 hover:bg-sky-100 transition"
                  >
                    ← Back
                  </button>
                </div>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-sky-500" />
                  <input
                    type="password"
                    name="password"
                    autoComplete="new-password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full rounded-lg border border-sky-200 bg-sky-50/30 pl-9 pr-3 py-2 text-sm tracking-widest focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-600">
                    First Name *
                  </label>
                  <input
                    type="text"
                    name="given-name"
                    autoComplete="given-name"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="mt-1 w-full rounded-lg border border-sky-200 bg-sky-50/30 px-3 py-2 text-sm focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-600">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    name="family-name"
                    autoComplete="family-name"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last name"
                    className="mt-1 w-full rounded-lg border border-sky-200 bg-sky-50/30 px-3 py-2 text-sm focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-sky-100 bg-sky-50/70 p-2.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => {
                    setConsent(e.target.checked);
                    if (e.target.checked) setError(null);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-sky-300 text-sky-600"
                />
                <span>
                  I agree to the{' '}
                  <a
                    href="https://stack37.com/terms-and-conditions/stackies"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-sky-700 underline underline-offset-2 hover:text-sky-800"
                  >
                    Stackies Terms &amp; Conditions
                  </a>{' '}
                  and consent to{' '}
                  <a
                    href="https://stack37.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-sky-700 underline underline-offset-2 hover:text-sky-800"
                  >
                    Stack37
                  </a>{' '}
                  storing &amp; using my details for marketing and rewards.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60 transition"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? 'Saving...' : 'Save & Open My Portal'}
              </button>
            </form>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} autoComplete="on" className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  name="username"
                  autoComplete="username tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07X XXX XXXX"
                  className="mt-1 w-full rounded-lg border border-sky-200 bg-sky-50/30 px-3 py-2 text-sm focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold uppercase text-slate-600">
                    4-Digit PIN *
                  </label>
                  <button
                    type="button"
                    onClick={handleForgotPin}
                    className="text-[11px] font-semibold text-sky-600 hover:text-sky-700 hover:underline"
                  >
                    Forgot PIN?
                  </button>
                </div>
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="mt-1 w-full rounded-lg border border-sky-200 bg-sky-50/30 px-3 py-2 text-sm tracking-widest focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60 transition"
              >
                {submitting ? 'Signing In...' : 'Sign In to Stackies'}
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleResetPin} className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Registered Phone Number *
                </label>
                <input
                  type="tel"
                  name="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07X XXX XXXX"
                  className="mt-1 w-full rounded-lg border border-sky-200 bg-sky-50/30 px-3 py-2 text-sm focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleForgotPin}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Request Temp Code on WhatsApp (+94 72 665 6670)
              </button>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  Temporary Reset Code *
                </label>
                <div className="relative mt-1">
                  <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-sky-500" />
                  <input
                    type="text"
                    required
                    value={tempCode}
                    onChange={(e) => setTempCode(e.target.value.trim())}
                    placeholder="Enter temp code"
                    className="w-full rounded-lg border border-sky-200 bg-sky-50/30 pl-9 pr-3 py-2 text-sm focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600">
                  New 4-Digit PIN *
                </label>
                <input
                  type="password"
                  name="new-password"
                  autoComplete="new-password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="mt-1 w-full rounded-lg border border-sky-200 bg-sky-50/30 px-3 py-2 text-sm tracking-widest focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60 transition"
              >
                {submitting ? 'Resetting PIN...' : 'Reset PIN & Sign In'}
              </button>
            </form>
          )}

        </div>
        )}

        <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-600" />
          <span>
            A product by{' '}
            <a
              href="https://stack37.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sky-700 hover:underline"
            >
              Stack37
            </a>
          </span>
        </div>
      </div>
    </div>
  );
}

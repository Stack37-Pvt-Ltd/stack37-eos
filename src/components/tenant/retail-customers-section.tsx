'use client';

import * as React from 'react';
import {
  searchRetailCustomersAction,
  getCustomersFingerprintAction,
  upsertRetailCustomerAction,
  getCreditSummaryAction,
  recordCreditPaymentAction,
  getCustomerBillsAction,
  type RetailCustomer,
  type CreditSummary,
  type CreditBillEntry,
  type CreditPaymentEntry,
  type CustomerBillEntry,
} from '../../lib/actions/retail';
import { idbGet, idbSet } from '../../lib/cache/idb-cache';
import { useOrgRealtimeSync } from '../../lib/realtime/org-sync';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';

function purchaseDate(value: string | null) {
  if (!value) return 'No recorded purchase';
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(value));
}

export function RetailCustomersSection({ organizationId, canRead, canManage, writesEnabled, initialCustomers = [], totalCount, initialCreditSummary = null }: {
  organizationId: string;
  canRead: boolean;
  canManage: boolean;
  writesEnabled: boolean;
  initialCustomers?: RetailCustomer[];
  totalCount?: number;
  initialCreditSummary?: CreditSummary | null;
}) {
  const [customers, setCustomers] = React.useState<RetailCustomer[]>(initialCustomers);
  const [query, setQuery] = React.useState('');
  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [editingCustomer, setEditingCustomer] = React.useState<RetailCustomer | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [creditSummary, setCreditSummary] = React.useState<CreditSummary | null>(initialCreditSummary);
  const [payBill, setPayBill] = React.useState<CreditBillEntry | null>(null);
  const [payAmount, setPayAmount] = React.useState('');

  useOrgRealtimeSync(organizationId, null, undefined, {
    onCustomerUpdated: () => {
      void searchRetailCustomersAction({ organizationId, query }).then((r) => {
        if (r.data) setCustomers(r.data);
      });
    },
  });
  const [payMethod, setPayMethod] = React.useState<'cash' | 'card' | 'bank_transfer' | 'cheque'>('cash');
  const [payBusy, setPayBusy] = React.useState(false);
  const [receiptPayment, setReceiptPayment] = React.useState<CreditPaymentEntry | null>(null);
  const [selectedCustomer, setSelectedCustomer] = React.useState<RetailCustomer | null>(null);
  const [customerModalOpen, setCustomerModalOpen] = React.useState(false);
  const [listFilter, setListFilter] = React.useState<
    'all' | 'credit' | 'overdue' | 'top_points' | 'top_credit' | 'recent'
  >('all');
  const [customerBills, setCustomerBills] = React.useState<CustomerBillEntry[]>([]);
  const [billsLoading, setBillsLoading] = React.useState(false);

  React.useEffect(() => {
    if (!selectedCustomer) {
      setCustomerBills([]);
      return;
    }
    let active = true;
    setBillsLoading(true);
    getCustomerBillsAction(organizationId, selectedCustomer.id).then((res) => {
      if (!active) return;
      setCustomerBills(res.success && res.data ? res.data : []);
      setBillsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [organizationId, selectedCustomer]);
  const [isHydrated, setIsHydrated] = React.useState(initialCustomers.length > 0);
  const searchSequence = React.useRef(0);

  React.useLayoutEffect(() => {
    try {
      const rawCust = window.localStorage.getItem(`customers_sync:${organizationId}`);
      if (rawCust) {
        const parsed = JSON.parse(rawCust) as RetailCustomer[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCustomers(parsed);
          setIsHydrated(true);
        }
      }
      const rawCredit = window.localStorage.getItem(`customers_credit_sync:${organizationId}`);
      if (rawCredit) {
        setCreditSummary(JSON.parse(rawCredit) as CreditSummary);
      }
    } catch {
      // Ignore storage/parse errors
    }
  }, [organizationId]);

  const loadCreditSummary = React.useCallback(async () => {
    if (!canRead) return;
    const creditCacheKey = `customers_credit:${organizationId}`;
    const cached = await idbGet<CreditSummary>(creditCacheKey);
    if (cached) {
      setCreditSummary(cached);
    }
    const res = await getCreditSummaryAction(organizationId);
    if (res.success && res.data) {
      setCreditSummary(res.data);
      await idbSet(creditCacheKey, res.data);
      try { window.localStorage.setItem(`customers_credit_sync:${organizationId}`, JSON.stringify(res.data)); } catch {}
    }
  }, [canRead, organizationId]);

  React.useEffect(() => {
    void loadCreditSummary();
  }, [loadCreditSummary]);

  const loadCustomers = React.useCallback(async (forceRefresh = false) => {
    if (!canRead) return;
    const sequence = ++searchSequence.current;
    const cacheKey = `customers:${organizationId}`;
    try {
      const cached = await idbGet<{ fingerprint: string; customers: RetailCustomer[] }>(cacheKey);
      if (sequence !== searchSequence.current) return;
      if (cached?.customers?.length) {
        setCustomers(cached.customers);
        setIsHydrated(true);
      }

      const fpRes = await getCustomersFingerprintAction(organizationId);
      if (sequence !== searchSequence.current) return;
      const remoteFingerprint = fpRes.success && fpRes.data ? fpRes.data : '';

      if (!forceRefresh && cached && remoteFingerprint && cached.fingerprint === remoteFingerprint) {
        setIsHydrated(true);
        return;
      }

      const result = await searchRetailCustomersAction({ organizationId, query: '', limit: 1000 });
      if (sequence !== searchSequence.current) return;
      if (!result.success || !result.data) {
        if (!cached?.customers?.length) {
          setError(result.error || 'Customer records could not be loaded.');
        }
        setIsHydrated(true);
        return;
      }
      setError(null);
      setCustomers(result.data);
      setIsHydrated(true);
      await idbSet(cacheKey, { fingerprint: remoteFingerprint, customers: result.data });
      try { window.localStorage.setItem(`customers_sync:${organizationId}`, JSON.stringify(result.data)); } catch {}
    } catch {
      if (sequence === searchSequence.current) {
        setError('Customer records could not be loaded. Refresh and try again.');
        setIsHydrated(true);
      }
    }
  }, [canRead, organizationId]);

  React.useEffect(() => {
    void loadCustomers(false);
  }, [loadCustomers]);

function normalizeCustomerName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function validateCustomerName(raw: string): string | null {
  const clean = raw.trim();
  if (clean.replace(/[^A-Za-z]/g, '').length < 2) {
    return 'Please enter a full name (initials like "W." are not allowed).';
  }
  const lower = clean.toLowerCase();
  if (['www', 'test', 'abc', 'xxx', 'unknown', 'customer'].includes(lower)) {
    return 'Please enter a real customer name (placeholder words are blocked).';
  }
  return null;
}

  async function saveCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !writesEnabled || busy) return;
    const nameErr = validateCustomerName(name);
    if (nameErr) {
      setError(nameErr);
      return;
    }
    const cleanName = normalizeCustomerName(name);
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await upsertRetailCustomerAction({ organizationId, customerId: editingCustomer?.id, name: cleanName, phone });
      if (!result.success || !result.data) {
        setError(result.error || 'The customer could not be saved.');
        return;
      }
      setName('');
      setPhone('');
      setEditingCustomer(null);
      setNotice(editingCustomer ? 'Customer updated.' : 'Customer added.');
      await loadCustomers(true);
    } catch {
      setError('The customer could not be saved. Refresh and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!canRead) {
    return <section aria-labelledby="retail-customers-title" className="space-y-5">
      <div><p className="eyebrow mb-2">Retail &amp; E-Commerce operations</p><h2 id="retail-customers-title" className="text-2xl font-semibold tracking-tight text-brand-navy">Customers</h2></div>
      <Alert variant="warning" title="Customer access is not assigned">Ask a workspace administrator to grant customer access to your role.</Alert>
    </section>;
  }

  return <section aria-labelledby="retail-customers-title" className="w-full min-w-0 space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white p-5 shadow-2xs">
      <div className="flex items-center gap-3">
        <h2 id="retail-customers-title" className="text-xl font-bold tracking-tight text-slate-900">Customers</h2>
        <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-600">
          {totalCount ?? customers.length}
        </span>
      </div>
      {canManage && writesEnabled && (
        <button
          type="button"
          onClick={() => {
            setEditingCustomer(null);
            setName('');
            setPhone('');
            setCustomerModalOpen(true);
          }}
          className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-sky-600 cursor-pointer"
        >
          + Add Customer
        </button>
      )}
    </div>

    {canManage && !writesEnabled && <Alert variant="info" title="Preview changes are read-only">Customer records can be reviewed in Preview, but saving changes is disabled to protect shared live business data.</Alert>}
    {!canManage && <Alert variant="info" title="View-only customer access">Your role can search customer records but cannot add or change them.</Alert>}
    {error && <Alert variant="error" title="Customer information unavailable">{error}</Alert>}
    {notice && <Alert variant="success" title="Saved">{notice}</Alert>}

    {creditSummary && (
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Total Credit Owed</p>
          <p className="mt-1.5 text-xl font-bold text-rose-600">
            LKR {creditSummary.totalOwed.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Credit Customers</p>
          <p className="mt-1.5 text-xl font-bold text-slate-900">{creditSummary.totalCreditCustomers}</p>
        </div>
        <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Unpaid Credit Bills</p>
          <p className="mt-1.5 text-xl font-bold text-slate-900">{creditSummary.totalUnpaidBills}</p>
        </div>
      </div>
    )}

    <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-h-10 w-full sm:max-w-xs rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 text-sm outline-none focus:border-sky-400 focus:bg-white"
          placeholder="Search by name or phone..."
        />
        <div className="flex flex-wrap gap-1.5">
          {([
            ['all', 'All'],
            ['credit', 'Has Credit'],
            ['overdue', 'Overdue Credit'],
            ['top_points', 'Top Points'],
            ['top_credit', 'Top Credit'],
            ['recent', 'Recent Purchases'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setListFilter(key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition ${
                listFilter === key
                  ? 'bg-sky-500 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-slate-100">
        {customers
          .filter((c) => {
            const q = query.trim().toLowerCase();
            if (q && !c.name.toLowerCase().includes(q) && !(c.phone || '').toLowerCase().includes(q)) {
              return false;
            }
            const pts = Number((c.phone && creditSummary?.loyaltyPointsByPhone?.[c.phone]) ?? 0);
            const custBills = (creditSummary?.openBills || []).filter((b) => b.customer_id === c.id);
            if (listFilter === 'credit' || listFilter === 'top_credit') return custBills.length > 0;
            if (listFilter === 'overdue') {
              const now = Date.now();
              return custBills.some((b) => b.credit_due_date && Date.parse(b.credit_due_date) < now);
            }
            if (listFilter === 'top_points') return pts > 0;
            return true;
          })
          .sort((a, b) => {
            if (listFilter === 'top_points') {
              const ptsA = Number((a.phone && creditSummary?.loyaltyPointsByPhone?.[a.phone]) ?? 0);
              const ptsB = Number((b.phone && creditSummary?.loyaltyPointsByPhone?.[b.phone]) ?? 0);
              return ptsB - ptsA;
            }
            if (listFilter === 'top_credit') {
              const credA = (creditSummary?.openBills || [])
                .filter((x) => x.customer_id === a.id)
                .reduce((s, x) => s + x.balance_due, 0);
              const credB = (creditSummary?.openBills || [])
                .filter((x) => x.customer_id === b.id)
                .reduce((s, x) => s + x.balance_due, 0);
              return credB - credA;
            }
            if (listFilter === 'recent') {
              const tA = a.lastPurchaseAt ? Date.parse(a.lastPurchaseAt) : 0;
              const tB = b.lastPurchaseAt ? Date.parse(b.lastPurchaseAt) : 0;
              return tB - tA;
            }
            return 0;
          })
          .map((customer) => {
            const pts = (customer.phone && creditSummary?.loyaltyPointsByPhone?.[customer.phone]) ?? 0;
            const custCredit = (creditSummary?.openBills || [])
              .filter((b) => b.customer_id === customer.id)
              .reduce((sum, b) => sum + b.balance_due, 0);
            return (
              <div
                key={customer.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 px-2 hover:bg-sky-50/40 rounded-xl transition"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(customer)}
                    className="text-left text-sm font-bold text-slate-900 hover:text-sky-600 cursor-pointer"
                  >
                    {customer.name}
                  </button>
                  <p className="text-xs text-slate-500">
                    {customer.phone || 'No phone'} · Last visit: {purchaseDate(customer.lastPurchaseAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {custCredit > 0 && (
                    <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600">
                      Due: LKR {custCredit.toFixed(0)}
                    </span>
                  )}
                  <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-600">
                    {pts} pts
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      disabled={!writesEnabled || busy}
                      onClick={() => {
                        setEditingCustomer(customer);
                        setName(customer.name);
                        setPhone(customer.phone || '');
                        setNotice(null);
                        setCustomerModalOpen(true);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(customer)}
                    className="text-xs font-semibold text-sky-600 hover:underline cursor-pointer"
                  >
                    View →
                  </button>
                </div>
              </div>
            );
          })}
        {isHydrated && !customers.filter((c) => {
          const q = query.trim().toLowerCase();
          if (!q) return true;
          return c.name.toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q);
        }).length && (
          <p className="py-10 text-center text-sm text-slate-500">
            {error ? 'Customer records could not be loaded.' : query ? 'No customers match your search.' : 'No customers have been added yet.'}
          </p>
        )}
      </div>
    </div>

    {customerModalOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <form
          onSubmit={async (e) => {
            await saveCustomer(e);
            setCustomerModalOpen(false);
          }}
          className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900">
            {editingCustomer ? 'Edit Customer' : 'Add Customer'}
          </h3>
          <label className="block space-y-1 text-xs font-semibold uppercase text-slate-600">
            Customer name
            <input
              required
              minLength={1}
              maxLength={160}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="min-h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal outline-none focus:border-sky-400"
              placeholder="Enter a customer name"
            />
          </label>
          <label className="block space-y-1 text-xs font-semibold uppercase text-slate-600">
            Phone number
            <input
              required
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className="min-h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal outline-none focus:border-sky-400"
              placeholder="+94 77 123 4567"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCustomerModalOpen(false);
                setEditingCustomer(null);
                setName('');
                setPhone('');
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || !phone.trim() || busy} isLoading={busy}>
              {editingCustomer ? 'Save changes' : 'Add customer'}
            </Button>
          </div>
        </form>
      </div>
    )}

    {selectedCustomer && (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
        <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-sky-50 shadow-2xl overflow-hidden">
          <div className="flex-1 overflow-auto p-4 space-y-3.5">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div>
                <h3 className="text-base font-bold text-brand-navy">{selectedCustomer.name}</h3>
                <p className="text-xs text-slate-500">{selectedCustomer.phone || 'No phone'}</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setSelectedCustomer(null)}>
                Close
              </Button>
            </div>

            <div className="rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 p-4 text-white shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider opacity-90">Loyalty Balance</p>
              <p className="mt-1 text-2xl font-bold">
                {(selectedCustomer.phone && creditSummary?.loyaltyPointsByPhone?.[selectedCustomer.phone]) ?? 0} pts
              </p>
              <p className="mt-1 text-[11px] opacity-85">
                Cross-system points earned across Stackies partner stores.
              </p>
            </div>
            {(() => {
              const custOpenBills = (creditSummary?.openBills || []).filter(
                (b) => b.customer_id === selectedCustomer.id
              );
              const custPayments = (creditSummary?.recentPayments || []).filter(
                (p) => p.customer_name === selectedCustomer.name
              );
              return (
                <>
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase text-slate-500">Previous Bills ({customerBills.length})</h4>
                    {billsLoading ? (
                      <p className="text-xs text-slate-500">Loading bills...</p>
                    ) : customerBills.length === 0 ? (
                      <p className="text-xs text-slate-500">No previous bills found.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {customerBills.map((bill) => (
                          <div key={bill.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                            <div>
                              <p className="font-mono font-semibold text-brand-navy">{bill.receipt_number}</p>
                              <p className="text-slate-500">
                                {new Date(bill.created_at).toLocaleString()} · {bill.payment_method.toUpperCase()}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-semibold text-slate-900">LKR {bill.total.toFixed(2)}</p>
                              {bill.receipt_token && (
                                <a
                                  href={`/r/${bill.receipt_token}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[11px] font-semibold text-brand-blue hover:underline"
                                >
                                  View bill →
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase text-slate-500">Open Credit Bills</h4>
                    {custOpenBills.length === 0 ? (
                      <p className="text-xs text-slate-500">No unpaid credit bills.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {custOpenBills.map((bill) => (
                          <div key={bill.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                            <div>
                              <p className="font-mono font-semibold text-brand-navy">{bill.receipt_number}</p>
                              <p className="text-slate-500">
                                Due: LKR {bill.balance_due.toFixed(2)}
                                {bill.credit_due_date ? ` · Settle: ${new Date(bill.credit_due_date).toLocaleString()}` : ''}
                              </p>
                            </div>
                            {canManage && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={!writesEnabled}
                                onClick={() => {
                                  setPayBill(bill);
                                  setPayAmount(String(bill.balance_due));
                                  setPayMethod('cash');
                                }}
                              >
                                Pay Credit
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase text-slate-500">Credit Payment History</h4>
                    {custPayments.length === 0 ? (
                      <p className="text-xs text-slate-500">No credit payments recorded.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {custPayments.map((p) => (
                          <div key={p.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                            <div>
                              <p className="font-mono font-semibold text-brand-navy">
                                {p.receipt_number} · <span className="text-emerald-700">LKR {p.amount.toFixed(2)}</span>
                              </p>
                              <p className="text-slate-500 uppercase">
                                {p.payment_method.replace('_', ' ')} · {new Date(p.created_at).toLocaleString()}
                              </p>
                            </div>
                            <Button type="button" size="sm" variant="outline" onClick={() => setReceiptPayment(p)}>
                              Reprint
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      </div>
    )}

    {receiptPayment && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
          <div className="text-center border-b border-dashed border-slate-300 pb-3">
            <h3 className="text-base font-bold text-brand-navy">Credit Payment Receipt</h3>
            <p className="text-xs text-slate-500">{new Date(receiptPayment.created_at).toLocaleString()}</p>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between"><span className="text-slate-500">Original Bill:</span><span className="font-mono font-semibold">{receiptPayment.receipt_number}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Customer:</span><span className="font-semibold">{receiptPayment.customer_name}</span></div>
            {receiptPayment.customer_phone && <div className="flex justify-between"><span className="text-slate-500">Phone:</span><span>{receiptPayment.customer_phone}</span></div>}
            <div className="flex justify-between"><span className="text-slate-500">Payment Method:</span><span className="uppercase font-semibold">{receiptPayment.payment_method.replace('_', ' ')}</span></div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-emerald-700">
              <span>Amount Paid:</span>
              <span>LKR {receiptPayment.amount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-semibold text-rose-600">
              <span>Remaining Balance:</span>
              <span>LKR {receiptPayment.balance_due.toFixed(2)}</span>
            </div>
            <div className="pt-4 border-t border-dashed border-slate-300 text-slate-500">
              Customer Signature: _______________________
            </div>
          </div>
          <div className="print:hidden flex justify-end gap-2 pt-2 border-t border-brand-line">
            <Button type="button" variant="outline" onClick={() => setReceiptPayment(null)}>Close</Button>
            <Button type="button" onClick={() => window.print()}>Print Receipt</Button>
          </div>
        </div>
      </div>
    )}

    {payBill && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
          <div>
            <h3 className="text-base font-bold text-brand-navy">Pay Credit Bill</h3>
            <p className="text-xs text-slate-500">
              {payBill.receipt_number} · {payBill.customer_name} (Due: LKR {payBill.balance_due.toFixed(2)})
            </p>
          </div>
          <div className="space-y-3">
            <label className="block space-y-1 text-xs font-semibold uppercase text-slate-700">
              Amount Paid (LKR)
              <input
                type="number"
                min="0.01"
                step="0.01"
                max={payBill.balance_due}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal outline-none focus:border-brand-blue"
              />
            </label>
            <label className="block space-y-1 text-xs font-semibold uppercase text-slate-700">
              Payment Method
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as any)}
                className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none focus:border-brand-blue"
              >
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-brand-line">
            <Button type="button" variant="outline" onClick={() => setPayBill(null)} disabled={payBusy}>
              Cancel
            </Button>
            <Button
              type="button"
              isLoading={payBusy}
              disabled={payBusy}
              onClick={async () => {
                setPayBusy(true);
                const res = await recordCreditPaymentAction({
                  organizationId,
                  saleId: payBill.id,
                  customerId: payBill.customer_id,
                  amount: Number(payAmount),
                  paymentMethod: payMethod,
                });
                setPayBusy(false);
                if (!res.success) {
                  setError(res.error || 'Could not record payment.');
                  return;
                }
                const paidAmt = Number(payAmount);
                const paidBill = payBill;
                const methodUsed = payMethod;
                setPayBill(null);
                setNotice('Credit payment recorded.');
                setReceiptPayment({
                  id: `temp-${Date.now()}`,
                  receipt_number: paidBill.receipt_number,
                  customer_name: paidBill.customer_name,
                  customer_phone: paidBill.customer_phone,
                  amount: paidAmt,
                  payment_method: methodUsed,
                  balance_due: res.data?.balanceDue ?? Math.max(0, paidBill.balance_due - paidAmt),
                  created_at: new Date().toISOString(),
                });
                void loadCreditSummary();
              }}
            >
              Record Payment
            </Button>
          </div>
        </div>
      </div>
    )}

    {selectedCustomer && (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
        <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-sky-50 shadow-2xl overflow-hidden">
          <div className="flex-1 overflow-auto p-4 space-y-3.5">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div>
                <h3 className="text-base font-bold text-brand-navy">{selectedCustomer.name}</h3>
                <p className="text-xs text-slate-500">{selectedCustomer.phone || 'No phone'}</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setSelectedCustomer(null)}>
                Close
              </Button>
            </div>

            <div className="rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 p-4 text-white shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider opacity-90">Loyalty Balance</p>
              <p className="mt-1 text-2xl font-bold">
                {(selectedCustomer.phone && creditSummary?.loyaltyPointsByPhone?.[selectedCustomer.phone]) ?? 0} pts
              </p>
              <p className="mt-1 text-[11px] opacity-85">
                Cross-system points earned across Stackies partner stores.
              </p>
            </div>
            {(() => {
              const custOpenBills = (creditSummary?.openBills || []).filter(
                (b) => b.customer_id === selectedCustomer.id
              );
              const custPayments = (creditSummary?.recentPayments || []).filter(
                (p) => p.customer_name === selectedCustomer.name
              );
              return (
                <>
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase text-slate-500">Previous Bills ({customerBills.length})</h4>
                    {billsLoading ? (
                      <p className="text-xs text-slate-500">Loading bills...</p>
                    ) : customerBills.length === 0 ? (
                      <p className="text-xs text-slate-500">No previous bills found.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {customerBills.map((bill) => (
                          <div key={bill.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                            <div>
                              <p className="font-mono font-semibold text-brand-navy">{bill.receipt_number}</p>
                              <p className="text-slate-500">
                                {new Date(bill.created_at).toLocaleString()} · {bill.payment_method.toUpperCase()}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-semibold text-slate-900">LKR {bill.total.toFixed(2)}</p>
                              {bill.receipt_token && (
                                <a
                                  href={`/r/${bill.receipt_token}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[11px] font-semibold text-brand-blue hover:underline"
                                >
                                  View bill →
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase text-slate-500">Open Credit Bills</h4>
                    {custOpenBills.length === 0 ? (
                      <p className="text-xs text-slate-500">No unpaid credit bills.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {custOpenBills.map((bill) => (
                          <div key={bill.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                            <div>
                              <p className="font-mono font-semibold text-brand-navy">{bill.receipt_number}</p>
                              <p className="text-slate-500">
                                Due: LKR {bill.balance_due.toFixed(2)}
                                {bill.credit_due_date ? ` · Settle: ${new Date(bill.credit_due_date).toLocaleString()}` : ''}
                              </p>
                            </div>
                            {canManage && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={!writesEnabled}
                                onClick={() => {
                                  setPayBill(bill);
                                  setPayAmount(String(bill.balance_due));
                                  setPayMethod('cash');
                                }}
                              >
                                Pay Credit
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase text-slate-500">Credit Payment History</h4>
                    {custPayments.length === 0 ? (
                      <p className="text-xs text-slate-500">No credit payments recorded.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {custPayments.map((p) => (
                          <div key={p.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                            <div>
                              <p className="font-mono font-semibold text-brand-navy">
                                {p.receipt_number} · <span className="text-emerald-700">LKR {p.amount.toFixed(2)}</span>
                              </p>
                              <p className="text-slate-500 uppercase">
                                {p.payment_method.replace('_', ' ')} · {new Date(p.created_at).toLocaleString()}
                              </p>
                            </div>
                            <Button type="button" size="sm" variant="outline" onClick={() => setReceiptPayment(p)}>
                              Reprint
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      </div>
    )}

    {receiptPayment && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
          <div className="text-center border-b border-dashed border-slate-300 pb-3">
            <h3 className="text-base font-bold text-brand-navy">Credit Payment Receipt</h3>
            <p className="text-xs text-slate-500">{new Date(receiptPayment.created_at).toLocaleString()}</p>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between"><span className="text-slate-500">Original Bill:</span><span className="font-mono font-semibold">{receiptPayment.receipt_number}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Customer:</span><span className="font-semibold">{receiptPayment.customer_name}</span></div>
            {receiptPayment.customer_phone && <div className="flex justify-between"><span className="text-slate-500">Phone:</span><span>{receiptPayment.customer_phone}</span></div>}
            <div className="flex justify-between"><span className="text-slate-500">Payment Method:</span><span className="uppercase font-semibold">{receiptPayment.payment_method.replace('_', ' ')}</span></div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-emerald-700">
              <span>Amount Paid:</span>
              <span>LKR {receiptPayment.amount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-semibold text-rose-600">
              <span>Remaining Balance:</span>
              <span>LKR {receiptPayment.balance_due.toFixed(2)}</span>
            </div>
            <div className="pt-4 border-t border-dashed border-slate-300 text-slate-500">
              Customer Signature: _______________________
            </div>
          </div>
          <div className="print:hidden flex justify-end gap-2 pt-2 border-t border-brand-line">
            <Button type="button" variant="outline" onClick={() => setReceiptPayment(null)}>Close</Button>
            <Button type="button" onClick={() => window.print()}>Print Receipt</Button>
          </div>
        </div>
      </div>
    )}
  </section>;
}

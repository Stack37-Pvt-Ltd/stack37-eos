'use client';

import * as React from 'react';
import {
  Briefcase,
  UtensilsCrossed,
  CalendarClock,
  Wrench,
  Stethoscope,
  IdCard,
  Plus,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '../ui/button';

type EngineKey = 'b2b' | 'hospitality' | 'bookings' | 'jobs' | 'clinical' | 'memberships';

const ENGINES: Array<{ id: EngineKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'b2b', label: 'Showroom & B2B', icon: Briefcase },
  { id: 'hospitality', label: 'Hospitality & Floor', icon: UtensilsCrossed },
  { id: 'bookings', label: 'Bookings & Rentals', icon: CalendarClock },
  { id: 'jobs', label: 'Job Cards', icon: Wrench },
  { id: 'clinical', label: 'Clinical & Lab', icon: Stethoscope },
  { id: 'memberships', label: 'Memberships', icon: IdCard },
];

export function EnginesHubClient({
  organizationName,
  currency,
}: {
  organizationId: string;
  organizationName: string;
  currency: string;
}) {
  const [active, setActive] = React.useState<EngineKey>('b2b');

  // Engine 2: B2B Quote -> Order -> Delivery -> Invoice
  const [b2bDocs, setB2bDocs] = React.useState([
    { id: '1', docNumber: 'QT-2612-001', customer: 'Apex Builders (Pvt) Ltd', tier: 'Trade Contractor', stage: 'QUOTE', total: 48500 },
    { id: '2', docNumber: 'SO-2612-014', customer: 'Metro Interiors', tier: 'B2B Wholesale', stage: 'SALES_ORDER', total: 125000 },
  ]);

  // Engine 3: Hospitality Floor Map
  const [tables, setTables] = React.useState([
    { id: 't1', zone: 'Main Hall', label: 'T-01', seats: 4, status: 'VACANT' as const, total: 0 },
    { id: 't2', zone: 'Main Hall', label: 'T-02', seats: 2, status: 'SEATED' as const, total: 4200 },
    { id: 't3', zone: 'Terrace', label: 'T-03', seats: 6, status: 'KOT_SENT' as const, total: 11850 },
    { id: 't4', zone: 'Bar', label: 'B-01', seats: 2, status: 'BILL_PRINTED' as const, total: 6400 },
  ]);

  // Engine 4: Bookings
  const [bookings, setBookings] = React.useState([
    { id: 'b1', resource: 'Villa #02 (Ocean)', customer: 'D. Perera', window: 'Dec 02 – Dec 05', deposit: 25000, status: 'CHECKED_IN' },
    { id: 'b2', resource: 'Court A (Badminton)', customer: 'K. Fernando', window: 'Today 18:00–19:00', deposit: 1500, status: 'RESERVED' },
  ]);

  // Engine 5: Job Cards
  const [jobs, setJobs] = React.useState([
    { id: 'j1', jobNo: 'JOB-1042', customer: 'S. Jayawardena', asset: 'Toyota Aqua (WP-CAB-4412)', stage: 'IN_PROGRESS', estimate: 18500 },
    { id: 'j2', jobNo: 'JOB-1043', customer: 'N. Silva', asset: 'iPhone 15 Pro (Screen)', stage: 'READY', estimate: 42000 },
  ]);

  // Engine 6: Clinical Queue
  const [tokens, setTokens] = React.useState([
    { id: 'c1', token: 'Dr. Silva #014', patient: 'M. Wijesinghe', status: 'IN_ROOM', billable: 2500 },
    { id: 'c2', token: 'Dr. Silva #015', patient: 'R. Bandara', status: 'WAITING', billable: 2500 },
  ]);

  // Engine 7: Memberships
  const [members, setMembers] = React.useState([
    { id: 'm1', card: 'GYM-0084', name: 'A. Jayasinghe', plan: 'Annual Pro', status: 'ACTIVE', due: '2027-03-01' },
    { id: 'm2', card: 'GYM-0102', name: 'T. Mendis', plan: 'Monthly Fit', status: 'OVERDUE', due: '2026-11-28' },
  ]);
  const [scanCard, setScanCard] = React.useState('');

  const NEXT_B2B: Record<string, string> = {
    QUOTE: 'SALES_ORDER',
    SALES_ORDER: 'DELIVERY_NOTE',
    DELIVERY_NOTE: 'TAX_INVOICE',
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 rounded-xl border border-brand-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-brand-navy">Industry Operations Hub (Engines 2–7)</h1>
          <p className="text-xs text-slate-500">
            Consultative B2B, Hospitality Floor &amp; KOT, Bookings, Job Cards, Clinical Queue, and Memberships for {organizationName}.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ENGINES.map((eng) => {
            const Icon = eng.icon;
            const isActive = active === eng.id;
            return (
              <button
                key={eng.id}
                type="button"
                onClick={() => setActive(eng.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-brand-blue text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {eng.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Engine 2: Showroom & B2B */}
      {active === 'b2b' && (
        <section className="rounded-xl border border-brand-line bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-brand-navy">B2B Quote ➔ Order ➔ Delivery ➔ Tax Invoice Pipeline</h2>
            <Button
              size="sm"
              type="button"
              onClick={() =>
                setB2bDocs((prev) => [
                  {
                    id: String(Date.now()),
                    docNumber: `QT-2612-00${prev.length + 1}`,
                    customer: 'Walk-in B2B Buyer',
                    tier: 'Trade Contractor',
                    stage: 'QUOTE',
                    total: 15000,
                  },
                  ...prev,
                ])
              }
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> New Quote
            </Button>
          </div>
          <div className="divide-y divide-slate-100">
            {b2bDocs.map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <p className="font-semibold text-brand-navy">
                    {doc.docNumber} · {doc.customer}
                  </p>
                  <p className="text-slate-500">Tier: {doc.tier}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-slate-800">
                    {currency} {doc.total.toLocaleString()}
                  </span>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-brand-blue">
                    {doc.stage}
                  </span>
                  {NEXT_B2B[doc.stage] && (
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() =>
                        setB2bDocs((prev) =>
                          prev.map((d) => (d.id === doc.id ? { ...d, stage: NEXT_B2B[d.stage] } : d))
                        )
                      }
                    >
                      Advance <ArrowRight className="h-3 w-3 ml-1" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Engine 3: Hospitality Floor Map */}
      {active === 'hospitality' && (
        <section className="rounded-xl border border-brand-line bg-white p-4 space-y-3">
          <h2 className="text-sm font-bold text-brand-navy">2D Floor Map &amp; Multi-Station KOT</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {tables.map((t) => {
              const style =
                t.status === 'VACANT'
                  ? 'border-slate-200 bg-white'
                  : t.status === 'SEATED'
                  ? 'border-brand-blue bg-blue-50/40'
                  : t.status === 'KOT_SENT'
                  ? 'border-emerald-400 bg-emerald-50/40'
                  : 'border-amber-400 bg-amber-50/40';
              return (
                <div key={t.id} className={`rounded-xl border p-3 space-y-2 ${style}`}>
                  <div className="flex items-center justify-between text-xs font-bold text-brand-navy">
                    <span>{t.label} ({t.zone})</span>
                    <span>{t.seats}p</span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-600">{t.status}</p>
                  <p className="font-mono text-xs font-bold text-slate-800">
                    {currency} {t.total.toLocaleString()}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    className="w-full"
                    onClick={() =>
                      setTables((prev) =>
                        prev.map((item) =>
                          item.id === t.id
                            ? {
                                ...item,
                                status:
                                  item.status === 'VACANT'
                                    ? 'SEATED'
                                    : item.status === 'SEATED'
                                    ? 'KOT_SENT'
                                    : item.status === 'KOT_SENT'
                                    ? 'BILL_PRINTED'
                                    : 'VACANT',
                                total: item.status === 'BILL_PRINTED' ? 0 : item.total + 1500,
                              }
                            : item
                        )
                      )
                    }
                  >
                    Next Stage
                  </Button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Engine 4: Bookings & Rentals */}
      {active === 'bookings' && (
        <section className="rounded-xl border border-brand-line bg-white p-4 space-y-3">
          <h2 className="text-sm font-bold text-brand-navy">Calendar, Space &amp; Rental Matrix</h2>
          <div className="divide-y divide-slate-100">
            {bookings.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <p className="font-semibold text-brand-navy">{b.resource}</p>
                  <p className="text-slate-500">
                    {b.customer} · {b.window} · Deposit: {currency} {b.deposit.toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                    {b.status}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() =>
                      setBookings((prev) =>
                        prev.map((x) =>
                          x.id === b.id
                            ? { ...x, status: x.status === 'RESERVED' ? 'CHECKED_IN' : 'COMPLETED' }
                            : x
                        )
                      )
                    }
                  >
                    {b.status === 'RESERVED' ? 'Check In' : 'Check Out'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Engine 5: Job Cards */}
      {active === 'jobs' && (
        <section className="rounded-xl border border-brand-line bg-white p-4 space-y-3">
          <h2 className="text-sm font-bold text-brand-navy">Workshop &amp; Service Job Cards</h2>
          <div className="divide-y divide-slate-100">
            {jobs.map((j) => (
              <div key={j.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <p className="font-semibold text-brand-navy">
                    {j.jobNo} · {j.asset}
                  </p>
                  <p className="text-slate-500">Customer: {j.customer}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-slate-800">
                    {currency} {j.estimate.toLocaleString()}
                  </span>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-brand-blue">
                    {j.stage}
                  </span>
                  {j.stage !== 'DELIVERED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() =>
                        setJobs((prev) =>
                          prev.map((x) =>
                            x.id === j.id
                              ? { ...x, stage: x.stage === 'IN_PROGRESS' ? 'READY' : 'DELIVERED' }
                              : x
                          )
                        )
                      }
                    >
                      Advance
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Engine 6: Clinical Queue */}
      {active === 'clinical' && (
        <section className="rounded-xl border border-brand-line bg-white p-4 space-y-3">
          <h2 className="text-sm font-bold text-brand-navy">Clinical Queue, Consultation &amp; Lab Desk</h2>
          <div className="divide-y divide-slate-100">
            {tokens.map((tk) => (
              <div key={tk.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <p className="font-semibold text-brand-navy">
                    {tk.token} · {tk.patient}
                  </p>
                  <p className="text-slate-500">Billable Fee: {currency} {tk.billable.toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                    {tk.status}
                  </span>
                  {tk.status !== 'COMPLETED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() =>
                        setTokens((prev) =>
                          prev.map((x) =>
                            x.id === tk.id
                              ? { ...x, status: x.status === 'WAITING' ? 'IN_ROOM' : 'COMPLETED' }
                              : x
                          )
                        )
                      }
                    >
                      {tk.status === 'WAITING' ? 'Call Next' : 'Complete'}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Engine 7: Memberships & Attendance */}
      {active === 'memberships' && (
        <section className="rounded-xl border border-brand-line bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-brand-navy">Rapid Card Check-In &amp; Retainers</h2>
            <input
              type="text"
              value={scanCard}
              onChange={(e) => setScanCard(e.target.value)}
              placeholder="Scan Member / Student Card..."
              className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-mono"
            />
          </div>
          <div className="divide-y divide-slate-100">
            {members
              .filter(
                (m) =>
                  !scanCard.trim() ||
                  m.card.toLowerCase().includes(scanCard.toLowerCase()) ||
                  m.name.toLowerCase().includes(scanCard.toLowerCase())
              )
              .map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <p className="font-semibold text-brand-navy">
                      {m.card} · {m.name}
                    </p>
                    <p className="text-slate-500">
                      {m.plan} · Next Due: {m.due}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        m.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {m.status}
                    </span>
                    {m.status === 'OVERDUE' && (
                      <Button
                        size="sm"
                        type="button"
                        onClick={() =>
                          setMembers((prev) =>
                            prev.map((x) => (x.id === m.id ? { ...x, status: 'ACTIVE' } : x))
                          )
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Collect Fee
                      </Button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}

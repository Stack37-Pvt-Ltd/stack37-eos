import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertTriangle, ArrowRight, CalendarClock, Package, Receipt, ShoppingCart, TrendingUp } from 'lucide-react';
import { getBusinessConfiguration } from '../../../lib/auth/business-config';
import { resolveDefaultTenantRoute } from '../../../lib/auth/feature-access';
import { requireTenantAccess } from '../../../lib/auth/tenant-guard';
import { getLocalDayBounds, getLocalTodayDateString, resolveBusinessTimezone } from '../../../lib/localization/timezone';
import { createClient } from '../../../lib/supabase/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function TenantOverviewPage(props: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await props.params;
  const returnPath = `/w/${encodeURIComponent(tenantSlug)}`;
  const access = await requireTenantAccess(tenantSlug, returnPath);
  if (!access.authorized) return null;

  const { organization, membership } = access.context;
  const supabase = await createClient();
  const { data: memberRow } = await supabase
    .from('organization_members')
    .select('feature_access')
    .eq('id', membership.id)
    .maybeSingle();
  const featureAccess = (memberRow as { feature_access?: string[] | null } | null)?.feature_access;
  const canViewOverview =
    membership.is_owner || (Array.isArray(featureAccess) && featureAccess.includes('overview'));

  if (!canViewOverview) {
    redirect(resolveDefaultTenantRoute(tenantSlug, featureAccess, membership.is_owner));
  }

  const config = await getBusinessConfiguration(organization.id, membership.id);
  const currency = config?.organization.currency || 'LKR';
  const timeZone = resolveBusinessTimezone(
    config?.organization.countryCode,
    config?.organization.timezone
  );
  const todayStr = getLocalTodayDateString(timeZone);
  const { startIso, endIso } = getLocalDayBounds(todayStr, timeZone);

  const [{ data: summary }, { data: auditedBillsData }] = await Promise.all([
    supabase.rpc('get_tenant_overview_summary', {
      p_organization_id: organization.id,
      p_start_iso: startIso,
      p_end_iso: endIso,
    }),
    supabase
      .from('retail_sales')
      .select('id, receipt_number, total, payment_method, status, void_reason, payment_edited_at, created_at')
      .eq('organization_id', organization.id)
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      .or('status.eq.voided,payment_edited_at.not.is.null')
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  const s = (summary || {}) as {
    totalSalesToday?: number;
    billCount?: number;
    totalCostToday?: number;
    channelTotals?: { cash?: number; card?: number; uber?: number; pickme?: number; bank_transfer?: number };
    topProducts?: Array<{ name: string; qty: number; revenue: number }>;
    lowStockCount?: number;
    expiringCount?: number;
  };

  const totalSalesToday = Number(s.totalSalesToday || 0);
  const billCount = Number(s.billCount || 0);
  const totalCostToday = Number(s.totalCostToday || 0);
  const estimatedProfitToday = totalSalesToday - totalCostToday;
  const channelTotals = {
    cash: Number(s.channelTotals?.cash || 0),
    card: Number(s.channelTotals?.card || 0),
    uber: Number(s.channelTotals?.uber || 0),
    pickme: Number(s.channelTotals?.pickme || 0),
    bank_transfer: Number(s.channelTotals?.bank_transfer || 0),
  };
  const topProducts = (s.topProducts || []).slice(0, 5);
  const auditedBills = auditedBillsData || [];
  const lowStockCount = Number(s.lowStockCount || 0);
  const expiringCount = Number(s.expiringCount || 0);

  const fmt = (n: number) =>
    `${currency} ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const base = `/w/${encodeURIComponent(tenantSlug)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white p-4 shadow-md shadow-sky-100/70">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-600">Overview</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{organization.name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`${base}/retail`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-700 transition"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Open POS
          </Link>
          <Link
            href={`${base}/sales`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 transition"
          >
            <Receipt className="h-3.5 w-3.5" />
            View Sales
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 p-5 text-white shadow-md shadow-sky-200/80">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-sky-100">
            <span>Today&apos;s Sales</span>
            <TrendingUp className="h-4 w-4 text-sky-100" />
          </div>
          <p className="mt-2 text-2xl font-bold">{fmt(totalSalesToday)}</p>
          <p className="mt-1 text-xs text-sky-100">
            {billCount} bills · Est. Profit: <strong>{fmt(estimatedProfitToday)}</strong>
          </p>
        </div>

        <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-md shadow-sky-100/70">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Cash vs Card</span>
            <Receipt className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-sm font-bold text-slate-900">Cash: {fmt(channelTotals.cash)}</p>
          <p className="mt-1 text-sm font-semibold text-sky-700">Card: {fmt(channelTotals.card)}</p>
        </div>

        <Link
          href={`${base}/inventory`}
          className="rounded-2xl border border-sky-100 bg-white p-5 shadow-md shadow-sky-100/70 hover:border-sky-300 transition"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Low / Out of Stock</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{lowStockCount}</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-sky-600">
            Review Inventory <ArrowRight className="h-3 w-3" />
          </p>
        </Link>

        <Link
          href={`${base}/inventory`}
          className="rounded-2xl border border-sky-100 bg-white p-5 shadow-md shadow-sky-100/70 hover:border-sky-300 transition"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Expiring (≤ 30 Days)</span>
            <CalendarClock className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{expiringCount}</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-sky-600">
            Check Expiry Dates <ArrowRight className="h-3 w-3" />
          </p>
        </Link>
      </div>

      {/* Top Products & Owner Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-md shadow-sky-100/70 space-y-3">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-sky-600" />
            <h2 className="text-sm font-bold text-slate-900">Top 5 Products Today</h2>
          </div>
          {topProducts.length === 0 ? (
            <p className="text-xs text-slate-500">No sales recorded yet today.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {topProducts.map((p) => (
                <div
                  key={p.name}
                  className="flex items-center justify-between rounded-xl border border-sky-100 bg-sky-50/50 px-3 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{p.name}</p>
                    <p className="text-[11px] text-slate-500">{p.qty} units sold</p>
                  </div>
                  <span className="font-bold text-sky-700">{fmt(p.revenue)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-md shadow-sky-100/70 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Voided &amp; Edited Bills Today</h2>
            <Link href={`${base}/sales`} className="text-xs font-semibold text-sky-600 hover:underline">
              Open Sales →
            </Link>
          </div>
          {auditedBills.length === 0 ? (
            <div className="rounded-xl border border-dashed border-sky-200 bg-sky-50/40 p-4 text-center">
              <p className="text-xs text-slate-500">No voided or edited bills today.</p>
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              {auditedBills.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-sky-100 bg-sky-50/50 px-3 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{b.receipt_number}</p>
                    <p className="text-[11px] text-slate-500">
                      {b.status === 'voided' ? `Voided · ${b.void_reason || 'No reason'}` : 'Payment Edited'}
                    </p>
                  </div>
                  <span className="font-bold text-slate-900">{fmt(Number(b.total || 0))}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

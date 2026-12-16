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

  const [{ data: todaySales }, { data: products }, { data: balances }] = await Promise.all([
    supabase
      .from('retail_sales')
      .select('id, receipt_number, total, payment_method, status, void_reason, payment_edited_at, created_at, retail_sale_items(product_id, product_name, quantity, line_total)')
      .eq('organization_id', organization.id)
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('products')
      .select('id, name, expiry_date, cost_price')
      .eq('organization_id', organization.id)
      .eq('is_active', true)
      .limit(1000),
    supabase
      .from('inventory_balances')
      .select('product_id, quantity')
      .eq('organization_id', organization.id)
      .limit(2000),
  ]);

  const activeSales = (todaySales || []).filter((s) => s.status !== 'voided');
  const totalSalesToday = activeSales.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const billCount = activeSales.length;

  const costByProduct = new Map<string, number>();
  for (const p of products || []) {
    costByProduct.set(p.id, Number((p as { cost_price?: number | null }).cost_price || 0));
  }

  const channelTotals = { cash: 0, card: 0, uber: 0, pickme: 0, bank_transfer: 0 };
  const productTotals = new Map<string, { name: string; qty: number; revenue: number }>();
  let totalCostToday = 0;

  for (const sale of activeSales) {
    const pm = sale.payment_method;
    const amt = Number(sale.total || 0);
    if (pm === 'cash') channelTotals.cash += amt;
    else if (pm === 'external_card' || pm === 'card') channelTotals.card += amt;
    else if (pm === 'uber') channelTotals.uber += amt;
    else if (pm === 'pickme') channelTotals.pickme += amt;
    else if (pm === 'bank_transfer') channelTotals.bank_transfer += amt;

    const items = Array.isArray(sale.retail_sale_items) ? sale.retail_sale_items : [];
    for (const it of items as Array<{ product_id?: string | null; product_name: string; quantity: number; line_total: number }>) {
      const qty = Number(it.quantity || 0);
      if (it.product_id) {
        totalCostToday += qty * (costByProduct.get(it.product_id) || 0);
      }
      const cur = productTotals.get(it.product_name) || { name: it.product_name, qty: 0, revenue: 0 };
      cur.qty += qty;
      cur.revenue += Number(it.line_total || 0);
      productTotals.set(it.product_name, cur);
    }
  }
  const estimatedProfitToday = totalSalesToday - totalCostToday;

  const topProducts = Array.from(productTotals.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const auditedBills = (todaySales || [])
    .filter((s) => s.status === 'voided' || Boolean(s.payment_edited_at))
    .slice(0, 5);

  const qtyByProduct = new Map<string, number>();
  for (const b of balances || []) {
    qtyByProduct.set(b.product_id, (qtyByProduct.get(b.product_id) || 0) + Number(b.quantity || 0));
  }
  const lowStockCount = (products || []).filter((p) => (qtyByProduct.get(p.id) ?? 0) <= 5).length;

  const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const expiringCount = (products || []).filter(
    (p) => p.expiry_date && p.expiry_date <= in30Days
  ).length;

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

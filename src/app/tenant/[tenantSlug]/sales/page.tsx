import { getBusinessConfiguration } from '../../../../lib/auth/business-config';
import { hasFeatureAccess } from '../../../../lib/auth/feature-access';
import { requireTenantAccess } from '../../../../lib/auth/tenant-guard';
import { TenantAccessDenied } from '../../../../components/tenant/access-denied';
import { createClient } from '../../../../lib/supabase/server';
import { normalizeBranchRelation } from '../../../../lib/retail/branch-assignment';
import { DailySalesLog, type DailySaleEntry } from '../../../../components/tenant/daily-sales-log';
import { getLocalDayBounds, getLocalTodayDateString, resolveBusinessTimezone } from '../../../../lib/localization/timezone';
import { getStackiesAdminClient } from '../../../../lib/stackies/auth';

export const dynamic = 'force-dynamic';

export default async function SalesPage(props: {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ date?: string | string[]; branch?: string | string[] }>;
}) {
  const [{ tenantSlug }, searchParams] = await Promise.all([props.params, props.searchParams]);
  const returnPath = `/w/${encodeURIComponent(tenantSlug)}/sales`;
  const access = await requireTenantAccess(tenantSlug, returnPath);

  if (!access.authorized) return null;

  const { organization, membership } = access.context;
  const canViewSales = await hasFeatureAccess(organization.id, membership.id, membership.is_owner, 'sales');
  if (!canViewSales) {
    return <TenantAccessDenied tenantSlug={tenantSlug} reason="not_a_member" />;
  }
  const configuration = await getBusinessConfiguration(organization.id, membership.id);
  const currency = configuration?.organization.currency || 'LKR';
  const timeZone = resolveBusinessTimezone(
    configuration?.organization.countryCode,
    configuration?.organization.timezone
  );

  const rawDate = typeof searchParams.date === 'string' ? searchParams.date : '';
  const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getLocalTodayDateString(timeZone);
  const requestedBranch = typeof searchParams.branch === 'string' ? searchParams.branch : 'all';

  const supabase = await createClient();
  const { data: assignments } = await supabase
    .from('membership_branches')
    .select('branch_id, branches(id, name)')
    .eq('organization_id', organization.id)
    .eq('membership_id', membership.id);

  const branches = (assignments || []).flatMap((row) => normalizeBranchRelation(row.branches));
  const branchNameById = new Map(branches.map((b) => [b.id, b.name]));
  const selectedBranchId =
    requestedBranch !== 'all' && branches.some((b) => b.id === requestedBranch)
      ? requestedBranch
      : 'all';

  const { startIso: startOfDay, endIso: endOfDay } = getLocalDayBounds(selectedDate, timeZone);

  let query = supabase
    .from('retail_sales')
    .select(
      'id, receipt_number, status, void_reason, payment_edited_at, refunded_amount, payment_method, subtotal, discount_amount, tax_total, total, cash_tendered, change_due, provider_invoice_number, cheque_number, cheque_bank, cheque_date, created_at, branch_id, customer_id, customers(name, phone), retail_sale_items(product_name, sku, quantity, unit_price, line_total), retail_sale_tenders(payment_method, amount)'
    )
    .eq('organization_id', organization.id)
    .gte('created_at', startOfDay)
    .lte('created_at', endOfDay)
    .order('created_at', { ascending: false })
    .limit(500);

  if (selectedBranchId !== 'all') {
    query = query.eq('branch_id', selectedBranchId);
  }

  const { data: rows } = await query;

  const admin = getStackiesAdminClient();
  let refundQuery = admin
    .from('retail_sale_refunds')
    .select('refund_amount, payment_method')
    .eq('organization_id', organization.id)
    .gte('created_at', startOfDay)
    .lte('created_at', endOfDay);
  if (selectedBranchId !== 'all') {
    refundQuery = refundQuery.eq('branch_id', selectedBranchId);
  }
  const { data: refundRows } = await refundQuery;
  const todayRefundsTotal = (refundRows || []).reduce(
    (s, r) => s + Number(r.refund_amount || 0),
    0
  );
  const todayCashRefundsTotal = (refundRows || []).reduce(
    (s, r) => (r.payment_method === 'cash' ? s + Number(r.refund_amount || 0) : s),
    0
  );

  // Number walk-in customers chronologically starting at 001 each local business day
  const walkinNumberBySaleId = new Map<string, number>();
  let walkinCounter = 0;
  const chronologicalRows = [...(rows || [])].reverse();
  for (const row of chronologicalRows) {
    if (!row.customer_id) {
      walkinCounter += 1;
      walkinNumberBySaleId.set(row.id, walkinCounter);
    }
  }

  const sales: DailySaleEntry[] = (rows || []).map((row) => {
    const customerRel = row.customers as
      | { name?: string; phone?: string | null }
      | Array<{ name?: string; phone?: string | null }>
      | null;
    const customerObj = Array.isArray(customerRel) ? customerRel[0] : customerRel;
    const customerName = customerObj?.name;
    const customerPhone = customerObj?.phone || null;
    const walkinNum = walkinNumberBySaleId.get(row.id);
    const customerLabel = customerName || (walkinNum != null ? `Walk-in-${String(walkinNum).padStart(3, '0')}` : 'Walk-in-001');

    const rawItems = Array.isArray(row.retail_sale_items) ? row.retail_sale_items : [];
    const items = rawItems.map((item: { product_name: string; sku: string | null; quantity: number; unit_price: number; line_total: number }) => ({
      name: item.product_name,
      sku: item.sku || undefined,
      qty: Number(item.quantity || 0),
      unitPrice: Number(item.unit_price || 0),
      lineTotal: Number(item.line_total || 0),
    }));

    const rawTenders = Array.isArray(row.retail_sale_tenders) ? row.retail_sale_tenders : [];
    const tenders = rawTenders.map((t: { payment_method: string; amount: number }) => ({
      tender_type: t.payment_method,
      amount: Number(t.amount || 0),
    }));

    return {
      id: row.id,
      receipt_number: row.receipt_number,
      status: (row as { status?: string | null }).status ?? null,
      void_reason: (row as { void_reason?: string | null }).void_reason ?? null,
      payment_edited_at: (row as { payment_edited_at?: string | null }).payment_edited_at ?? null,
      refunded_amount: Number((row as { refunded_amount?: number | null }).refunded_amount ?? 0),
      customer_label: customerLabel,
      customer_phone: customerPhone,
      payment_method: row.payment_method,
      subtotal: Number(row.subtotal || 0),
      discount_total: Number(row.discount_amount || 0),
      tax_total: Number(row.tax_total || 0),
      total: Number(row.total || 0),
      cash_tendered: row.cash_tendered != null ? Number(row.cash_tendered) : null,
      change_due: row.change_due != null ? Number(row.change_due) : null,
      provider_invoice_number: (row as { provider_invoice_number?: string | null }).provider_invoice_number || null,
      cheque_number: (row as { cheque_number?: string | null }).cheque_number || null,
      cheque_bank: (row as { cheque_bank?: string | null }).cheque_bank || null,
      cheque_date: (row as { cheque_date?: string | null }).cheque_date || null,
      created_at: row.created_at,
      branch_name: branchNameById.get(row.branch_id) || null,
      items,
      tenders,
    };
  });

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="eyebrow">Transactions</p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Daily Sales Log</h1>
        <p className="text-sm text-slate-600">
          Review daily POS receipts, payment methods, and transaction totals.
        </p>
      </div>

      <DailySalesLog
        organizationId={organization.id}
        sales={sales}
        selectedDate={selectedDate}
        selectedBranchId={selectedBranchId}
        branches={branches}
        currency={currency}
        timeZone={timeZone}
        storeName={configuration?.organization.name || organization.name}
        todayRefundsTotal={todayRefundsTotal}
        todayCashRefundsTotal={todayCashRefundsTotal}
      />
    </div>
  );
}

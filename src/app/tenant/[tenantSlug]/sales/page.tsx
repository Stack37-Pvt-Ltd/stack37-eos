import { getBusinessConfiguration } from '../../../../lib/auth/business-config';
import { requireTenantAccess } from '../../../../lib/auth/tenant-guard';
import { createClient } from '../../../../lib/supabase/server';
import { normalizeBranchRelation } from '../../../../lib/retail/branch-assignment';
import { DailySalesLog, type DailySaleEntry } from '../../../../components/tenant/daily-sales-log';

export const dynamic = 'force-dynamic';

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

export default async function SalesPage(props: {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ date?: string | string[]; branch?: string | string[] }>;
}) {
  const [{ tenantSlug }, searchParams] = await Promise.all([props.params, props.searchParams]);
  const returnPath = `/w/${encodeURIComponent(tenantSlug)}/sales`;
  const access = await requireTenantAccess(tenantSlug, returnPath);

  if (!access.authorized) return null;

  const { organization, membership } = access.context;
  const configuration = await getBusinessConfiguration(organization.id, membership.id);
  const currency = configuration?.organization.currency || 'LKR';

  const rawDate = typeof searchParams.date === 'string' ? searchParams.date : '';
  const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayDateString();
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

  const startOfDay = `${selectedDate}T00:00:00.000Z`;
  const endOfDay = `${selectedDate}T23:59:59.999Z`;

  let query = supabase
    .from('retail_sales')
    .select(
      'id, receipt_number, payment_method, subtotal, discount_total, tax_total, total, cash_tendered, change_due, created_at, branch_id, customer_id, customers(name, phone), retail_sale_items(item_name, sku, qty, unit_price, line_total), retail_sale_tenders(tender_type, amount)'
    )
    .eq('organization_id', organization.id)
    .gte('created_at', startOfDay)
    .lte('created_at', endOfDay)
    .order('created_at', { ascending: false })
    .limit(200);

  let priorWalkinQuery = supabase
    .from('retail_sales')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organization.id)
    .is('customer_id', null)
    .lt('created_at', startOfDay);

  if (selectedBranchId !== 'all') {
    query = query.eq('branch_id', selectedBranchId);
    priorWalkinQuery = priorWalkinQuery.eq('branch_id', selectedBranchId);
  }

  const [{ data: rows }, { count: priorWalkinCount }] = await Promise.all([query, priorWalkinQuery]);

  // Number walk-in customers chronologically starting after the previous day's last walk-in count
  const walkinNumberBySaleId = new Map<string, number>();
  let walkinCounter = priorWalkinCount || 0;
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
    const items = rawItems.map((item: { item_name: string; sku: string | null; qty: number; unit_price: number; line_total: number }) => ({
      name: item.item_name,
      sku: item.sku || undefined,
      qty: Number(item.qty || 0),
      unitPrice: Number(item.unit_price || 0),
      lineTotal: Number(item.line_total || 0),
    }));

    const rawTenders = Array.isArray(row.retail_sale_tenders) ? row.retail_sale_tenders : [];
    const tenders = rawTenders.map((t: { tender_type: string; amount: number }) => ({
      tender_type: t.tender_type,
      amount: Number(t.amount || 0),
    }));

    return {
      id: row.id,
      receipt_number: row.receipt_number,
      customer_label: customerLabel,
      customer_phone: customerPhone,
      payment_method: row.payment_method,
      subtotal: Number(row.subtotal || 0),
      discount_total: Number(row.discount_total || 0),
      tax_total: Number(row.tax_total || 0),
      total: Number(row.total || 0),
      cash_tendered: row.cash_tendered != null ? Number(row.cash_tendered) : null,
      change_due: row.change_due != null ? Number(row.change_due) : null,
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
        sales={sales}
        selectedDate={selectedDate}
        selectedBranchId={selectedBranchId}
        branches={branches}
        currency={currency}
        storeName={configuration?.organization.name || organization.name}
      />
    </div>
  );
}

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
    .select('id, receipt_number, payment_method, subtotal, tax_total, total, created_at, branch_id')
    .eq('organization_id', organization.id)
    .gte('created_at', startOfDay)
    .lte('created_at', endOfDay)
    .order('created_at', { ascending: false })
    .limit(200);

  if (selectedBranchId !== 'all') {
    query = query.eq('branch_id', selectedBranchId);
  }

  const { data: rows } = await query;

  const sales: DailySaleEntry[] = (rows || []).map((row) => ({
    id: row.id,
    receipt_number: row.receipt_number,
    payment_method: row.payment_method,
    subtotal: Number(row.subtotal || 0),
    tax_total: Number(row.tax_total || 0),
    total: Number(row.total || 0),
    created_at: row.created_at,
    branch_name: branchNameById.get(row.branch_id) || null,
  }));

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
      />
    </div>
  );
}

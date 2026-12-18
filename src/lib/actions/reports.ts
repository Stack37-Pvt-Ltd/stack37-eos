'use server';

import { createClient } from '../supabase/server';
import { getStackiesAdminClient } from '../stackies/auth';

export type InventoryHealthItem = {
  name: string;
  sku: string;
  detail: string;
};

export type RetailReportData = {
  totalSales: number;
  totalNetProfit: number;
  orderCount: number;
  aov: number;
  totalDiscounts: number;
  voidedCount: number;
  voidedAmount: number;
  refundedAmount: number;
  topCustomers: Array<{ name: string; phone: string | null; total: number; orders: number }>;
  topProducts: Array<{ name: string; quantity: number; revenue: number }>;
  topPaymentMethods: Array<{ method: string; total: number; count: number }>;
  dailyPayments: Array<{ date: string; methods: Record<string, number>; total: number }>;
  salesByCashier: Array<{ cashier: string; orders: number; total: number }>;
  stockValueCost: number;
  stockValueRetail: number;
  inventoryHealth: {
    low: InventoryHealthItem[];
    out: InventoryHealthItem[];
    negative: InventoryHealthItem[];
    errors: InventoryHealthItem[];
    expiring: InventoryHealthItem[];
  };
};

export async function getReportsFingerprintAction(
  organizationId: string
): Promise<{ count: number; latestCreatedAt: string | null }> {
  try {
    const supabase = await createClient();
    const [{ count }, { data: latest }] = await Promise.all([
      supabase
        .from('retail_sales')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId),
      supabase
        .from('retail_sales')
        .select('created_at')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    return {
      count: count ?? 0,
      latestCreatedAt: (latest as { created_at?: string } | null)?.created_at ?? null,
    };
  } catch {
    return { count: -1, latestCreatedAt: null };
  }
}

export async function getRetailReportAction(
  organizationId: string,
  startIso: string | null,
  endIso: string | null
): Promise<{ data?: RetailReportData; error?: string }> {
  try {
    const supabase = await createClient();
    const { data: rpcSummary, error: rpcError } = await supabase.rpc('get_retail_report_summary', {
      p_organization_id: organizationId,
      p_start_iso: startIso,
      p_end_iso: endIso,
    });

    if (!rpcError && rpcSummary) {
      const s = rpcSummary as any;
      const cashierIds = (s.salesByCashier || [])
        .map((c: any) => c.cashier)
        .filter((id: string) => id && id !== 'POS Counter' && id.length === 36);
      const cashierNameMap = new Map<string, string>();
      if (cashierIds.length > 0) {
        try {
          const admin = getStackiesAdminClient();
          const { data: usersData } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
          for (const u of usersData?.users || []) {
            if (cashierIds.includes(u.id)) {
              const name = (u.user_metadata?.full_name as string) || (u.user_metadata?.name as string) || u.email || 'POS Counter';
              cashierNameMap.set(u.id, name);
            }
          }
        } catch {}
      }

      const { data: invProducts } = await supabase
        .from('products')
        .select('name, sku, cost_price, selling_price, expiry_date, inventory_balances(quantity_on_hand)')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .limit(5000);

      let stockValueCost = 0;
      let stockValueRetail = 0;
      const low: InventoryHealthItem[] = [];
      const out: InventoryHealthItem[] = [];
      const negative: InventoryHealthItem[] = [];
      const errors: InventoryHealthItem[] = [];
      const expiring: InventoryHealthItem[] = [];
      const now = Date.now();
      const in30Days = now + 30 * 86400000;

      for (const p of invProducts || []) {
        const bal = Array.isArray((p as any).inventory_balances)
          ? (p as any).inventory_balances[0]?.quantity_on_hand ?? 0
          : (p as any).inventory_balances?.quantity_on_hand ?? 0;
        const qty = Number(bal || 0);
        const cost = Number((p as any).cost_price || 0);
        const sell = Number((p as any).selling_price || 0);
        if (qty > 0) {
          stockValueCost += qty * cost;
          stockValueRetail += qty * sell;
        }
        if (qty < 0) negative.push({ name: p.name, sku: p.sku, detail: `${qty} qty` });
        else if (qty === 0) out.push({ name: p.name, sku: p.sku, detail: '0 qty' });
        else if (qty <= 5) low.push({ name: p.name, sku: p.sku, detail: `${qty} left` });
        if (sell <= 0 || (cost > 0 && sell < cost)) {
          errors.push({ name: p.name, sku: p.sku, detail: sell <= 0 ? 'Missing price' : 'Price < cost' });
        }
        if (p.expiry_date) {
          const expMs = Date.parse(p.expiry_date);
          if (!Number.isNaN(expMs) && expMs <= in30Days) {
            expiring.push({ name: p.name, sku: p.sku, detail: p.expiry_date });
          }
        }
      }

      return {
        data: {
          totalSales: Number(s.totalSales || 0),
          totalNetProfit: Number(s.totalNetProfit || 0),
          orderCount: Number(s.orderCount || 0),
          aov: Number(s.aov || 0),
          totalDiscounts: Number(s.totalDiscounts || 0),
          voidedCount: Number(s.voidedCount || 0),
          voidedAmount: Number(s.voidedAmount || 0),
          refundedAmount: Number(s.refundedAmount || 0),
          topCustomers: s.topCustomers || [],
          topProducts: s.topProducts || [],
          topPaymentMethods: s.topPaymentMethods || [],
          dailyPayments: s.dailyPayments || [],
          salesByCashier: (s.salesByCashier || []).map((c: any) => ({
            cashier: cashierNameMap.get(c.cashier) || (c.cashier?.length === 36 ? 'POS Counter' : c.cashier),
            orders: Number(c.orders || 0),
            total: Number(c.total || 0),
          })),
          stockValueCost,
          stockValueRetail,
          inventoryHealth: { low, out, negative, errors, expiring },
        },
      };
    }

    const rows: any[] = [];
    for (let from = 0; ; from += 1000) {
      let query = supabase
        .from('retail_sales')
        .select(
          'id, created_at, cashier_user_id, total, discount_amount, refunded_amount, payment_method, status, customer_id, customers(name, phone), retail_sale_items(product_name, quantity, line_total, products(cost_price)), retail_sale_tenders(payment_method, amount)'
        )
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .range(from, from + 999);

      if (startIso) query = query.gte('created_at', startIso);
      if (endIso) query = query.lte('created_at', endIso);

      const { data: batch, error } = await query;
      if (error) return { error: error.message };
      if (!batch || batch.length === 0) break;
      rows.push(...batch);
      if (batch.length < 1000) break;
    }

    let totalSales = 0;
    let totalCost = 0;
    let totalDiscounts = 0;
    let orderCount = 0;
    let voidedCount = 0;
    let voidedAmount = 0;
    let refundedAmount = 0;

    const customerMap = new Map<string, { name: string; phone: string | null; total: number; orders: number }>();
    const productMap = new Map<string, { name: string; quantity: number; revenue: number }>();
    const paymentMap = new Map<string, { method: string; total: number; count: number }>([
      ['cheque', { method: 'cheque', total: 0, count: 0 }],
      ['loyalty_points', { method: 'loyalty_points', total: 0, count: 0 }],
      ['store_credit', { method: 'store_credit', total: 0, count: 0 }],
    ]);
    const dailyMap = new Map<string, { date: string; methods: Record<string, number>; total: number }>();
    const cashierMap = new Map<string, { orders: number; total: number }>();

    const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' });

    for (const row of rows) {
      const saleTotal = Number(row.total || 0);
      if (row.status === 'voided') {
        voidedCount += 1;
        voidedAmount += saleTotal;
        continue;
      }

      totalSales += saleTotal;
      totalDiscounts += Number(row.discount_amount || 0);
      refundedAmount += Number(row.refunded_amount || 0);
      orderCount += 1;

      const dayKey = row.created_at ? dateFmt.format(new Date(row.created_at)) : 'Unknown';
      const dayEntry = dailyMap.get(dayKey) || { date: dayKey, methods: {}, total: 0 };
      dayEntry.total += saleTotal;

      const cashierId = row.cashier_user_id || 'unknown';
      const cPrev = cashierMap.get(cashierId) || { orders: 0, total: 0 };
      cPrev.orders += 1;
      cPrev.total += saleTotal;
      cashierMap.set(cashierId, cPrev);

      const cust = Array.isArray(row.customers) ? row.customers[0] : row.customers;
      if (row.customer_id && cust?.name) {
        const key = row.customer_id;
        const prev = customerMap.get(key) || { name: cust.name, phone: cust.phone || null, total: 0, orders: 0 };
        prev.total += saleTotal;
        prev.orders += 1;
        customerMap.set(key, prev);
      }

      const items = Array.isArray(row.retail_sale_items) ? row.retail_sale_items : [];
      for (const it of items) {
        const qty = Number(it.quantity || 0);
        const rev = Number(it.line_total || 0);
        const prod = Array.isArray(it.products) ? it.products[0] : it.products;
        const costPrice = Number(prod?.cost_price || 0);
        totalCost += qty * costPrice;

        const pName = it.product_name || 'Unknown';
        const prevP = productMap.get(pName) || { name: pName, quantity: 0, revenue: 0 };
        prevP.quantity += qty;
        prevP.revenue += rev;
        productMap.set(pName, prevP);
      }

      const tenders = Array.isArray(row.retail_sale_tenders) ? row.retail_sale_tenders : [];
      if (tenders.length > 0) {
        for (const t of tenders) {
          const m = String(t.payment_method || 'cash').toLowerCase();
          const amt = Number(t.amount || 0);
          const prevM = paymentMap.get(m) || { method: m, total: 0, count: 0 };
          prevM.total += amt;
          prevM.count += 1;
          paymentMap.set(m, prevM);
          dayEntry.methods[m] = (dayEntry.methods[m] || 0) + amt;
        }
      } else {
        const m = String(row.payment_method || 'cash').toLowerCase();
        const prevM = paymentMap.get(m) || { method: m, total: 0, count: 0 };
        prevM.total += saleTotal;
        prevM.count += 1;
        paymentMap.set(m, prevM);
        dayEntry.methods[m] = (dayEntry.methods[m] || 0) + saleTotal;
      }

      dailyMap.set(dayKey, dayEntry);
    }

    const cashierNameById = new Map<string, string>();
    try {
      const admin = getStackiesAdminClient();
      const { data: usersData } = await admin.auth.admin.listUsers({ perPage: 200 });
      for (const u of usersData?.users || []) {
        const metaName = (u.user_metadata?.full_name || u.user_metadata?.name || '').trim();
        const label = metaName || (u.email ? u.email.split('@')[0] : u.id.slice(0, 8));
        cashierNameById.set(u.id, label);
      }
    } catch {}

    const salesByCashier = Array.from(cashierMap.entries())
      .map(([id, stats]) => ({
        cashier: cashierNameById.get(id) || (id === 'unknown' ? 'POS Counter' : id.slice(0, 8)),
        orders: stats.orders,
        total: stats.total,
      }))
      .sort((a, b) => b.total - a.total);

    // Live inventory value & 5 Inventory Health buckets via get_branch_pos_catalog
    let stockValueCost = 0;
    let stockValueRetail = 0;
    const inventoryHealth: RetailReportData['inventoryHealth'] = {
      low: [],
      out: [],
      negative: [],
      errors: [],
      expiring: [],
    };

    const { data: branchRows } = await supabase
      .from('branches')
      .select('id')
      .eq('organization_id', organizationId)
      .limit(1);
    const firstBranchId = (branchRows as Array<{ id: string }> | null)?.[0]?.id || null;

    if (firstBranchId) {
      const { data: catalogData } = await supabase.rpc('get_branch_pos_catalog', {
        p_organization_id: organizationId,
        p_branch_id: firstBranchId,
      });
      for (const prod of (Array.isArray(catalogData) ? catalogData : []) as any[]) {
        const qty = Number(prod.quantity || 0);
        const name = prod.name || 'Unknown';
        const sku = prod.sku || '-';
        const sellingPrice = Number(prod.selling_price || 0);
        const costPrice = prod.cost_price != null ? Number(prod.cost_price) : null;

        if (qty > 0) {
          stockValueCost += qty * (costPrice ?? 0);
          stockValueRetail += qty * sellingPrice;
        }

        if (qty < 0) {
          inventoryHealth.negative.push({ name, sku, detail: `${qty} qty` });
        } else if (qty === 0) {
          inventoryHealth.out.push({ name, sku, detail: '0 left' });
        } else if (qty <= 5) {
          inventoryHealth.low.push({ name, sku, detail: `${qty} left` });
        }

        if (!prod.sku || sellingPrice <= 0 || costPrice == null || costPrice < 0) {
          inventoryHealth.errors.push({
            name,
            sku,
            detail: sellingPrice <= 0 ? 'Missing price' : 'Missing cost',
          });
        }
      }
      inventoryHealth.low.sort((a, b) => parseInt(a.detail, 10) - parseInt(b.detail, 10));
    }

    // Expiring soon & expired batches (up to next 30 days)
    const in30DaysStr = dateFmt.format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
    const { data: batchRows } = await supabase
      .from('inventory_batches')
      .select('expiry_date, quantity, products(name, sku, is_active)')
      .eq('organization_id', organizationId)
      .gt('quantity', 0)
      .lte('expiry_date', in30DaysStr)
      .order('expiry_date', { ascending: true })
      .limit(50);

    for (const b of (batchRows || []) as any[]) {
      const prod = Array.isArray(b.products) ? b.products[0] : b.products;
      if (!prod || prod.is_active === false) continue;
      inventoryHealth.expiring.push({
        name: prod.name || 'Unknown',
        sku: prod.sku || '-',
        detail: `Exp: ${b.expiry_date} (${Number(b.quantity || 0)} qty)`,
      });
    }

    const totalNetProfit = totalSales - totalCost;
    const aov = orderCount > 0 ? totalSales / orderCount : 0;

    return {
      data: {
        totalSales,
        totalNetProfit,
        orderCount,
        aov,
        totalDiscounts,
        voidedCount,
        voidedAmount,
        refundedAmount,
        topCustomers: Array.from(customerMap.values()).sort((a, b) => b.total - a.total),
        topProducts: Array.from(productMap.values()).sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue),
        topPaymentMethods: Array.from(paymentMap.values()).sort((a, b) => b.total - a.total),
        dailyPayments: Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date)),
        salesByCashier,
        stockValueCost,
        stockValueRetail,
        inventoryHealth,
      },
    };
  } catch (err: any) {
    return { error: err?.message || 'Failed to load report' };
  }
}

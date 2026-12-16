'use server';

import { createClient } from '../supabase/server';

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
  lowStockItems: Array<{ name: string; sku: string; quantity: number }>;
  expiringBatches: Array<{ name: string; batchCode: string | null; expiryDate: string; quantity: number }>;
};

export async function getRetailReportAction(
  organizationId: string,
  startIso: string | null,
  endIso: string | null
): Promise<{ data?: RetailReportData; error?: string }> {
  try {
    const supabase = await createClient();
    const rows: any[] = [];
    for (let from = 0; ; from += 1000) {
      let query = supabase
        .from('retail_sales')
        .select(
          'id, created_at, created_by, total, discount_amount, refunded_amount, payment_method, status, customer_id, customers(name, phone), retail_sale_items(product_name, quantity, line_total, products(cost_price)), retail_sale_tenders(payment_method, amount)'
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
    const paymentMap = new Map<string, { method: string; total: number; count: number }>();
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

      const cashierId = row.created_by || 'unknown';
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

    // Resolve cashier names
    const cashierNameById = new Map<string, string>();
    const { data: members } = await supabase
      .from('organization_members')
      .select('user_id, email')
      .eq('organization_id', organizationId);
    for (const m of (members || []) as any[]) {
      if (m.user_id && m.email) {
        cashierNameById.set(m.user_id, String(m.email).split('@')[0]);
      }
    }

    const salesByCashier = Array.from(cashierMap.entries())
      .map(([id, stats]) => ({
        cashier: cashierNameById.get(id) || (id === 'unknown' ? 'System' : id.slice(0, 8)),
        orders: stats.orders,
        total: stats.total,
      }))
      .sort((a, b) => b.total - a.total);

    // Live inventory value & low stock
    let stockValueCost = 0;
    let stockValueRetail = 0;
    const lowStockItems: Array<{ name: string; sku: string; quantity: number }> = [];

    const { data: invRows } = await supabase
      .from('branch_inventory')
      .select('quantity, products(name, sku, cost_price, selling_price)')
      .eq('organization_id', organizationId)
      .limit(2000);

    for (const r of (invRows || []) as any[]) {
      const qty = Number(r.quantity || 0);
      const prod = Array.isArray(r.products) ? r.products[0] : r.products;
      if (!prod) continue;
      if (qty > 0) {
        stockValueCost += qty * Number(prod.cost_price || 0);
        stockValueRetail += qty * Number(prod.selling_price || 0);
      }
      if (qty <= 5) {
        lowStockItems.push({ name: prod.name || 'Unknown', sku: prod.sku || '-', quantity: qty });
      }
    }
    lowStockItems.sort((a, b) => a.quantity - b.quantity);

    // Expiring soon batches (next 30 days)
    const todayStr = dateFmt.format(new Date());
    const in30DaysStr = dateFmt.format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
    const { data: batchRows } = await supabase
      .from('inventory_batches')
      .select('batch_code, expiry_date, quantity, products(name)')
      .eq('organization_id', organizationId)
      .gt('quantity', 0)
      .gte('expiry_date', todayStr)
      .lte('expiry_date', in30DaysStr)
      .order('expiry_date', { ascending: true })
      .limit(25);

    const expiringBatches = ((batchRows || []) as any[]).map((b) => {
      const prod = Array.isArray(b.products) ? b.products[0] : b.products;
      return {
        name: prod?.name || 'Unknown',
        batchCode: b.batch_code || null,
        expiryDate: b.expiry_date,
        quantity: Number(b.quantity || 0),
      };
    });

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
        topCustomers: Array.from(customerMap.values())
          .sort((a, b) => b.total - a.total)
          .slice(0, 10),
        topProducts: Array.from(productMap.values())
          .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
          .slice(0, 10),
        topPaymentMethods: Array.from(paymentMap.values()).sort((a, b) => b.total - a.total),
        dailyPayments: Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date)),
        salesByCashier,
        stockValueCost,
        stockValueRetail,
        lowStockItems: lowStockItems.slice(0, 20),
        expiringBatches,
      },
    };
  } catch (err: any) {
    return { error: err?.message || 'Failed to load report' };
  }
}

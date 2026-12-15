'use server';

import { createClient } from '../supabase/server';

export type RetailReportData = {
  totalSales: number;
  totalNetProfit: number;
  orderCount: number;
  topCustomers: Array<{ name: string; phone: string | null; total: number; orders: number }>;
  topProducts: Array<{ name: string; quantity: number; revenue: number }>;
  topPaymentMethods: Array<{ method: string; total: number; count: number }>;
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
          'id, total, discount_amount, payment_method, status, customer_id, customers(name, phone), retail_sale_items(product_name, quantity, line_total, products(cost_price)), retail_sale_tenders(payment_method, amount)'
        )
        .eq('organization_id', organizationId)
        .neq('status', 'voided')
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
    let totalDiscount = 0;
    let orderCount = 0;

    const customerMap = new Map<string, { name: string; phone: string | null; total: number; orders: number }>();
    const productMap = new Map<string, { name: string; quantity: number; revenue: number }>();
    const paymentMap = new Map<string, { method: string; total: number; count: number }>();

    for (const row of (rows || []) as any[]) {
      const saleTotal = Number(row.total || 0);
      totalSales += saleTotal;
      totalDiscount += Number(row.discount_amount || 0);
      orderCount += 1;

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
          const prevM = paymentMap.get(m) || { method: m, total: 0, count: 0 };
          prevM.total += Number(t.amount || 0);
          prevM.count += 1;
          paymentMap.set(m, prevM);
        }
      } else {
        const m = String(row.payment_method || 'cash').toLowerCase();
        const prevM = paymentMap.get(m) || { method: m, total: 0, count: 0 };
        prevM.total += saleTotal;
        prevM.count += 1;
        paymentMap.set(m, prevM);
      }
    }

    const totalNetProfit = totalSales - totalCost;

    return {
      data: {
        totalSales,
        totalNetProfit,
        orderCount,
        topCustomers: Array.from(customerMap.values())
          .sort((a, b) => b.total - a.total)
          .slice(0, 10),
        topProducts: Array.from(productMap.values())
          .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
          .slice(0, 10),
        topPaymentMethods: Array.from(paymentMap.values()).sort((a, b) => b.total - a.total),
      },
    };
  } catch (err: any) {
    return { error: err?.message || 'Failed to load report' };
  }
}

'use server';

import { createClient } from '../supabase/server';
import { getLocalDayBounds } from '../localization/timezone';
import type { DailySaleEntry } from '../../components/tenant/daily-sales-log';

export async function getDailySalesDeltaAction(input: {
  organizationId: string;
  date: string;
  branchId: string;
  timeZone: string;
  sinceIso?: string | null;
  branchNames?: Record<string, string>;
}): Promise<{ sales: DailySaleEntry[]; isDelta: boolean; totalCount?: number; error?: string }> {
  try {
    const supabase = await createClient();
    const { startIso: startOfDay, endIso: endOfDay } = getLocalDayBounds(input.date, input.timeZone);
    const isDelta = Boolean(input.sinceIso);

    let query = supabase
      .from('retail_sales')
      .select(
        'id, receipt_number, status, void_reason, payment_edited_at, refunded_amount, payment_method, subtotal, discount_amount, loyalty_points_redeemed, store_credit_used, tax_total, total, cash_tendered, change_due, provider_invoice_number, cheque_number, cheque_bank, cheque_date, created_at, branch_id, customer_id, customers(name, phone), retail_sale_items(product_name, sku, quantity, unit_price, line_total), retail_sale_tenders(payment_method, amount)'
      )
      .eq('organization_id', input.organizationId)
      .gte('created_at', startOfDay)
      .lte('created_at', endOfDay)
      .order('created_at', { ascending: false })
      .limit(500);

    if (input.branchId !== 'all') {
      query = query.eq('branch_id', input.branchId);
    }

    if (input.sinceIso) {
      query = query.or(
        `created_at.gt.${input.sinceIso},payment_edited_at.gt.${input.sinceIso},status.eq.voided`
      );
    }

    const { data: rows, error } = await query;
    if (error) return { sales: [], isDelta, error: error.message };

    const walkinNumberBySaleId = new Map<string, number>();
    let walkinCounter = 0;
    const chronologicalRows = [...(rows || [])].reverse();
    for (const row of chronologicalRows) {
      if (!row.customer_id) {
        walkinCounter += 1;
        walkinNumberBySaleId.set(row.id, walkinCounter);
      }
    }

    const branchNames = input.branchNames || {};
    const sales: DailySaleEntry[] = (rows || []).map((row) => {
      const customerRel = row.customers as
        | { name?: string; phone?: string | null }
        | Array<{ name?: string; phone?: string | null }>
        | null;
      const customerObj = Array.isArray(customerRel) ? customerRel[0] : customerRel;
      const customerName = customerObj?.name;
      const customerPhone = customerObj?.phone || null;
      const walkinNum = walkinNumberBySaleId.get(row.id);
      const customerLabel =
        customerName ||
        (walkinNum != null ? `Walk-in-${String(walkinNum).padStart(3, '0')}` : 'Walk-in');

      const rawItems = Array.isArray(row.retail_sale_items) ? row.retail_sale_items : [];
      const items = rawItems.map(
        (item: {
          product_name: string;
          sku: string | null;
          quantity: number;
          unit_price: number;
          line_total: number;
        }) => ({
          name: item.product_name,
          sku: item.sku || undefined,
          qty: Number(item.quantity || 0),
          unitPrice: Number(item.unit_price || 0),
          lineTotal: Number(item.line_total || 0),
        })
      );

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
        loyalty_points_redeemed: Number((row as { loyalty_points_redeemed?: number | null }).loyalty_points_redeemed || 0),
        store_credit_used: Number((row as { store_credit_used?: number | null }).store_credit_used || 0),
        tax_total: Number(row.tax_total || 0),
        total: Number(row.total || 0),
        cash_tendered: row.cash_tendered != null ? Number(row.cash_tendered) : null,
        change_due: row.change_due != null ? Number(row.change_due) : null,
        provider_invoice_number:
          (row as { provider_invoice_number?: string | null }).provider_invoice_number || null,
        cheque_number: (row as { cheque_number?: string | null }).cheque_number || null,
        cheque_bank: (row as { cheque_bank?: string | null }).cheque_bank || null,
        cheque_date: (row as { cheque_date?: string | null }).cheque_date || null,
        created_at: row.created_at,
        branch_name: branchNames[row.branch_id] || null,
        items,
        tenders,
      };
    });

    let totalCount: number | undefined;
    if (isDelta) {
      let countQuery = supabase
        .from('retail_sales')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', input.organizationId)
        .gte('created_at', startOfDay)
        .lte('created_at', endOfDay);
      if (input.branchId && input.branchId !== 'all') {
        countQuery = countQuery.eq('branch_id', input.branchId);
      }
      const { count } = await countQuery;
      if (typeof count === 'number') totalCount = count;
    }

    return { sales, isDelta, totalCount };
  } catch (err) {
    return {
      sales: [],
      isDelta: Boolean(input.sinceIso),
      error: err instanceof Error ? err.message : 'Failed to load sales',
    };
  }
}

export type BillActivityEntry = {
  id: string;
  receipt_number: string;
  status: string | null;
  void_reason: string | null;
  voided_at: string | null;
  payment_edited_at: string | null;
  payment_method: string;
  total: number;
  created_at: string;
  customer_name: string | null;
};

export async function getBillActivityAction(
  organizationId: string
): Promise<{ bills: BillActivityEntry[]; error?: string }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('retail_sales')
      .select(
        'id, receipt_number, status, void_reason, voided_at, payment_edited_at, payment_method, total, created_at, customers(name)'
      )
      .eq('organization_id', organizationId)
      .or('status.eq.voided,payment_edited_at.not.is.null')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) return { bills: [], error: error.message };

    const bills: BillActivityEntry[] = (data || []).map((row: any) => {
      const cust = Array.isArray(row.customers) ? row.customers[0] : row.customers;
      return {
        id: row.id,
        receipt_number: row.receipt_number,
        status: row.status ?? null,
        void_reason: row.void_reason ?? null,
        voided_at: row.voided_at ?? null,
        payment_edited_at: row.payment_edited_at ?? null,
        payment_method: row.payment_method || 'cash',
        total: Number(row.total || 0),
        created_at: row.created_at,
        customer_name: cust?.name || null,
      };
    });

    return { bills };
  } catch (err: any) {
    return { bills: [], error: err?.message || 'Failed to load bill activity' };
  }
}

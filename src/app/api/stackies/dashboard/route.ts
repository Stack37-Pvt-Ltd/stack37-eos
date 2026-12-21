import { NextResponse } from 'next/server';
import {
  getStackiesAdminClient,
  getStackiesSession,
  normalizePhone,
} from '../../../../lib/stackies/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getStackiesSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getStackiesAdminClient();
  const normPhone = normalizePhone(session.phone);
  const phoneVariants = Array.from(
    new Set([
      normPhone,
      session.phone,
      normPhone.startsWith('0') ? `+94${normPhone.slice(1)}` : normPhone,
      normPhone.startsWith('0') ? `94${normPhone.slice(1)}` : normPhone,
    ])
  );

  const { data: customerRows } = await supabase
    .from('customers')
    .select('id, organization_id')
    .in('phone', phoneVariants);

  const customerIds = (customerRows || []).map((c) => c.id);
  if (customerIds.length === 0) {
    return NextResponse.json({ paidVendors: [], ebills: [] });
  }

  const { data: salesRows } = await supabase
    .from('retail_sales')
    .select(
      'id, receipt_number, subtotal, discount_amount, loyalty_points_redeemed, store_credit_used, tax_total, total, cash_tendered, change_due, payment_method, status, created_at, organization_id, organizations(id, name, slug, currency), retail_sale_items(product_name, quantity, unit_price, line_total), retail_sale_tenders(payment_method, amount)'
    )
    .in('customer_id', customerIds)
    .neq('status', 'voided')
    .order('created_at', { ascending: false })
    .limit(100);

  const vendorMap = new Map<
    string,
    { id: string; name: string; slug: string; visits: number; lastPaidAt: string; points: number }
  >();

  const ebills = (salesRows || []).map((sale) => {
    const orgRel = sale.organizations as
      | { id?: string; name?: string; slug?: string; currency?: string }
      | Array<{ id?: string; name?: string; slug?: string; currency?: string }>
      | null;
    const org = Array.isArray(orgRel) ? orgRel[0] : orgRel;
    const vendorName = org?.name || 'Partner Store';
    const vendorSlug = org?.slug || '';
    const currency = org?.currency || 'LKR';
    const total = Number(sale.total || 0);
    const earnedPoints = Math.floor(total / 100);

    const existing = vendorMap.get(sale.organization_id);
    if (!existing) {
      vendorMap.set(sale.organization_id, {
        id: sale.organization_id,
        name: vendorName,
        slug: vendorSlug,
        visits: 1,
        lastPaidAt: new Date(sale.created_at).toLocaleDateString('en-CA', {
          timeZone: 'Asia/Colombo',
        }),
        points: earnedPoints,
      });
    } else {
      existing.visits += 1;
      existing.points += earnedPoints;
    }

    const rawItems = Array.isArray(sale.retail_sale_items) ? sale.retail_sale_items : [];
    const items = rawItems.map((it: { product_name: string; quantity: number; unit_price: number; line_total: number }) => ({
      name: it.product_name,
      quantity: Number(it.quantity || 0),
      unitPrice: Number(it.unit_price || 0),
      lineTotal: Number(it.line_total || 0),
    }));

    const rawTenders = Array.isArray(sale.retail_sale_tenders) ? sale.retail_sale_tenders : [];
    const tenders = rawTenders.map((t: { payment_method: string; amount: number }) => ({
      method: t.payment_method,
      amount: Number(t.amount || 0),
    }));

    return {
      id: sale.id,
      receiptNumber: sale.receipt_number,
      vendorName,
      date: new Date(sale.created_at).toLocaleString('en-CA', {
        timeZone: 'Asia/Colombo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      subtotal: Number(sale.subtotal ?? total),
      discountAmount: Number(sale.discount_amount ?? 0),
      loyaltyPointsRedeemed: Number(sale.loyalty_points_redeemed ?? 0),
      storeCreditUsed: Number(sale.store_credit_used ?? 0),
      taxTotal: Number(sale.tax_total ?? 0),
      total,
      cashTendered: sale.cash_tendered != null ? Number(sale.cash_tendered) : null,
      changeDue: sale.change_due != null ? Number(sale.change_due) : null,
      tenders,
      currency,
      paymentMethod: sale.payment_method,
      items,
    };
  });

  return NextResponse.json({
    paidVendors: Array.from(vendorMap.values()),
    ebills,
  });
}

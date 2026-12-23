'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { createClient } from '../supabase/server';
import { getStackiesAdminClient } from '../stackies/auth';

const MANAGER_ROLES = new Set(['owner', 'admin', 'branch_manager']);

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPin(pin: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(pin, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

async function verifyManagerPinInternal(organizationId: string, pin: string): Promise<boolean> {
  if (!/^\d{4,6}$/.test(pin.trim())) return false;
  const admin = getStackiesAdminClient();
  const { data: rows } = await admin
    .from('organization_members')
    .select('id, is_owner, feature_access, manager_pin_hash')
    .eq('organization_id', organizationId)
    .not('manager_pin_hash', 'is', null);

  for (const row of rows || []) {
    const hasAccess =
      row.is_owner ||
      (Array.isArray(row.feature_access) && row.feature_access.includes('sales'));
    if (hasAccess && row.manager_pin_hash && verifyPin(pin.trim(), row.manager_pin_hash)) {
      return true;
    }
  }
  return false;
}

export async function verifyManagerPinAction(input: {
  organizationId: string;
  pin: string;
}): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { ok: false, error: 'Unauthorized' };

  const valid = await verifyManagerPinInternal(input.organizationId, input.pin);
  return valid ? { ok: true } : { ok: false, error: 'Invalid Branch Manager PIN.' };
}

export async function setMyManagerPinAction(input: {
  organizationId: string;
  pin: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!/^\d{4,6}$/.test(input.pin.trim())) {
    return { ok: false, error: 'Manager PIN must be 4 to 6 digits.' };
  }
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { ok: false, error: 'Unauthorized' };

  const admin = getStackiesAdminClient();
  const { data: membership } = await admin
    .from('organization_members')
    .select('id, is_owner, feature_access')
    .eq('organization_id', input.organizationId)
    .eq('user_id', userData.user.id)
    .maybeSingle();

  const canSetPin =
    membership &&
    (membership.is_owner ||
      (Array.isArray(membership.feature_access) && membership.feature_access.includes('sales')));

  if (!canSetPin) {
    return { ok: false, error: 'Only a Branch Manager or above can set a Manager PIN.' };
  }

  const { error } = await admin
    .from('organization_members')
    .update({ manager_pin_hash: hashPin(input.pin.trim()) })
    .eq('id', membership.id);

  if (error) return { ok: false, error: 'Could not save Manager PIN.' };
  return { ok: true };
}

export async function voidSaleWithManagerPinAction(input: {
  organizationId: string;
  tenantSlug?: string;
  saleId: string;
  pin: string;
  reason: string;
}): Promise<{ ok: boolean; error?: string; productIds?: string[]; customerId?: string | null }> {
  const reason = input.reason.trim();
  if (!reason) return { ok: false, error: 'Please select a void reason.' };

  const valid = await verifyManagerPinInternal(input.organizationId, input.pin);
  if (!valid) return { ok: false, error: 'Invalid Branch Manager PIN.' };

  const admin = getStackiesAdminClient();
  const { data: sale } = await admin
    .from('retail_sales')
    .select('id, organization_id, branch_id, status, customer_id, total, loyalty_points_redeemed, store_credit_used')
    .eq('id', input.saleId)
    .eq('organization_id', input.organizationId)
    .single();

  if (!sale) return { ok: false, error: 'Sale not found.' };
  if (sale.status === 'voided') return { ok: false, error: 'This bill is already voided.' };

  const { error: updateErr } = await admin
    .from('retail_sales')
    .update({
      status: 'voided',
      void_reason: reason,
      voided_at: new Date().toISOString(),
    })
    .eq('id', sale.id);

  if (updateErr) return { ok: false, error: updateErr.message };

  // Restore inventory balances for voided items
  const { data: items } = await admin
    .from('retail_sale_items')
    .select('product_id, quantity')
    .eq('sale_id', sale.id);

  for (const item of items || []) {
    if (!item.product_id || !sale.branch_id) continue;
    const { data: bal } = await admin
      .from('inventory_balances')
      .select('quantity')
      .eq('organization_id', sale.organization_id)
      .eq('branch_id', sale.branch_id)
      .eq('product_id', item.product_id)
      .maybeSingle();

    if (bal) {
      await admin
        .from('inventory_balances')
        .update({ quantity: Number(bal.quantity || 0) + Number(item.quantity || 0) })
        .eq('organization_id', sale.organization_id)
        .eq('branch_id', sale.branch_id)
        .eq('product_id', item.product_id);
    }

    const { data: branchInv } = await admin
      .from('branch_inventory')
      .select('quantity')
      .eq('branch_id', sale.branch_id)
      .eq('product_id', item.product_id)
      .maybeSingle();

    if (branchInv) {
      await admin
        .from('branch_inventory')
        .update({
          quantity: Number(branchInv.quantity || 0) + Number(item.quantity || 0),
          updated_at: new Date().toISOString(),
        })
        .eq('branch_id', sale.branch_id)
        .eq('product_id', item.product_id);
    }
  }

  // Reverse loyalty points & store credit for voided bill
  if (sale.customer_id) {
    const redeemed = Number((sale as any).loyalty_points_redeemed || 0);
    const storeCreditUsed = Number((sale as any).store_credit_used || 0);
    const earned = Math.floor(Number((sale as any).total || 0) / 100);
    const { data: cust } = await admin
      .from('customers')
      .select('loyalty_points, store_credit_balance')
      .eq('id', sale.customer_id)
      .maybeSingle();
    if (cust) {
      const nextLoyalty = Math.max(0, Number(cust.loyalty_points || 0) + redeemed - earned);
      const nextCredit = Number(cust.store_credit_balance || 0) + storeCreditUsed;
      await admin
        .from('customers')
        .update({
          loyalty_points: nextLoyalty,
          store_credit_balance: nextCredit,
          updated_at: new Date().toISOString(),
        })
        .eq('id', sale.customer_id);
    }
  }

  if (input.tenantSlug) {
    revalidatePath(`/w/${encodeURIComponent(input.tenantSlug)}/sales`);
  }
  return {
    ok: true,
    productIds: (items || []).map((i: { product_id?: string | null }) => i.product_id).filter((id): id is string => Boolean(id)),
    customerId: sale.customer_id ?? null,
  };
}

export async function updateSalePaymentWithManagerPinAction(input: {
  organizationId: string;
  tenantSlug?: string;
  saleId: string;
  pin: string;
  tenders: Array<{ method: string; amount: number }>;
}): Promise<{ ok: boolean; error?: string }> {
  const valid = await verifyManagerPinInternal(input.organizationId, input.pin);
  if (!valid) return { ok: false, error: 'Invalid Branch Manager PIN.' };

  if (!input.tenders.length) {
    return { ok: false, error: 'At least one payment method is required.' };
  }

  const admin = getStackiesAdminClient();
  const { data: sale } = await admin
    .from('retail_sales')
    .select('id, total, status')
    .eq('id', input.saleId)
    .eq('organization_id', input.organizationId)
    .single();

  if (!sale) return { ok: false, error: 'Sale not found.' };
  if (sale.status === 'voided') {
    return { ok: false, error: 'Cannot edit payment on a voided bill.' };
  }

  const sum = Math.round(input.tenders.reduce((s, t) => s + Number(t.amount || 0), 0) * 100) / 100;
  const total = Math.round(Number(sale.total || 0) * 100) / 100;
  if (Math.abs(sum - total) > 0.01) {
    return {
      ok: false,
      error: `Split amounts (${sum.toFixed(2)}) must equal bill total (${total.toFixed(2)}).`,
    };
  }

  const primary = input.tenders[0].method;
  const dbPaymentMethod = primary === 'card' ? 'external_card' : primary;

  const { error: updateErr } = await admin
    .from('retail_sales')
    .update({
      payment_method: dbPaymentMethod,
      payment_edited_at: new Date().toISOString(),
    })
    .eq('id', sale.id);

  if (updateErr) return { ok: false, error: updateErr.message };

  await admin.from('retail_sale_tenders').delete().eq('sale_id', sale.id);
  const tenderRows = input.tenders.map((t) => ({
    sale_id: sale.id,
    payment_method: t.method === 'external_card' ? 'card' : t.method,
    amount: Number(t.amount),
  }));
  const { error: tenderErr } = await admin.from('retail_sale_tenders').insert(tenderRows);
  if (tenderErr) return { ok: false, error: tenderErr.message };

  if (input.tenantSlug) {
    revalidatePath(`/w/${encodeURIComponent(input.tenantSlug)}/sales`);
  }
  return { ok: true };
}

export async function refundSaleItemsWithManagerPinAction(input: {
  organizationId: string;
  tenantSlug?: string;
  saleId: string;
  pin: string;
  paymentMethod: 'cash' | 'card' | 'store_credit';
  reason: string;
  items: Array<{ name: string; sku?: string; qty: number; unitPrice: number }>;
}): Promise<{ ok: boolean; error?: string }> {
  const valid = await verifyManagerPinInternal(input.organizationId, input.pin);
  if (!valid) return { ok: false, error: 'Invalid Branch Manager PIN.' };

  const reason = input.reason.trim();
  if (!reason) return { ok: false, error: 'Please enter a refund reason.' };

  const returnedItems = input.items.filter((it) => it.qty > 0);
  if (returnedItems.length === 0) {
    return { ok: false, error: 'Select at least one item quantity to refund.' };
  }

  const refundAmount =
    Math.round(returnedItems.reduce((s, it) => s + it.qty * it.unitPrice, 0) * 100) / 100;
  if (refundAmount <= 0) {
    return { ok: false, error: 'Refund amount must be greater than zero.' };
  }

  const admin = getStackiesAdminClient();
  const { data: sale } = await admin
    .from('retail_sales')
    .select('id, organization_id, branch_id, receipt_number, total, refunded_amount, status')
    .eq('id', input.saleId)
    .eq('organization_id', input.organizationId)
    .single();

  if (!sale) return { ok: false, error: 'Sale not found.' };
  if (sale.status === 'voided') {
    return { ok: false, error: 'Cannot refund a voided bill.' };
  }

  const prevRefunded = Number((sale as { refunded_amount?: number }).refunded_amount || 0);
  if (prevRefunded + refundAmount > Number(sale.total || 0) + 0.01) {
    return { ok: false, error: 'Refund exceeds remaining bill total.' };
  }

  const { error: insertErr } = await admin.from('retail_sale_refunds').insert({
    organization_id: sale.organization_id,
    branch_id: sale.branch_id,
    original_sale_id: sale.id,
    original_receipt_number: sale.receipt_number,
    refund_amount: refundAmount,
    payment_method: input.paymentMethod,
    reason,
    items: returnedItems,
  });

  if (insertErr) return { ok: false, error: insertErr.message };

  await admin
    .from('retail_sales')
    .update({ refunded_amount: prevRefunded + refundAmount })
    .eq('id', sale.id);

  if (sale.branch_id) {
    const { data: saleItems } = await admin
      .from('retail_sale_items')
      .select('product_id, product_name')
      .eq('sale_id', sale.id);

    for (const ret of returnedItems) {
      const match = (saleItems || []).find((si) => si.product_name === ret.name);
      if (!match?.product_id) continue;
      const { data: bal } = await admin
        .from('inventory_balances')
        .select('quantity')
        .eq('organization_id', sale.organization_id)
        .eq('branch_id', sale.branch_id)
        .eq('product_id', match.product_id)
        .maybeSingle();

      if (bal) {
        await admin
          .from('inventory_balances')
          .update({ quantity: Number(bal.quantity || 0) + Number(ret.qty) })
          .eq('organization_id', sale.organization_id)
          .eq('branch_id', sale.branch_id)
          .eq('product_id', match.product_id);
      }
    }
  }

  if (input.tenantSlug) {
    revalidatePath(`/w/${encodeURIComponent(input.tenantSlug)}/sales`);
  }
  return { ok: true };
}

export type EditableSalePayload = {
  id: string;
  receipt_number: string;
  branch_id: string | null;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  discount_amount: number;
  loyalty_points_redeemed: number;
  store_credit_used: number;
  cash_tendered: number | null;
  payment_method: string;
  items: Array<{
    product_id: string;
    product_name: string;
    sku: string | null;
    quantity: number;
    unit_price: number;
    cost_price: number;
  }>;
  tenders: Array<{
    payment_method: string;
    amount: number;
  }>;
};

export async function getSaleForEditAction(
  organizationId: string,
  saleId: string
): Promise<{ sale?: EditableSalePayload; error?: string }> {
  const admin = getStackiesAdminClient();
  const { data, error } = await admin
    .from('retail_sales')
    .select(
      'id, receipt_number, branch_id, customer_id, status, discount_amount, loyalty_points_redeemed, store_credit_used, cash_tendered, payment_method, customers(name, phone), retail_sale_items(product_id, product_name, sku, quantity, unit_price), retail_sale_tenders(payment_method, amount)'
    )
    .eq('organization_id', organizationId)
    .eq('id', saleId)
    .maybeSingle();

  if (error || !data) return { error: error?.message || 'Sale not found.' };
  if (data.status === 'voided') return { error: 'Cannot edit a voided invoice.' };

  const cust = Array.isArray((data as any).customers) ? (data as any).customers[0] : (data as any).customers;
  return {
    sale: {
      id: data.id,
      receipt_number: data.receipt_number,
      branch_id: data.branch_id ?? null,
      customer_id: data.customer_id ?? null,
      customer_name: cust?.name ?? null,
      customer_phone: cust?.phone ?? null,
      discount_amount: Number(data.discount_amount || 0),
      loyalty_points_redeemed: Number(data.loyalty_points_redeemed || 0),
      store_credit_used: Number(data.store_credit_used || 0),
      cash_tendered: data.cash_tendered != null ? Number(data.cash_tendered) : null,
      payment_method: data.payment_method || 'cash',
      items: Array.isArray((data as any).retail_sale_items)
        ? (data as any).retail_sale_items.map((it: any) => ({
            product_id: it.product_id,
            product_name: it.product_name,
            sku: it.sku ?? null,
            quantity: Number(it.quantity || 0),
            unit_price: Number(it.unit_price || 0),
            cost_price: 0,
          }))
        : [],
      tenders: Array.isArray((data as any).retail_sale_tenders)
        ? (data as any).retail_sale_tenders.map((t: any) => ({
            payment_method: t.payment_method,
            amount: Number(t.amount || 0),
          }))
        : [],
    },
  };
}

export async function updateRetailSaleAction(input: {
  organizationId: string;
  tenantSlug?: string;
  saleId: string;
  customerId: string | null;
  subtotal: number;
  discountAmount: number;
  loyaltyPointsRedeemed: number;
  storeCreditUsed: number;
  taxTotal: number;
  total: number;
  paymentMethod: string;
  items: Array<{
    productId: string;
    productName: string;
    sku?: string | null;
    quantity: number;
    unitPrice: number;
    costPrice?: number;
  }>;
  tenders: Array<{ method: string; amount: number }>;
}): Promise<{ ok: boolean; error?: string; productIds?: string[]; customerIds?: string[] }> {
  if (!input.items.length) return { ok: false, error: 'Order must have at least one item.' };
  if (!input.tenders.length) return { ok: false, error: 'At least one payment method is required.' };

  const admin = getStackiesAdminClient();
  const { data: origSale, error: origErr } = await admin
    .from('retail_sales')
    .select('id, organization_id, branch_id, status, customer_id, loyalty_points_redeemed, store_credit_used')
    .eq('id', input.saleId)
    .eq('organization_id', input.organizationId)
    .single();

  if (origErr || !origSale) return { ok: false, error: 'Original sale not found.' };
  if (origSale.status === 'voided') return { ok: false, error: 'Cannot edit a voided invoice.' };

  const { data: origItems } = await admin
    .from('retail_sale_items')
    .select('product_id, quantity')
    .eq('sale_id', origSale.id);

  // 1. Reconcile inventory delta (oldQty - newQty: positive = restock, negative = deduct)
  const oldQtyByProd = new Map<string, number>();
  for (const it of origItems || []) {
    if (it.product_id) {
      oldQtyByProd.set(it.product_id, (oldQtyByProd.get(it.product_id) || 0) + Number(it.quantity || 0));
    }
  }
  const newQtyByProd = new Map<string, number>();
  for (const it of input.items) {
    if (it.productId) {
      newQtyByProd.set(it.productId, (newQtyByProd.get(it.productId) || 0) + Number(it.quantity || 0));
    }
  }
  const allProductIds = Array.from(new Set([...oldQtyByProd.keys(), ...newQtyByProd.keys()]));

  if (origSale.branch_id) {
    for (const productId of allProductIds) {
      const delta = (oldQtyByProd.get(productId) || 0) - (newQtyByProd.get(productId) || 0);
      if (delta === 0) continue;

      const { data: bal } = await admin
        .from('inventory_balances')
        .select('quantity')
        .eq('organization_id', input.organizationId)
        .eq('branch_id', origSale.branch_id)
        .eq('product_id', productId)
        .maybeSingle();

      if (bal) {
        await admin
          .from('inventory_balances')
          .update({ quantity: Number(bal.quantity || 0) + delta, updated_at: new Date().toISOString() })
          .eq('organization_id', input.organizationId)
          .eq('branch_id', origSale.branch_id)
          .eq('product_id', productId);
      }

      const { data: branchInv } = await admin
        .from('branch_inventory')
        .select('quantity')
        .eq('branch_id', origSale.branch_id)
        .eq('product_id', productId)
        .maybeSingle();

      if (branchInv) {
        await admin
          .from('branch_inventory')
          .update({ quantity: Number(branchInv.quantity || 0) + delta })
          .eq('branch_id', origSale.branch_id)
          .eq('product_id', productId);
      }
    }
  }

  // 2. Reconcile customer loyalty points & store credit
  const oldCustId = origSale.customer_id as string | null;
  const newCustId = input.customerId;
  const oldPoints = Number(origSale.loyalty_points_redeemed || 0);
  const newPoints = Number(input.loyaltyPointsRedeemed || 0);
  const oldCredit = Number(origSale.store_credit_used || 0);
  const newCredit = Number(input.storeCreditUsed || 0);

  if (oldCustId && oldCustId === newCustId) {
    const ptsDelta = oldPoints - newPoints;
    const creditDelta = oldCredit - newCredit;
    if (ptsDelta !== 0 || creditDelta !== 0) {
      const { data: cust } = await admin
        .from('customers')
        .select('loyalty_points, store_credit_balance')
        .eq('id', oldCustId)
        .maybeSingle();
      if (cust) {
        await admin
          .from('customers')
          .update({
            loyalty_points: Math.max(0, Number(cust.loyalty_points || 0) + ptsDelta),
            store_credit_balance: Math.max(0, Number((cust as any).store_credit_balance || 0) + creditDelta),
          })
          .eq('id', oldCustId);
      }
    }
  } else {
    if (oldCustId && (oldPoints !== 0 || oldCredit !== 0)) {
      const { data: oldCust } = await admin
        .from('customers')
        .select('loyalty_points, store_credit_balance')
        .eq('id', oldCustId)
        .maybeSingle();
      if (oldCust) {
        await admin
          .from('customers')
          .update({
            loyalty_points: Math.max(0, Number(oldCust.loyalty_points || 0) + oldPoints),
            store_credit_balance: Math.max(0, Number((oldCust as any).store_credit_balance || 0) + oldCredit),
          })
          .eq('id', oldCustId);
      }
    }
    if (newCustId && (newPoints !== 0 || newCredit !== 0)) {
      const { data: newCust } = await admin
        .from('customers')
        .select('loyalty_points, store_credit_balance')
        .eq('id', newCustId)
        .maybeSingle();
      if (newCust) {
        await admin
          .from('customers')
          .update({
            loyalty_points: Math.max(0, Number(newCust.loyalty_points || 0) - newPoints),
            store_credit_balance: Math.max(0, Number((newCust as any).store_credit_balance || 0) - newCredit),
          })
          .eq('id', newCustId);
      }
    }
  }

  // 3. Update retail_sales, items, and tenders
  const dbPaymentMethod = input.paymentMethod === 'card' ? 'external_card' : input.paymentMethod;
  const { error: updErr } = await admin
    .from('retail_sales')
    .update({
      customer_id: newCustId,
      subtotal: input.subtotal,
      discount_amount: input.discountAmount,
      loyalty_points_redeemed: newPoints,
      store_credit_used: newCredit,
      tax_total: input.taxTotal,
      total: input.total,
      payment_method: dbPaymentMethod,
      payment_edited_at: new Date().toISOString(),
    })
    .eq('id', origSale.id);

  if (updErr) return { ok: false, error: updErr.message };

  await admin.from('retail_sale_items').delete().eq('sale_id', origSale.id);
  await admin.from('retail_sale_items').insert(
    input.items.map((it) => ({
      sale_id: origSale.id,
      product_id: it.productId,
      product_name: it.productName,
      sku: it.sku || null,
      quantity: it.quantity,
      unit_price: it.unitPrice,
      line_total: it.quantity * it.unitPrice,
    }))
  );

  await admin.from('retail_sale_tenders').delete().eq('sale_id', origSale.id);
  await admin.from('retail_sale_tenders').insert(
    input.tenders.map((t) => ({
      sale_id: origSale.id,
      payment_method: t.method,
      amount: t.amount,
    }))
  );

  if (input.tenantSlug) {
    const slug = encodeURIComponent(input.tenantSlug);
    revalidatePath(`/w/${slug}/sales`);
    revalidatePath(`/w/${slug}/inventory`);
    revalidatePath(`/w/${slug}/reports`);
    revalidatePath(`/w/${slug}/activity`);
  }

  const customerIds = Array.from(new Set([oldCustId, newCustId].filter((id): id is string => Boolean(id))));
  return { ok: true, productIds: allProductIds, customerIds };
}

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
